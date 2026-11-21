import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTtsPayload } from './sound';

test('resolveTtsPayload always reads foreign term with lesson tts_lang and never Czech translation', () => {
  const payload = resolveTtsPayload(
    { term: '  house  ', translation: 'dům' },
    'en-US'
  );
  assert.deepEqual(payload, { text: 'house', lang: 'en-US' });
  assert.notEqual(payload.text, 'dům');
});

test('resolveTtsPayload preserves non-English lesson tts_lang and falls back safely', () => {
  assert.deepEqual(
    resolveTtsPayload({ term: 'der Bahnhof', translation: 'nádraží' }, 'de-DE'),
    { text: 'der Bahnhof', lang: 'de-DE' }
  );
  assert.deepEqual(
    resolveTtsPayload({ term: 'hola', translation: 'ahoj' }, ''),
    { text: 'hola', lang: 'en-US' }
  );
});
