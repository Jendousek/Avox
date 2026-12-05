import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceAdaptiveQueue,
  advanceRotationQueue,
  buildLetterTiles,
  buildMatchRounds,
  buildMissingLettersPuzzle,
  buildMultipleChoiceOptions,
  buildSessionQueue,
  buildSpellingDistractors,
  buildTypeAOptions,
  calculateAwardedPoints,
  computeCheckpointStatus,
  computeStreakUpdate,
  createBalancedSessionSchedule,
  createRotatedQueue,
  deduplicateVocabItems,
  evaluateAnswerPoints,
  evaluateTranslation,
  getBasePointsForMode,
  getComboMultiplier,
  getEffectiveCooldownWindow,
  getPackageMasteryState,
  getPointsPerCorrectAnswer,
  getPracticeModeCycle,
  getSessionStepTarget,
  getStreakMilestoneBonus,
  getTargetLanguagePromptInstruction,
  isSafeImageUrl,
  parseBulkVocabulary,
  parseOcrVocabulary,
  pickCooldownAwareItems,
  resolveUnfinishedLessonResumeSteps,
  resolveVisualPromptCue,
  WORD_COOLDOWN_WINDOW,
} from './learningEngine';
import {
  canAccessOwnerCenter,
  canAccessTeacherStudio,
  canDeleteUsersGlobally,
  GLOBAL_ADMIN_EMAILS,
  isOwnerEmail,
  resolveEffectiveRole,
} from './roles';
import type { VocabItem } from '../types';

const sampleItems: VocabItem[] = [
  { id: '1', packageId: 'p1', term: 'sun', translation: 'el sol', exampleSentence: '', position: 0 },
  { id: '2', packageId: 'p1', term: 'moon', translation: 'la luna', exampleSentence: '', position: 1 },
  { id: '3', packageId: 'p1', term: 'water', translation: 'el agua', exampleSentence: '', position: 2 },
  { id: '4', packageId: 'p1', term: 'coffee', translation: 'el café', exampleSentence: '', position: 3 },
];

test('role hierarchy enforces 3 hardcoded Owner emails case-insensitively', () => {
  assert.equal(isOwnerEmail('lotkojan8@gmail.com'), true);
  assert.equal(isOwnerEmail('LOTKOJAN8@GMAIL.COM'), true);
  assert.equal(isOwnerEmail('  ernestnovak254@gmail.com '), true);
  assert.equal(isOwnerEmail('janryba248@gmail.com'), true);
  assert.equal(isOwnerEmail('teacher@school.edu'), false);
  assert.equal(isOwnerEmail('student@school.edu'), false);

  assert.equal(resolveEffectiveRole('lotkojan8@gmail.com', 'student'), 'owner');
  assert.equal(resolveEffectiveRole('teacher@school.edu', 'teacher'), 'teacher');
  assert.equal(resolveEffectiveRole('student@school.edu', 'student'), 'student');

  assert.equal(canAccessTeacherStudio('teacher@school.edu', 'teacher'), true);
  assert.equal(canAccessTeacherStudio('student@school.edu', 'student'), false);
  assert.equal(canAccessOwnerCenter('janryba248@gmail.com'), true);
  assert.equal(canAccessOwnerCenter('teacher@school.edu'), false);
});

test('combo multiplier and points calculation scale accurately', () => {
  assert.equal(getComboMultiplier(0), 1.0);
  assert.equal(getComboMultiplier(3), 1.2);
  assert.equal(getComboMultiplier(5), 1.5);
  assert.equal(getComboMultiplier(10), 2.0);
  assert.equal(calculateAwardedPoints(20, 5, 1, 5), 35);
  assert.equal(calculateAwardedPoints(20, 10, 3, 0), 120);
});

test('adaptive queue pops on correct and re-queues on wrong', () => {
  const queue = buildSessionQueue(sampleItems, 'multiple_choice');
  assert.equal(queue.length, 4);

  const afterWrong = advanceAdaptiveQueue(queue, false);
  assert.equal(afterWrong.length, 4);
  assert.equal(afterWrong[0].item.id, '2');
  assert.equal(afterWrong[2].item.id, '1');
  assert.equal(afterWrong[2].attemptCount, 1);

  const afterRight = advanceAdaptiveQueue(afterWrong, true);
  assert.equal(afterRight.length, 3);
});

