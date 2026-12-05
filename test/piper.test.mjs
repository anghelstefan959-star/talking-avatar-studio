import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closePiper, piperAvailable, synthesizePiper } from '../piper-speech.mjs';
import { preparePronunciation } from '../public/pronunciation.js';

test('Piper receives IPA overrides with the intended lexical stress', () => {
  const prepared = preparePronunciation('Doi copii mici. Două copii ale actelor. O ființă.', 'ro');
  assert.match(prepared.piperInput, /\[\[kopˈiɪ\]\]/u);
  assert.match(prepared.piperInput, /\[\[kˈopiɪ\]\]/u);
  assert.match(prepared.piperInput, /\[\[fiˈintsə\]\]/u);
  assert(!prepared.piperInput.includes("fi'ints@"));
});

test('Piper Mihai produces timed audio at both speed extremes', {
  skip: !piperAvailable(),
  timeout: 90000
}, async () => {
  try {
    const text = 'Doi copii se joacă. Am 2 copii ale actelor și consum 12,5 kWh. Ea este veselă, iar pe masă avem veselă de porțelan.';
    const slow = await synthesizePiper(text, .75);
    const fast = await synthesizePiper(text, 1.5);
    assert(slow.duration > fast.duration * 1.3);
    for (const speech of [slow, fast]) {
      const wav = Buffer.from(speech.audio, 'base64');
      assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
      assert.equal((wav.length - 44) / 44100, speech.duration);
      assert.equal(speech.cues[0].start, 0);
      assert.equal(speech.cues.at(-1).end, speech.duration);
      assert.equal(speech.audioPhonemes.at(-1).end, speech.duration);
      assert(speech.cues.every((cue, i) => cue.end > cue.start && (!i || speech.cues[i - 1].end === cue.start)));
      const phonemes = speech.audioPhonemes.map(cue => cue.phoneme).join(' ');
      assert.match(phonemes, /k o p ˈi ɪ/u);
      assert.match(phonemes, /k ˈo p i ɪ/u);
      assert(speech.cues.some(cue => cue.syllables === 'co·pii'));
    }
  } finally {
    closePiper();
  }
});
