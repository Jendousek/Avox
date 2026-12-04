import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBcp47Lang,
  readAutoPlayAudioPref,
  resolveTtsPayload,
  writeAutoPlayAudioPref,
} from './sound';

test('normalizeBcp47Lang dynamically maps language names, Czech labels, pairs, and codes to BCP-47 tags', () => {
  assert.equal(normalizeBcp47Lang('it'), 'it-IT');
  assert.equal(normalizeBcp47Lang('Italština'), 'it-IT');
  assert.equal(normalizeBcp47Lang('Čeština → Francouzština'), 'fr-FR');
  assert.equal(normalizeBcp47Lang('Čeština -> Španělština'), 'es-ES');
  assert.equal(normalizeBcp47Lang('de-DE'), 'de-DE');
  assert.equal(normalizeBcp47Lang('en-GB'), 'en-GB');
  assert.equal(normalizeBcp47Lang('Deutsch'), 'de-DE');
  assert.equal(normalizeBcp47Lang('polština'), 'pl-PL');
  assert.equal(normalizeBcp47Lang(''), 'en-US');
  assert.equal(normalizeBcp47Lang(null), 'en-US');
});

test('resolveTtsPayload always reads foreign term with normalized lesson tts_lang and never Czech translation', () => {
  const payload = resolveTtsPayload(
    { term: '  house  ', translation: 'dům' },
    'en-US'
  );
  assert.deepEqual(payload, { text: 'house', lang: 'en-US' });
  assert.notEqual(payload.text, 'dům');

  const italianPayload = resolveTtsPayload(
    { term: 'la chiave', translation: 'klíč' },
    'Italština'
  );
  assert.deepEqual(italianPayload, { text: 'la chiave', lang: 'it-IT' });
  assert.notEqual(italianPayload.text, 'klíč');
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

test('readAutoPlayAudioPref defaults to true safely when localStorage is unavailable', () => {
  assert.equal(readAutoPlayAudioPref(), true);
  // Ensure writeAutoPlayAudioPref is safe to call without window/localStorage
  assert.doesNotThrow(() => writeAutoPlayAudioPref(false));
});