test('smart translate checks whitespace, diacritics leniency, and char diff', () => {
  const strictFail = evaluateTranslation('el cafe', 'el café', false);
  assert.equal(strictFail.isCorrect, false);

  const lenientPass = evaluateTranslation('  el   cafe  ', 'el café', true);
  assert.equal(lenientPass.isCorrect, true);

  const typoCheck = evaluateTranslation('el sl', 'el sol', false);
  assert.equal(typoCheck.isCorrect, false);
  assert.equal(
    typoCheck.diff.some((d) => d.status === 'missing' && d.char === 'o'),
    true
  );
});

test('multiple choice and letter builder generate valid options and tiles', () => {
  const opts = buildMultipleChoiceOptions(sampleItems[0], sampleItems, 3);
  assert.equal(opts.length, 4);
  assert.equal(opts.includes('el sol'), true);

  const tiles = buildLetterTiles('agua', 11);
  assert.equal(tiles.length, 4);
  assert.equal(
    tiles
      .map((t) => t.char)
      .sort()
      .join(''),
    'aagu'
  );
});

test('bulk parser handles tabs, dashes, semicolons, and CSV cleanly', () => {
  const raw = `
    # comment line
    house\tla casa\tMi casa es grande.
    dog - el perro
    cat — el gato
    book; el libro; Leo un libro.
    tree, el árbol
  `;
  const parsed = parseBulkVocabulary(raw);
  assert.equal(parsed.length, 5);
  assert.deepEqual(parsed[0], {
    term: 'house',
    translation: 'la casa',
    exampleSentence: 'Mi casa es grande.',
  });
  assert.equal(parsed[1].translation, 'el perro');
  assert.equal(parsed[2].translation, 'el gato');
  assert.equal(parsed[3].exampleSentence, 'Leo un libro.');
  assert.equal(parsed[4].translation, 'el árbol');
});

test('streak computation handles consecutive days, 7-day freeze award, and freeze recovery', () => {
  const day6 = computeStreakUpdate(5, 0, '2026-11-19', '2026-11-20');
  assert.equal(day6.dailyStreak, 6);
  assert.equal(day6.earnedFreeze, false);

  const day7 = computeStreakUpdate(6, 0, '2026-11-20', '2026-11-21');
  assert.equal(day7.dailyStreak, 7);
  assert.equal(day7.streakFreezes, 1);
  assert.equal(day7.earnedFreeze, true);

  const missedOneWithFreeze = computeStreakUpdate(7, 1, '2026-11-19', '2026-11-21');
  assert.equal(missedOneWithFreeze.dailyStreak, 8);
  assert.equal(missedOneWithFreeze.streakFreezes, 0);
  assert.equal(missedOneWithFreeze.usedFreeze, true);

  const missedTwoReset = computeStreakUpdate(7, 1, '2026-11-18', '2026-11-21');
  assert.equal(missedTwoReset.dailyStreak, 1);
});

test('parseOcrVocabulary extracts pairs from numbered, bulleted, equals, colon, and multi-space OCR lines', () => {
  const ocr = `
    1. the apple - jablko
    2) der Bahnhof – nádraží
    • café = káva
    la gare : vlakové nádraží
    window   okno
    ignore single line header
  `;
  const pairs = parseOcrVocabulary(ocr);
  assert.equal(pairs.length, 5);
  assert.deepEqual(pairs[0], { term: 'the apple', translation: 'jablko', exampleSentence: '' });
  assert.deepEqual(pairs[1], { term: 'der Bahnhof', translation: 'nádraží', exampleSentence: '' });
  assert.deepEqual(pairs[2], { term: 'café', translation: 'káva', exampleSentence: '' });
  assert.deepEqual(pairs[3], { term: 'la gare', translation: 'vlakové nádraží', exampleSentence: '' });
  assert.deepEqual(pairs[4], { term: 'window', translation: 'okno', exampleSentence: '' });
});

