import assert from 'node:assert/strict';
import test from 'node:test';
import type { LiveAnswerRecord, LivePlayer, LiveSessionSettings, VocabItem } from '../types/index.ts';
import {
  buildLiveQuestionDeck,
  buildWordsToReview,
  canHostLivePackage,
  computeOptionDistribution,
  DEFAULT_LIVE_SETTINGS,
  evaluateLiveAnswer,
  generateLivePin,
  shouldAutoPlayPromptAudio,
  sortLiveStandings,
  toPublicLiveQuestion,
} from './liveArenaEngine.ts';

const SAMPLE_ITEMS: VocabItem[] = [
  {
    id: 'v1',
    packageId: 'pkg1',
    term: 'la manzana',
    translation: 'jablko',
    exampleSentence: 'Como una manzana roja.',
    imageUrl: 'https://cdn.example.com/apple.jpg',
    position: 0,
  },
  {
    id: 'v2',
    packageId: 'pkg1',
    term: 'el libro',
    translation: 'kniha',
    exampleSentence: 'Leo un libro nuevo.',
    imageUrl: null,
    position: 1,
  },
  {
    id: 'v3',
    packageId: 'pkg1',
    term: 'la casa',
    translation: 'dům',
    exampleSentence: 'Mi casa es blanca.',
    imageUrl: 'javascript:alert(1)',
    position: 2,
  },
  {
    id: 'v4',
    packageId: 'pkg1',
    term: 'el agua',
    translation: 'voda',
    exampleSentence: 'Bebo agua fría.',
    imageUrl: 'data:image/png;base64,iVBORw0KGgo=',
    position: 3,
  },
  {
    id: 'v5',
    packageId: 'pkg1',
    term: 'buenos días',
    translation: 'dobré ráno',
    exampleSentence: 'Buenos días a todos.',
    imageUrl: null,
    position: 4,
  },
];

function makeSeededRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('buildLiveQuestionDeck returns empty array for empty vocabulary set', () => {
  const deck = buildLiveQuestionDeck([], 'es-ES', DEFAULT_LIVE_SETTINGS);
  assert.deepEqual(deck, []);
});

test('buildLiveQuestionDeck safely handles single-item set using quick_type without placeholder distractors', () => {
  const deck = buildLiveQuestionDeck([SAMPLE_ITEMS[0]], 'es-ES', {
    ...DEFAULT_LIVE_SETTINGS,
    questionCount: 3,
  });
  assert.equal(deck.length, 3);
  for (const q of deck) {
    assert.equal(q.type, 'quick_type');
    assert.equal(q.options.length, 0);
    assert.equal(q.correctText, 'la manzana');
  }
});

test('buildLiveQuestionDeck avoids back-to-back repeats and covers full set first', () => {
  const settings: LiveSessionSettings = {
    ...DEFAULT_LIVE_SETTINGS,
    questionCount: 15,
    enabledTypes: ['choice_translation', 'choice_reverse', 'audio_choice'],
  };
  const deck = buildLiveQuestionDeck(SAMPLE_ITEMS, 'es-ES', settings, makeSeededRng(17));
  assert.equal(deck.length, 15);

  const firstPassIds = new Set(deck.slice(0, SAMPLE_ITEMS.length).map((q) => q.vocabItemId));
  assert.equal(firstPassIds.size, SAMPLE_ITEMS.length);

  for (let i = 1; i < deck.length; i++) {
    assert.notEqual(
      deck[i].vocabItemId,
      deck[i - 1].vocabItemId,
      `Question ${i} repeated ${deck[i].vocabItemId} back-to-back`
    );
  }
});

