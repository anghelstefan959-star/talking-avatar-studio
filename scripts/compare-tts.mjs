import { mkdir, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';
import { synthesizePiper, closePiper } from '../piper-speech.mjs';

const examples = [
  ['conversatie', 'Bună dimineața! Mă bucur să te revăd. Astăzi putem vorbi despre lumină și culoare.'],
  ['numere', 'La ora 10:15, consumul este de 12,5 kWh, iar costul este 150 lei.'],
  ['omografe', 'Doi copii mici se joacă. Am făcut 2 copii ale actelor. Ea este veselă, iar pe masă avem veselă de porțelan.']
];
const directory = new URL('../.runtime/comparatie-tts/', import.meta.url);
await mkdir(directory, { recursive: true });
const worker = new Worker(new URL('../speech-worker.mjs', import.meta.url));
const results = [];
try {
  for (const [name, text] of examples) {
    for (const engine of ['piper', 'espeak']) {
      const start = performance.now();
      let speech;
      if (engine === 'piper') {
        speech = await synthesizePiper(text, 1);
      } else {
        const reply = once(worker, 'message');
        worker.postMessage({ id: 1, text, language: 'ro', speed: 1 });
        const [result] = await reply;
        if (result.error) throw new Error(result.error);
        speech = result.speech;
      }
      const filename = `${name}-${engine}.wav`;
      await writeFile(new URL(filename, directory), Buffer.from(speech.audio, 'base64'));
      results.push({ name, engine, text, spokenText: speech.spokenText, duration: speech.duration, synthesisMs: Math.round(performance.now() - start), filename });
      console.log(`${filename} · ${speech.duration.toFixed(2)} s`);
    }
  }
  await writeFile(new URL('comparatie.json', directory), JSON.stringify(results, null, 2));
} finally {
  closePiper();
  await worker.terminate();
}