test('getStreakMilestoneBonus returns exact required milestone progression', () => {
  const expected: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [4, 0],
    [5, 5],
    [6, 0],
    [10, 10],
    [15, 20],
    [20, 40],
    [25, 80],
    [30, 160],
    [35, 240],
    [40, 480],
    [45, 960],
    [50, 1920],
    [55, 3840],
    [60, 7680],
  ];
  for (const [streak, bonus] of expected) {
    assert.equal(getStreakMilestoneBonus(streak), bonus, `streak=${streak}`);
  }
});

test('evaluateAnswerPoints awards +1 or +2 base points, applies streak bonus at milestones, and resets streak on error', () => {
  assert.equal(getBasePointsForMode('multiple_choice'), 1);
  assert.equal(getBasePointsForMode('speed_match'), 1);
  assert.equal(getBasePointsForMode('smart_translate'), 2);

  // 1-pt mode hitting milestone 5
  const hit5 = evaluateAnswerPoints({
    basePoints: 1,
    currentStreak: 4,
    wasCorrect: true,
  });
  assert.deepEqual(hit5, {
    nextStreak: 5,
    basePointsEarned: 1,
    milestoneBonus: 5,
    totalPointsEarned: 6,
    hitMilestone: 5,
  });

  // 2-pt mode hitting milestone 35 (+240)
  const hit35 = evaluateAnswerPoints({
    basePoints: 2,
    currentStreak: 34,
    wasCorrect: true,
  });
  assert.deepEqual(hit35, {
    nextStreak: 35,
    basePointsEarned: 2,
    milestoneBonus: 240,
    totalPointsEarned: 242,
    hitMilestone: 35,
  });

  // Mistake resets streak to 0 and awards 0 points
  const wrong = evaluateAnswerPoints({
    basePoints: 2,
    currentStreak: 19,
    wasCorrect: false,
  });
  assert.deepEqual(wrong, {
    nextStreak: 0,
    basePointsEarned: 0,
    milestoneBonus: 0,
    totalPointsEarned: 0,
    hitMilestone: null,
  });

  // Owner Streak Shield preserves streak on mistake
  const shielded = evaluateAnswerPoints({
    basePoints: 2,
    currentStreak: 19,
    wasCorrect: false,
    streakShield: true,
  });
  assert.equal(shielded.nextStreak, 19);
  assert.equal(shielded.totalPointsEarned, 0);
});

test('buildMatchRounds groups items into rounds of up to 4 without 1-item orphan rounds', () => {
  const four = buildMatchRounds(sampleItems, 4);
  assert.equal(four.length, 1);
  assert.equal(four[0].length, 4);

  const fiveItems = [
    ...sampleItems,
    { id: '5', packageId: 'p1', term: 'bread', translation: 'el pan', exampleSentence: '', position: 4 },
  ];
  const five = buildMatchRounds(fiveItems, 4);
  assert.deepEqual(
    five.map((r) => r.length),
    [3, 2]
  );

  const sixItems = [
    ...fiveItems,
    { id: '6', packageId: 'p1', term: 'milk', translation: 'la leche', exampleSentence: '', position: 5 },
  ];
  const six = buildMatchRounds(sixItems, 4);
  assert.deepEqual(
    six.map((r) => r.length),
    [4, 2]
  );
});