test('image_choice strictly appears ONLY for items with safe image URLs and never leaks unsafe javascript URLs', () => {
  const settings: LiveSessionSettings = {
    ...DEFAULT_LIVE_SETTINGS,
    questionCount: 20,
    enabledTypes: ['image_choice', 'choice_translation'],
  };
  const deck = buildLiveQuestionDeck(SAMPLE_ITEMS, 'es-ES', settings, makeSeededRng(99));

  for (const q of deck) {
    if (q.type === 'image_choice') {
      assert.ok(q.vocabItemId === 'v1' || q.vocabItemId === 'v4');
      assert.ok(q.imageUrl && !q.imageUrl.startsWith('javascript:'));
    } else {
      assert.equal(q.imageUrl, null);
    }
    // Always uses foreign term and Spanish BCP-47 for TTS, never Czech translation
    assert.equal(q.ttsLang, 'es-ES');
    assert.equal(q.ttsText, q.term);
    assert.notEqual(q.ttsText, q.translation);

    // Distractors must be unique and include correctText when choice question
    if (q.options.length > 0) {
      assert.equal(new Set(q.options).size, q.options.length);
      assert.equal(q.options[q.correctIndex!], q.correctText);
    }

    // Public prompt strips secret answers
    const pub = toPublicLiveQuestion(q);
    assert.equal('correctIndex' in pub, false);
    assert.equal('correctText' in pub, false);
  }
});

test('shouldAutoPlayPromptAudio never spoils choice_reverse or image_choice before reveal', () => {
  assert.equal(shouldAutoPlayPromptAudio({ type: 'choice_translation' }, true), true);
  assert.equal(shouldAutoPlayPromptAudio({ type: 'audio_choice' }, false), true);
  assert.equal(shouldAutoPlayPromptAudio({ type: 'choice_reverse' }, true), false);
  assert.equal(shouldAutoPlayPromptAudio({ type: 'image_choice' }, true), false);
  assert.equal(shouldAutoPlayPromptAudio({ type: 'quick_type' }, true), false);
});

test('evaluateLiveAnswer computes speed-scaled points + capped streak bonus and resets on error', () => {
  const deck = buildLiveQuestionDeck(SAMPLE_ITEMS, 'es-ES', {
    ...DEFAULT_LIVE_SETTINGS,
    questionCount: 4,
    enabledTypes: ['choice_translation'],
  });
  const q = deck[0];

  // Instant correct answer (0ms elapsed), streak 0 -> nextStreak 1, base 1000, bonus 0
  const fast = evaluateLiveAnswer({
    question: q,
    optionIndex: q.correctIndex,
    text: null,
    elapsedMs: 0,
    timerSeconds: 15,
    currentStreak: 0,
  });
  assert.equal(fast.isCorrect, true);
  assert.equal(fast.pointsAwarded, 1000);
  assert.equal(fast.nextStreak, 1);

  // Mid-speed correct answer with streak 3 -> nextStreak 4 -> +300 streak bonus
  const mid = evaluateLiveAnswer({
    question: q,
    optionIndex: q.correctIndex,
    text: null,
    elapsedMs: 7500,
    timerSeconds: 15,
    currentStreak: 3,
  });
  assert.equal(mid.isCorrect, true);
  assert.equal(mid.pointsAwarded, 750 + 300);
  assert.equal(mid.nextStreak, 4);

  // Wrong answer resets streak and awards 0 points
  const wrongIdx = ((q.correctIndex ?? 0) + 1) % q.options.length;
  const wrong = evaluateLiveAnswer({
    question: q,
    optionIndex: wrongIdx,
    text: null,
    elapsedMs: 1200,
    timerSeconds: 15,
    currentStreak: 4,
  });
  assert.equal(wrong.isCorrect, false);
  assert.equal(wrong.pointsAwarded, 0);
  assert.equal(wrong.nextStreak, 0);
});

test('evaluateLiveAnswer supports lenient diacritics for quick_type', () => {
  const deck = buildLiveQuestionDeck([SAMPLE_ITEMS[4]], 'es-ES', {
    ...DEFAULT_LIVE_SETTINGS,
    enabledTypes: ['quick_type'],
    questionCount: 1,
  });
  const q = deck[0];

  const lenient = evaluateLiveAnswer({
    question: q,
    optionIndex: null,
    text: '  Buenos dias  ',
    elapsedMs: 3000,
    timerSeconds: 15,
    currentStreak: 0,
    diacriticsLenient: true,
  });
  assert.equal(lenient.isCorrect, true);

  const strict = evaluateLiveAnswer({
    question: q,
    optionIndex: null,
    text: 'Buenos dias',
    elapsedMs: 3000,
    timerSeconds: 15,
    currentStreak: 0,
    diacriticsLenient: false,
  });
  assert.equal(strict.isCorrect, false);
});

