import { parentPort } from 'node:worker_threads';
import initialize from '@echogarden/espeak-ng-emscripten';
import { makeCues } from './visemes.mjs';
import { preparePronunciation } from './public/pronunciation.js';

const module = await initialize();
const engine = new module.eSpeakNGWorker();
const sampleRate = 22050;

function synthesize(text, language, voice, speed) {
  const samples = [];
  const events = [];
  let sampleCount = 0;
  const languageVoice = language === 'ro' ? 'ro' : 'en-us';
  engine.set_voice(`${languageVoice}+m2`);
  engine.set_pitch(38);
  engine.set_range(50);
  const baseRate = language === 'ro' ? 155 : 160;
  engine.set_rate(Math.round(baseRate * speed));
  const prepared = preparePronunciation(text, language);
  if (language === 'ro' && !/[\p{L}\p{N}]/u.test(prepared.display)) {
    return { audio: '', duration: 0, spokenText: prepared.display, cues: [] };
  }
  engine.synthesize(prepared.input, (pcm, batch) => {
    if (pcm?.length) {
      sampleCount += pcm.length;
      samples.push(Buffer.from(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)));
    }
    events.push(...batch);
  });

  const duration = sampleCount / sampleRate;
  const cues = makeCues(prepared.input, language, events, duration, prepared.display);
  const audioPhonemes = makeCues(prepared.input, 'en', events, duration);
  const pcm = Buffer.concat(samples);
  const wav = Buffer.alloc(44);
  wav.write('RIFF');
  wav.writeUInt32LE(36 + pcm.length, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(pcm.length, 40);

  return {
    audio: Buffer.concat([wav, pcm]).toString('base64'),
    duration,
    spokenText: prepared.display,
    cues,
    audioPhonemes
  };
}

parentPort.on('message', ({ id, text, language, voice, speed }) => {
  try {
    parentPort.postMessage({ id, speech: synthesize(text, language, voice, speed) });
  } catch (error) {
    parentPort.postMessage({ id, error: error.message });
  }
});