test('Type A, Type B, Type E, Type F generators produce valid deterministic puzzles', () => {
  const czItems: VocabItem[] = [
    { id: 'c1', packageId: 'p1', term: 'la moneda', translation: 'mince', exampleSentence: '', position: 0 },
    { id: 'c2', packageId: 'p1', term: 'el café', translation: 'káva', exampleSentence: '', position: 1 },
    { id: 'c3', packageId: 'p1', term: 'el pan', translation: 'chléb', exampleSentence: '', position: 2 },
    { id: 'c4', packageId: 'p1', term: 'el agua', translation: 'voda', exampleSentence: '', position: 3 },
    { id: 'c5', packageId: 'p1', term: 'la mesa', translation: 'stůl', exampleSentence: '', position: 4 },
    { id: 'c6', packageId: 'p1', term: 'el menú', translation: 'jídelní lístek', exampleSentence: '', position: 5 },
  ];

  // Type A: 6 options including exact translation
  const typeA = buildTypeAOptions(czItems[0], czItems, 0, 6);
  assert.equal(typeA.length, 6);
  assert.equal(typeA.includes('mince'), true);
  assert.equal(new Set(typeA).size, 6);

  // Type B: 3 unique spelling variants including exact foreign term
  const typeB = buildSpellingDistractors('el país', 2);
  assert.equal(typeB.length, 3);
  assert.equal(typeB.includes('el país'), true);
  assert.equal(new Set(typeB).size, 3);

  // Type E: missing letters puzzle has blanks and bank contains all required chars
  const typeE = buildMissingLettersPuzzle('la moneda', 0);
  assert.ok(typeE.blankIndices.length >= 2);
  const bankChars = typeE.letterBank.map((b) => b.char);
  for (const idx of typeE.blankIndices) {
    const expected = typeE.slots[idx].expectedChar.toLowerCase();
    assert.equal(bankChars.includes(expected), true);
  }

  // Type F: visual prompt resolves recognizable cue
  const cue = resolveVisualPromptCue('el café', 'káva');
  assert.equal(cue.emoji, '☕');

  // Hexagon mastery state
  assert.equal(getPackageMasteryState(0, 0, 0, 6), 'unstarted');
  assert.equal(getPackageMasteryState(1, 3, 60, 6), 'in_progress');
  assert.equal(getPackageMasteryState(1, 6, 90, 6), 'completed');
});

test('WocaBee 3-point first completion vs unlocked 1-point and 2-point cycles & scoring', () => {
  assert.equal(getBasePointsForMode('first_completion'), 3);
  assert.equal(getPointsPerCorrectAnswer(true, '1pt'), 3);
  assert.equal(getPointsPerCorrectAnswer(true, '2pt'), 3);
  assert.equal(getPointsPerCorrectAnswer(false, '1pt'), 1);
  assert.equal(getPointsPerCorrectAnswer(false, '2pt'), 2);

  // First completion includes all 8 modes (choice, pairs, pexeso, letters, typing, listening, visual)
  const firstCycle = getPracticeModeCycle(true, '1pt', 6);
  assert.equal(firstCycle.length, 8);
  assert.ok(firstCycle.includes('G_typing'));
  assert.ok(firstCycle.includes('C_pexeso'));

  // 1-pt mode contains strictly the 5 click/tap minigames (no full typing)
  const onePtCycle = getPracticeModeCycle(false, '1pt', 6);
  assert.deepEqual(onePtCycle, [
    'A_choice',
    'B_spelling',
    'C_pexeso',
    'D_pairs',
    'E_missing_letters',
  ]);

  // 2-pt mode contains strictly the 3 exact keyboard-typing tasks
  const twoPtCycle = getPracticeModeCycle(false, '2pt', 6);
  assert.deepEqual(twoPtCycle, ['G_typing', 'H_listening', 'F_visual']);

  // First completion +3pt with milestone 5 (+5 bonus) -> +8 total
  const firstHit5 = evaluateAnswerPoints({
    basePoints: getPointsPerCorrectAnswer(true, '1pt'),
    currentStreak: 4,
    wasCorrect: true,
  });
  assert.equal(firstHit5.basePointsEarned, 3);
  assert.equal(firstHit5.milestoneBonus, 5);
  assert.equal(firstHit5.totalPointsEarned, 8);
});

test('deduplicateVocabItems removes duplicate IDs and normalized term duplicates', () => {
  const dupes: VocabItem[] = [
    ...sampleItems,
    { id: '1', packageId: 'p1', term: 'sun', translation: 'slunce', exampleSentence: '', position: 4 },
    { id: 'dup-case', packageId: 'p1', term: '  SUN  ', translation: 'sluníčko', exampleSentence: '', position: 5 },
    { id: 'empty', packageId: 'p1', term: '   ', translation: 'prázdné', exampleSentence: '', position: 6 },
  ];
  const unique = deduplicateVocabItems(dupes);
  assert.equal(unique.length, 4);
  assert.deepEqual(
    unique.map((u) => u.id),
    ['1', '2', '3', '4']
  );

  // buildMatchRounds never emits duplicate pairs even when given duplicate items
  const rounds = buildMatchRounds(dupes, 4);
  assert.equal(rounds.length, 1);
  assert.equal(rounds[0].length, 4);
});

