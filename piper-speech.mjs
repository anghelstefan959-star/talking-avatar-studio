import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { makeCues } from './visemes.mjs';
import { preparePronunciation } from './public/pronunciation.js';

const root = new URL('./', import.meta.url);
const python = fileURLToPath(new URL('.runtime/piper-env/Scripts/python.exe', root));
const model = fileURLToPath(new URL('.runtime/voices/ro_RO-mihai-medium.onnx', root));
const config = model + '.json';
let process;
let sequence = 0;
const pending = new Map();

export function piperAvailable() {
  return existsSync(python) && existsSync(model) && existsSync(config);
}

function failure(message, status = 503) {
  return Object.assign(new Error(message), { status });
}

function start() {
  const child = spawn(python, ['-X', 'utf8', '-u', 'scripts/piper-worker.py'], {
    cwd: fileURLToPath(root), windowsHide: true, stdio: ['pipe', 'pipe', 'inherit']
  });
  process = child;
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  function fail(error) {
    if (process !== child) return;
    process = undefined;
    for (const job of pending.values()) {
      clearTimeout(job.timeout);
      job.reject(error);
    }
    pending.clear();
    child.kill();
  }
  lines.on('line', line => {
    try {
      const { id, speech, error } = JSON.parse(line);
      const job = pending.get(id);
      if (!job) return;
      pending.delete(id);
      clearTimeout(job.timeout);
      if (error) job.reject(failure(error, 502));
      else job.resolve(speech);
    } catch {
      fail(failure('Piper a returnat un răspuns invalid.', 502));
    }
  });
  child.on('error', () => fail(failure('Procesul Piper nu poate fi pornit. Rulează Instaleaza-Piper.ps1.')));
  child.on('exit', () => fail(failure('Procesul Piper s-a oprit. Încearcă din nou.')));
  child.stdin.on('error', () => fail(failure('Conexiunea cu Piper s-a întrerupt.')));
  return child;
}

// Keep the neural model in memory across sentences and Ollama fragments.
function request(text, speed) {
  if (!piperAvailable()) throw failure('Piper nu este instalat. Rulează Instaleaza-Piper.ps1.');
  if (pending.size >= 12) throw failure('Piper este ocupat. Încearcă din nou.');
  const child = process ?? start();
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(failure('Piper nu a răspuns la timp. Încearcă din nou.'));
    }, 60000);
    pending.set(id, { resolve, reject, timeout });
    child.stdin.write(JSON.stringify({ id, text, speed }) + '\n');
  });
}

export function closePiper() {
  process?.kill();
}

export async function synthesizePiper(text, speed) {
  const prepared = preparePronunciation(text, 'ro');
  if (!/[\p{L}\p{N}]/u.test(prepared.display)) {
    return { audio: '', duration: 0, spokenText: prepared.display, cues: [], audioPhonemes: [], engine: 'piper' };
  }
  const input = prepared.piperInput.replace(/(?<=\p{L})-(?=\p{L})/gu, ' ');
  const result = await request(input, speed);
  if (!Number.isFinite(result.duration) || result.duration <= 0 || !Array.isArray(result.events) || !result.audio) {
    throw failure('Piper nu a returnat audio și timpi valizi.', 502);
  }
  const { audio, duration, events } = result;
  const words = [...prepared.display.matchAll(/\p{L}+/gu)].length;
  const wordEvents = events.filter(event => event.type === 'word').length;
  if (words !== wordEvents) {
    throw failure('Piper nu a putut alinia cuvintele acestei fraze. Încearcă o reformulare sau motorul eSpeak.', 502);
  }
  return {
    audio, duration, engine: 'piper', spokenText: prepared.display,
    cues: makeCues(prepared.piperInput, 'ro', events, duration, prepared.display),
    audioPhonemes: makeCues(prepared.piperInput, 'en', events, duration)
  };
}
