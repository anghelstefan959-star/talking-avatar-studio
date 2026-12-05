import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';
import { test } from 'node:test';
import { analyzeRomanianWord, makeRomanianCues } from '../romanian-visemes.mjs';

test('Romanian syllable rules handle single consonants, clusters and exceptions', () => {
  for (const [word, expected] of [
    ['mama', 'ma-ma'], ['fluture', 'flu-tu-re'], ['carte', 'car-te'],
    ['cablu', 'ca-blu'], ['codru', 'co-dru'], ['albastru', 'al-bas-tru'],
    ['puncte', 'punc-te'], ['jertfă', 'jert-fă'], ['cheamă', 'chea-mă'],
    ['gheață', 'ghea-ță'], ['ceapă', 'cea-pă'], ['ciorbă', 'cior-bă'],
    ['ghiozdan', 'ghioz-dan'], ['ființă', 'fi-in-ță'], ['reuniune', 're-u-ni-u-ne'],
    ['iepure', 'ie-pu-re'], ['pâine', 'pâi-ne'], ['copíi', 'co-pii']
  ]) {
    assert.equal(analyzeRomanianWord(word).syllables.join('-'), expected, word);
  }
});

test('auxiliary letters and final i never add a spurious open vowel pose', () => {
  const ceapa = analyzeRomanianWord('ceapă');
  assert.equal(ceapa.units[0].phone, 'tʃ');
  assert.equal(ceapa.units[0].grapheme, 'ce');
  assert.equal(ceapa.units[1].shape, 'A');
  assert.equal(analyzeRomanianWord('ghem').units[0].phone, 'ɡ');
  assert.equal(analyzeRomanianWord('cinci').units.at(-1).phone, 'tʃ');
  assert.equal(analyzeRomanianWord('pomi').units.at(-1).shape, 'MBP');
  assert.equal(analyzeRomanianWord('afli').units.at(-1).shape, 'EI');
});

test('Romanian shapes depend on spelling even when timing phonemes differ', () => {
  const event = (type, ms, id) => ({ type, audio_position: ms, id });
  const timings = [
    event('word', 0, 1), event('phoneme', 0, 'u'),
    event('phoneme', 900, ''), event('end', 1000)
  ];
  const cues = makeRomanianCues('Mama', timings, 1);
  assert.deepEqual(cues.filter(cue => cue.word).map(cue => cue.shape), ['MBP', 'A', 'MBP', 'A']);
  assert.equal(cues.at(-1).shape, 'REST');
  assert.equal(cues.at(-1).start, .9);
  assert.equal(cues.at(-1).end, 1);
});

test('audio alignment covers the whole word including a hiatus pause', async () => {
  const worker = new Worker(new URL('../speech-worker.mjs', import.meta.url));
  try {
    for (const speed of [.75, 1.5]) {
      worker.postMessage({ id: 1, text: 'Mama vede o ființă. Cinci pomi.', language: 'ro', speed });
      const [{ speech, error }] = await once(worker, 'message');
      assert.ifError(error);
      assert.equal(speech.cues[0].start, 0);
      assert.equal(speech.cues.at(-1).end, speech.duration);
      assert(speech.cues.every((cue, i) => cue.end > cue.start && (!i || speech.cues[i - 1].end === cue.start)));
      const fiinta = speech.cues.filter(cue => cue.word === 'fiínță');
      assert.equal(fiinta[0].syllables, 'fi·in·ță');
      const lastSourceVowel = speech.audioPhonemes.find(cue =>
        cue.start >= fiinta[0].start && cue.end <= fiinta.at(-1).end && cue.phoneme === 'ə');
      assert(lastSourceVowel, 'last vowel remains inside the word window');
      assert(speech.cues.every(cue => cue.source === 'ro-regex'));
    }
    worker.postMessage({ id: 2, text: 'My friend sees a blue butterfly.', language: 'en', speed: 1 });
    const [{ speech }] = await once(worker, 'message');
    assert.deepEqual(speech.cues, speech.audioPhonemes);
  } finally {
    await worker.terminate();
  }
});