test('createRotatedQueue & advanceRotationQueue prevent consecutive repeats across edge cases (1..6 words)', () => {
  // Single word set: safely handles length 1 without infinite loops
  const single = createRotatedQueue([sampleItems[0]]);
  assert.equal(single.length, 1);

  // 2-word set: boundary flip guarantees alternating start across reshuffles
  const twoItems = sampleItems.slice(0, 2);
  for (let i = 0; i < 10; i++) {
    const rotated = createRotatedQueue(twoItems, {
      prevLastWordId: twoItems[0].id,
      rng: () => 0.01,
    });
    assert.equal(rotated.length, 2);
    assert.notEqual(rotated[0].id, twoItems[0].id);
  }

  // 6-word set: full cycle traversal + consecutive anti-repetition + missed word retry spacing
  const sixItems: VocabItem[] = [
    ...sampleItems,
    { id: '5', packageId: 'p1', term: 'bread', translation: 'el pan', exampleSentence: '', position: 4 },
    { id: '6', packageId: 'p1', term: 'milk', translation: 'la leche', exampleSentence: '', position: 5 },
  ];
  let queue = createRotatedQueue(sixItems, { rng: () => 0.42 }).map((item) => ({
    item,
    attemptCount: 0,
  }));
  assert.equal(new Set(queue.map((q) => q.item.id)).size, 6);

  let lastId: string | null = null;
  const recent: string[] = [];
  const missed = new Set<string>();

  // Simulate answering item 0 wrong, then completing remaining items
  const firstId = queue[0].item.id;
  missed.add(firstId);
  lastId = firstId;
  recent.push(firstId);
  queue = advanceRotationQueue(queue, {
    wasCorrect: false,
    lastWordId: lastId,
    recentWordIds: recent,
    missedWordIds: missed,
  });
  // Missed item must not immediately appear back at index 0
  assert.notEqual(queue[0].item.id, firstId);
  assert.equal(queue.some((q) => q.item.id === firstId && q.attemptCount === 1), true);

  // Step through the rest of the queue verifying zero immediate back-to-back repeats
  for (let step = 0; step < 10 && queue.length > 0; step++) {
    const shownId = queue[0].item.id;
    assert.notEqual(shownId, lastId, `Immediate repeat at step ${step}`);
    lastId = shownId;
    recent.push(shownId);
    queue = advanceRotationQueue(queue, {
      wasCorrect: true,
      lastWordId: lastId,
      recentWordIds: recent,
      missedWordIds: missed,
    });
  }
});

test('getTargetLanguagePromptInstruction & resolveVisualPromptCue return accurate asset & language strings', () => {
  assert.equal(
    getTargetLanguagePromptInstruction('it-IT', 'cs').label,
    'Napiš slovíčko italsky:'
  );
  assert.equal(
    getTargetLanguagePromptInstruction('es-ES', 'cs').label,
    'Napiš slovíčko španělsky:'
  );
  assert.equal(
    getTargetLanguagePromptInstruction('Italština', 'en').label,
    'Write the word in Italian:'
  );

  const statua = resolveVisualPromptCue('la statua', 'socha');
  assert.equal(statua.assetId, 'statue');
  assert.equal(statua.hasConcreteVisual, true);
  // Second call returns cached object identity
  assert.equal(resolveVisualPromptCue('la statua', 'socha'), statua);

  const abstract = resolveVisualPromptCue('explicar', 'vysvětlit');
  assert.equal(abstract.assetId, 'idea');
  assert.equal(abstract.hasConcreteVisual, true);
});

