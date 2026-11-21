import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceAdaptiveQueue,
  buildLetterTiles,
  buildMultipleChoiceOptions,
  buildSessionQueue,
  calculateAwardedPoints,
  computeStreakUpdate,
  evaluateTranslation,
  getComboMultiplier,
  parseBulkVocabulary,
  parseOcrVocabulary,
} from './learningEngine';
import {
  canAccessOwnerCenter,
  canAccessTeacherStudio,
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
