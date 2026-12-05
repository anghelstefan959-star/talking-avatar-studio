import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import { closePiper, piperAvailable, synthesizePiper } from './piper-speech.mjs';

const ollama = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';
const port = Number(process.env.PORT ?? 4173);
const worker = new Worker(new URL('./speech-worker.mjs', import.meta.url));
process.once('exit', closePiper);
process.once('SIGINT', () => { closePiper(); process.exit(0); });
process.once('SIGTERM', () => { closePiper(); process.exit(0); });
const pending = new Map();
let sequence = 0;
let speechError;

worker.on('message', ({ id, speech, error }) => {
  const job = pending.get(id);
  pending.delete(id);
  if (error) job?.reject(new Error(error));
  else job?.resolve(speech);
});
worker.on('error', error => {
  speechError = error;
  for (const job of pending.values()) job.reject(error);
  pending.clear();
});

function synthesize(text, language, voice, speed) {
  if (speechError) throw speechError;
  if (pending.size >= 12) throw new HttpError(503, 'Motorul vocal este ocupat. Încearcă din nou.');
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, text, language, voice, speed });
  });
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(response, value, status = 200) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

async function readInput(request) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new HttpError(415, 'Trimite datele în format JSON.');
  }
  const bytes = [];
  let size = 0;
  let tooLarge = false;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 16_384) tooLarge = true;
    if (!tooLarge) bytes.push(chunk);
  }
  if (tooLarge) throw new HttpError(413, 'Mesajul este prea lung.');
  try {
    const data = JSON.parse(Buffer.concat(bytes).toString('utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data;
  } catch {
    throw new HttpError(400, 'Date JSON invalide.');
  }
}

async function askOllama(path, options) {
  try {
    return await fetch(new URL(path, ollama), options);
  } catch (error) {
    if (options?.signal?.aborted) throw error;
    throw new HttpError(503, 'Ollama nu răspunde. Verifică dacă aplicația Ollama este pornită.');
  }
}

async function streamChat(response, text, language, model) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  response.once('close', cancel);
  try {
    const upstream = await askOllama('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model, stream: true, think: false,
        options: { num_predict: 220, num_ctx: 2048 },
        messages: [
          { role: 'system', content: language === 'ro'
            ? 'Răspunde în română, în 2–4 propoziții scurte, conversaționale și potrivite pentru rostire. Scrie cu diacritice, fără liste, Markdown sau etichete.'
            : 'Answer in English in 2–4 short, conversational sentences suitable for speaking. Use plain text without lists, Markdown or labels.' },
          { role: 'user', content: text }
        ]
      })
    });
    if (!upstream.ok) {
      const detail = await upstream.json().catch(() => ({}));
      throw new HttpError(502, detail.error ?? 'Ollama a respins cererea.');
    }

    response.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' });
    const write = data => response.write(JSON.stringify(data) + '\n');
    const decoder = new TextDecoder();
    let buffer = '';
    let finished = false;
    function processLine(line) {
      if (!line.trim()) return;
      const data = JSON.parse(line);
      if (data.error) throw new Error(data.error);
      if (data.message?.content) write({ text: data.message.content });
      if (data.done) finished = true;
    }
    for await (const chunk of upstream.body) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) processLine(line);
    }
    processLine(buffer + decoder.decode());
    if (!finished) throw new Error('Fluxul Ollama s-a întrerupt înainte de final.');
    write({ done: true });
    response.end();
  } finally {
    response.off('close', cancel);
    controller.abort();
  }
}

const assets = new Map([
  ['/', ['public/index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['public/style.css', 'text/css; charset=utf-8']],
  ['/app.js', ['public/app.js', 'text/javascript; charset=utf-8']],
  ['/avatar.js', ['public/avatar.js', 'text/javascript; charset=utf-8']],
  ['/playback.js', ['public/playback.js', 'text/javascript; charset=utf-8']],
  ['/speech-text.js', ['public/speech-text.js', 'text/javascript; charset=utf-8']],
  ['/pronunciation.js', ['public/pronunciation.js', 'text/javascript; charset=utf-8']],
  ['/romanian-numbers.js', ['public/romanian-numbers.js', 'text/javascript; charset=utf-8']],
  ['/romanian-speech.js', ['public/romanian-speech.js', 'text/javascript; charset=utf-8']],
  ['/performer.glb', ['public/performer.glb', 'model/gltf-binary']],
  ['/vendor/three.js', ['node_modules/three/build/three.module.min.js', 'text/javascript; charset=utf-8']],
  ['/vendor/loaders/GLTFLoader.js', ['node_modules/three/examples/jsm/loaders/GLTFLoader.js', 'text/javascript; charset=utf-8']],
  ['/vendor/utils/BufferGeometryUtils.js', ['node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', 'text/javascript; charset=utf-8']]
]);

const server = createServer(async (request, response) => {
  try {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (request.method === 'GET' && assets.has(path)) {
      const [filename, type] = assets.get(path);
      const body = await readFile(new URL(filename, import.meta.url));
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
      response.end(body);
      return;
    }
    if (request.method === 'GET' && path === '/api/models') {
      const upstream = await askOllama('/api/tags', { signal: AbortSignal.timeout(4000) });
      if (!upstream.ok) throw new HttpError(502, 'Lista modelelor Ollama este indisponibilă.');
      const data = await upstream.json();
      return json(response, { models: (data.models ?? []).map(model => model.name) });
    }
    if (request.method === 'GET' && path === '/api/tts') {
      return json(response, { piper: piperAvailable() });
    }
    if (request.method === 'POST' && ['/api/chat', '/api/speech'].includes(path)) {
      const { text, language, model, voice = 'masculine', speed = 1, engine = 'espeak' } = await readInput(request);
      const maxLength = path === '/api/chat' ? 2000 : 450;
      if (typeof text !== 'string' || !text.trim() || text.length > maxLength || !['ro', 'en'].includes(language)) {
        throw new HttpError(400, 'Verifică textul și limba selectată.');
      }
      if (path === '/api/speech') {
        const profile = voice === 'standard' ? 'masculine' : voice;
        if (profile !== 'masculine') {
          throw new HttpError(400, 'Profil vocal necunoscut.');
        }
        if (!Number.isFinite(speed) || speed < .75 || speed > 1.5) {
          throw new HttpError(400, 'Viteza vocii trebuie să fie între 0,75× și 1,5×.');
        }
        if (!['espeak', 'piper'].includes(engine)) throw new HttpError(400, 'Motor TTS necunoscut.');
        if (engine === 'piper') {
          if (language !== 'ro') throw new HttpError(400, 'Vocea Piper Mihai este disponibilă în română.');
          return json(response, await synthesizePiper(text, speed));
        }
        return json(response, await synthesize(text, language, profile, speed));
      }
      if (typeof model !== 'string' || !model.trim() || model.length > 200) {
        throw new HttpError(400, 'Selectează un model Ollama.');
      }
      return await streamChat(response, text, language, model);
    }
    json(response, { error: 'Pagina nu există.' }, 404);
  } catch (error) {
    if (response.destroyed) return;
    if (response.headersSent) {
      response.end(JSON.stringify({ error: error.message }) + '\n');
    } else {
      const message = error.status ? error.message : 'A apărut o eroare în serverul local.';
      if (!error.status) console.error(error);
      json(response, { error: message }, error.status ?? 500);
    }
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Talking Avatar Studio · http://127.0.0.1:${server.address().port}`);
});