test('computeCheckpointStatus & getPackageMasteryState enforce 25%/50%/100% checkpoints without premature completion', () => {
  assert.deepEqual(computeCheckpointStatus(0, 8), {
    percent: 0,
    reached25: false,
    reached50: false,
    reached100: false,
    currentCheckpoint: 0,
  });
  assert.deepEqual(computeCheckpointStatus(1, 8), {
    percent: 12,
    reached25: false,
    reached50: false,
    reached100: false,
    currentCheckpoint: 0,
  });
  assert.deepEqual(computeCheckpointStatus(2, 8), {
    percent: 25,
    reached25: true,
    reached50: false,
    reached100: false,
    currentCheckpoint: 25,
  });
  assert.deepEqual(computeCheckpointStatus(4, 8), {
    percent: 50,
    reached25: true,
    reached50: true,
    reached100: false,
    currentCheckpoint: 50,
  });
  assert.deepEqual(computeCheckpointStatus(8, 8), {
    percent: 100,
    reached25: true,
    reached50: true,
    reached100: true,
    currentCheckpoint: 100,
  });
  // Never rounds up 999/1000 to 100%
  assert.equal(computeCheckpointStatus(999, 1000).percent, 99);
  assert.equal(computeCheckpointStatus(999, 1000).reached100, false);

  // Single correct answer or partial progress never triggers 'completed', even with 100% accuracy
  assert.equal(getPackageMasteryState(0, 1, 100, 8), 'in_progress');
  assert.equal(getPackageMasteryState(1, 1, 100, 8), 'in_progress');
  assert.equal(getPackageMasteryState(1, 4, 100, 8), 'in_progress');
  assert.equal(getPackageMasteryState(1, 8, 72, 8), 'completed');
});

test('10-step word cooldown prevents immediate or premature repeats in >=12-word sets and scales safely for <10-word sets', () => {
  assert.equal(WORD_COOLDOWN_WINDOW, 10);

  const fifteenItems: VocabItem[] = Array.from({ length: 15 }, (_, idx) => ({
    id: `w-${idx + 1}`,
    packageId: 'p-it',
    term: idx === 0 ? 'buongiorno' : `parola-${idx + 1}`,
    translation: idx === 0 ? 'dobrý den' : `slovo-${idx + 1}`,
    exampleSentence: '',
    position: idx,
  }));

  // Simulate seeing "buongiorno" at step 0 and answering it wrong (re-queued)
  let queue = fifteenItems.map((item) => ({ item, attemptCount: 0 }));
  const recent: string[] = ['w-1'];
  const missed = new Set<string>(['w-1']);

  queue = advanceRotationQueue(queue, {
    wasCorrect: false,
    lastWordId: 'w-1',
    recentWordIds: recent,
    missedWordIds: missed,
  });

  // Verify at least 10 other words appear before 'w-1' ("buongiorno") reappears
  let stepsUntilBuongiorno = -1;
  for (let step = 0; step < 15 && queue.length > 0; step++) {
    const shownId = queue[0].item.id;
    if (shownId === 'w-1') {
      stepsUntilBuongiorno = step;
      break;
    }
    recent.push(shownId);
    queue = advanceRotationQueue(queue, {
      wasCorrect: true,
      lastWordId: shownId,
      recentWordIds: recent,
      missedWordIds: missed,
    });
  }
  assert.ok(
    stepsUntilBuongiorno >= 10,
    `Expected >= 10 steps before buongiorno repeats, got ${stepsUntilBuongiorno}`
  );

  // Across a session restart (createRotatedQueue with persisted recentWordIds),
  // words seen in the last 10 steps are pushed behind fresh words
  const recentTen = fifteenItems.slice(0, 10).map((it) => it.id);
  const restarted = createRotatedQueue(fifteenItems, {
    prevLastWordId: recentTen[recentTen.length - 1],
    recentWordIds: recentTen,
    rng: () => 0.37,
  });
  const firstFiveIds = restarted.slice(0, 5).map((it) => it.id);
  for (const id of firstFiveIds) {
    assert.equal(recentTen.includes(id), false, `Cooldown violated on restart for ${id}`);
  }

  // Pair round selection prioritizes non-cooldown items first
  const pairPick = pickCooldownAwareItems(fifteenItems, recentTen, 4);
  assert.equal(pairPick.length, 4);
  for (const picked of pairPick) {
    assert.equal(recentTen.includes(picked.id), false);
  }

  // Small set (4 words): scales safely without hanging or immediate repeat
  const fourItems = fifteenItems.slice(0, 4);
  const fourRecent = ['w-2', 'w-3', 'w-4'];
  const smallRestart = createRotatedQueue(fourItems, {
    prevLastWordId: 'w-4',
    recentWordIds: fourRecent,
    rng: () => 0.25,
  });
  assert.equal(smallRestart[0].id, 'w-1');
  assert.equal(smallRestart[3].id, 'w-4');
});