test('sortLiveStandings applies deterministic tie-breakers (score -> correctCount -> totalResponseMs)', () => {
  const basePlayer: Omit<LivePlayer, 'id' | 'nickname' | 'score' | 'correctCount' | 'totalResponseMs'> = {
    sessionId: 's1',
    userId: null,
    streak: 0,
    bestStreak: 2,
    answeredCount: 3,
    isKicked: false,
    isConnected: true,
    joinedAt: '2026-12-10T10:00:00.000Z',
    lastSeenAt: '2026-12-10T10:01:00.000Z',
  };

  const players: LivePlayer[] = [
    { ...basePlayer, id: 'p-slow', nickname: 'Slow', score: 2000, correctCount: 2, totalResponseMs: 9000 },
    { ...basePlayer, id: 'p-fast', nickname: 'Fast', score: 2000, correctCount: 2, totalResponseMs: 4200 },
    { ...basePlayer, id: 'p-acc', nickname: 'Accurate', score: 2000, correctCount: 3, totalResponseMs: 12000 },
    { ...basePlayer, id: 'p-kicked', nickname: 'Kicked', score: 5000, correctCount: 5, totalResponseMs: 1000, isKicked: true },
  ];

  const sorted = sortLiveStandings(players);
  assert.deepEqual(
    sorted.map((p) => p.id),
    ['p-acc', 'p-fast', 'p-slow']
  );
});

test('computeOptionDistribution & buildWordsToReview summarize round choices and misses accurately', () => {
  const deck = buildLiveQuestionDeck(SAMPLE_ITEMS, 'es-ES', {
    ...DEFAULT_LIVE_SETTINGS,
    questionCount: 2,
    enabledTypes: ['choice_translation'],
  }, makeSeededRng(5));

  const answers: LiveAnswerRecord[] = [
    {
      id: 'a1',
      sessionId: 's1',
      playerId: 'p1',
      questionIndex: 0,
      vocabItemId: deck[0].vocabItemId,
      submittedOptionIndex: 0,
      submittedText: null,
      isCorrect: false,
      pointsAwarded: 0,
      responseMs: 2500,
      createdAt: '2026-12-10T10:00:00.000Z',
    },
    {
      id: 'a2',
      sessionId: 's1',
      playerId: 'p2',
      questionIndex: 0,
      vocabItemId: deck[0].vocabItemId,
      submittedOptionIndex: 2,
      submittedText: null,
      isCorrect: true,
      pointsAwarded: 850,
      responseMs: 3100,
      createdAt: '2026-12-10T10:00:01.000Z',
    },
  ];

  const dist = computeOptionDistribution(4, answers, 0);
  assert.deepEqual(dist, [1, 0, 1, 0]);

  const classReview = buildWordsToReview(deck, answers);
  assert.equal(classReview.length, 1);
  assert.equal(classReview[0].vocabItemId, deck[0].vocabItemId);
  assert.equal(classReview[0].missCount, 1);

  const p2Review = buildWordsToReview(deck, answers, 'p2');
  assert.equal(p2Review.length, 0);
});

test('canHostLivePackage allows teachers/owners/creators and rejects unrelated students', () => {
  const pkg = { id: 'p1', teacherId: 't1', classId: 'c1' };
  const cls = { id: 'c1', teacherId: 't1' };

  assert.equal(
    canHostLivePackage({ id: 't1', email: 'clara@lexiflow.edu', role: 'teacher' }, pkg, cls),
    true
  );
  assert.equal(
    canHostLivePackage({ id: 'o1', email: 'lotkojan8@gmail.com', role: 'student' }, pkg, cls),
    true
  );
  assert.equal(
    canHostLivePackage({ id: 's1', email: 'student@lexiflow.edu', role: 'student' }, pkg, cls),
    false
  );
  assert.equal(
    canHostLivePackage({ id: 's1', email: 'creator@avox.cz', role: 'student' }, { id: 'p2', teacherId: 's1', classId: '' }),
    true
  );
});

test('generateLivePin returns a 6-digit string not colliding with active PINs', () => {
  const pin = generateLivePin(new Set(['123456']), () => 0.5);
  assert.match(pin, /^\d{6}$/);
  assert.notEqual(pin, '123456');
});