test('createBalancedSessionSchedule generates balanced 50-step sequences for 3-word and 40-word sets with safe spacing', () => {
  assert.equal(getSessionStepTarget(3), 50);
  assert.equal(getSessionStepTarget(40), 50);
  assert.equal(getSessionStepTarget(65), 65);
  assert.equal(getEffectiveCooldownWindow(3), 2);
  assert.equal(getEffectiveCooldownWindow(40), 10);

  // 3-word set over 50 steps -> 16/17 counts each, zero back-to-back repeats
  const threeWords: VocabItem[] = Array.from({ length: 3 }, (_, idx) => ({
    id: `small-${idx + 1}`,
    packageId: 'p-small',
    term: `term-${idx + 1}`,
    translation: `preklad-${idx + 1}`,
    exampleSentence: '',
    position: idx,
  }));
  const scheduleSmall = createBalancedSessionSchedule(threeWords, 50, {
    rng: () => 0.42,
  });
  assert.equal(scheduleSmall.length, 50);
  const smallCounts = new Map<string, number>();
  for (let i = 0; i < scheduleSmall.length; i++) {
    const id = scheduleSmall[i].id;
    smallCounts.set(id, (smallCounts.get(id) ?? 0) + 1);
    if (i > 0) {
      assert.notEqual(scheduleSmall[i].id, scheduleSmall[i - 1].id);
    }
  }
  for (const word of threeWords) {
    const cnt = smallCounts.get(word.id) ?? 0;
    assert.ok(cnt === 16 || cnt === 17, `Expected 16 or 17 for ${word.id}, got ${cnt}`);
  }

  // 40-word set over 50 steps -> 1/2 counts each, >= 10 steps gap between same word repeats
  const fortyWords: VocabItem[] = Array.from({ length: 40 }, (_, idx) => ({
    id: `big-${idx + 1}`,
    packageId: 'p-big',
    term: `word-${idx + 1}`,
    translation: `slovo-${idx + 1}`,
    exampleSentence: '',
    position: idx,
  }));
  const scheduleBig = createBalancedSessionSchedule(fortyWords, 50, {
    rng: () => 0.31,
  });
  assert.equal(scheduleBig.length, 50);
  const lastSeenAt = new Map<string, number>();
  const bigCounts = new Map<string, number>();
  for (let i = 0; i < scheduleBig.length; i++) {
    const id = scheduleBig[i].id;
    bigCounts.set(id, (bigCounts.get(id) ?? 0) + 1);
    const prevIdx = lastSeenAt.get(id);
    if (prevIdx !== undefined) {
      assert.ok(i - prevIdx >= 10, `Expected >= 10 step gap for ${id}, got ${i - prevIdx}`);
    }
    lastSeenAt.set(id, i);
  }
  for (const word of fortyWords) {
    const cnt = bigCounts.get(word.id) ?? 0;
    assert.ok(cnt === 1 || cnt === 2, `Expected 1 or 2 for ${word.id}, got ${cnt}`);
  }
});

test('getPracticeModeCycle omits F_visual without custom images and isSafeImageUrl validates image URLs safely', () => {
  const withoutImagesFirst = getPracticeModeCycle(true, '1pt', 6, false);
  assert.equal(withoutImagesFirst.includes('F_visual'), false);
  const withImagesFirst = getPracticeModeCycle(true, '1pt', 6, true);
  assert.equal(withImagesFirst.includes('F_visual'), true);

  const withoutImagesTwoPt = getPracticeModeCycle(false, '2pt', 6, false);
  assert.equal(withoutImagesTwoPt.includes('F_visual'), false);

  assert.equal(isSafeImageUrl('data:image/webp;base64,UklGRh4AAABXRUJQVlA4'), true);
  assert.equal(isSafeImageUrl('https://cdn.example.com/apple.png'), true);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeImageUrl('http://insecure.example.com/a.jpg'), false);
});

test('canDeleteUsersGlobally restricts global deletion strictly to the 3 designated admin emails', () => {
  assert.equal(GLOBAL_ADMIN_EMAILS.length, 3);
  assert.equal(canDeleteUsersGlobally('lotkojan8@gmail.com'), true);
  assert.equal(canDeleteUsersGlobally(' ERNESTNOVAK254@GMAIL.COM '), true);
  assert.equal(canDeleteUsersGlobally('janryba248@gmail.com'), true);

  assert.equal(canDeleteUsersGlobally('teacher@lexiflow.demo'), false);
  assert.equal(canDeleteUsersGlobally('student@lexiflow.demo'), false);
  assert.equal(canDeleteUsersGlobally(undefined), false);
});

test('resolveUnfinishedLessonResumeSteps strictly resumes unfinished lessons at 0% below 50% and at 50% checkpoint once reached', () => {
  // Unfinished lesson with 50 steps: < 25 starts at 0, >= 25 starts strictly at 25 (50% checkpoint)
  assert.equal(
    resolveUnfinishedLessonResumeSteps({
      isUnfinishedLesson: true,
      initialMasteredCount: 0,
      sessionTargetSteps: 50,
    }),
    0
  );
  assert.equal(
    resolveUnfinishedLessonResumeSteps({
      isUnfinishedLesson: true,
      initialMasteredCount: 12,
      sessionTargetSteps: 50,
    }),
    0
  );
  assert.equal(
    resolveUnfinishedLessonResumeSteps({
      isUnfinishedLesson: true,
      initialMasteredCount: 24,
      sessionTargetSteps: 50,
    }),
    0
  );
  assert.equal(
    resolveUnfinishedLessonResumeSteps({
      isUnfinishedLesson: true,
      initialMasteredCount: 25,
      sessionTargetSteps: 50,
    }),
    25
  );
  assert.equal(
    resolveUnfinishedLessonResumeSteps({
      isUnfinishedLesson: true,
      initialMasteredCount: 37,
      sessionTargetSteps: 50,
    }),
    25
  );

  // Odd step count (e.g. 65 steps -> 50% checkpoint is 33)
  assert.equal(
    resolveUnfinishedLessonResumeSteps({
      isUnfinishedLesson: true,
      initialMasteredCount: 32,
      sessionTargetSteps: 65,
    }),
    0
  );
  assert.equal(
    resolveUnfinishedLessonResumeSteps({
      isUnfinishedLesson: true,
      initialMasteredCount: 33,
      sessionTargetSteps: 65,
    }),
    33
  );

  // Strictly excluded for QuickGames, completed lessons ("K procvičování"), and mistake drills
  assert.equal(
    resolveUnfinishedLessonResumeSteps({
      isUnfinishedLesson: false,
      initialMasteredCount: 25,
      sessionTargetSteps: 50,
    }),
    0
  );
  assert.equal(
    resolveUnfinishedLessonResumeSteps({
      isUnfinishedLesson: false,
      initialMasteredCount: 50,
      sessionTargetSteps: 50,
    }),
    0
  );
  assert.equal(
    resolveUnfinishedLessonResumeSteps({
      isUnfinishedLesson: true,
      initialMasteredCount: 50,
      sessionTargetSteps: 50,
      isLessonCompleted: true,
    }),
    0
  );
});

test('getPracticeModeCycle excludes F_visual for lessons with zero uploaded images across all sizes and difficulties', () => {
  for (const itemCount of [1, 2, 6, 50]) {
    assert.equal(getPracticeModeCycle(true, '1pt', itemCount, false).includes('F_visual'), false);
    assert.equal(getPracticeModeCycle(false, '1pt', itemCount, false).includes('F_visual'), false);
    assert.equal(getPracticeModeCycle(false, '2pt', itemCount, false).includes('F_visual'), false);
  }
});





