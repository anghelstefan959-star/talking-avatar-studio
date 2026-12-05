import { morphNames, setupAvatar } from './avatar.js';
import { Playback } from './playback.js';
import { pauseAfter, splitFragment } from './speech-text.js';
import { stripSpeechCode } from './romanian-speech.js';

const byId = id => document.getElementById(id);
const elements = Object.fromEntries([
  'avatar', 'asset-name', 'reset-view', 'stage-error', 'stage-status', 'stage-state', 'viseme', 'cue-track', 'playhead', 'time',
  'connection', 'connection-text', 'mode-direct', 'mode-chat', 'speech-form', 'language', 'speed', 'model-field', 'model', 'tts-engine', 'tts-status',
  'input-label', 'input', 'example', 'count', 'submit', 'submit-label', 'stop', 'feedback', 'output', 'pronunciation', 'spoken-text',
  'inspector', 'inspect-pose', 'transition', 'pause', 'replay', 'inspect-ipa', 'morph-weights', 'syllable-info',
  'metric-mode', 'metric-text', 'metric-audio', 'metric-fps'
].map(id => [id, byId(id)]));
const input = elements.input;
const playback = new Playback();
const examples = {
  direct: {
    ro: input.value,
    en: 'Dr. Adams tests a 3D avatar. Ollama sends text to an API, and Three.js animates a GLB model.'
  },
  chat: {
    ro: 'Explică pe scurt cum se formează un curcubeu.',
    en: 'Briefly explain how a rainbow forms.'
  }
};
let mode = 'direct';
let current;
let drawnClip;
let lastSpeech;
let piperInstalled = false;
const formatWeight = new Intl.NumberFormat('ro', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const weightRows = morphNames.map(name => {
  const row = document.createElement('div');
  const term = document.createElement('dt');
  const value = document.createElement('dd');
  const bar = document.createElement('meter');
  term.textContent = name;
  value.textContent = formatWeight.format(0);
  bar.setAttribute('aria-hidden', 'true');
  row.append(term, value, bar);
  elements['morph-weights'].append(row);
  return { value, bar };
});

function writeText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function updateCount() {
  elements.count.textContent = `${input.value.length} / ${input.maxLength}`;
}
function updateButtons() {
  elements.submit.disabled = Boolean(current) || (mode === 'chat' && !elements.model.value) ||
    (elements['tts-engine'].value === 'piper' && !piperInstalled);
  elements.stop.disabled = !current;
  elements['mode-direct'].disabled = Boolean(current);
  elements['mode-chat'].disabled = Boolean(current);
  elements['inspect-pose'].disabled = Boolean(current);
  elements.pause.disabled = !current?.playing || current.pausePending;
  elements.pause.textContent = current?.paused ? 'Continuă' : 'Pauză';
  elements.replay.disabled = Boolean(current) || !lastSpeech;
}

function updateTts() {
  const piperOption = elements['tts-engine'].querySelector('[value="piper"]');
  piperOption.disabled = elements.language.value !== 'ro';
  if (piperOption.disabled) elements['tts-engine'].value = 'espeak';
  const selectedPiper = elements['tts-engine'].value === 'piper';
  elements['tts-status'].textContent = selectedPiper
    ? piperInstalled ? 'Voce masculină locală · Prima redare încarcă modelul Mihai.' : 'Piper necesită instalare. Rulează Instaleaza-Piper.ps1.'
    : 'Voce masculină locală · eSpeak';
  updateButtons();
}

async function checkTts() {
  try {
    const response = await fetch('/api/tts');
    if (!response.ok) throw new Error();
    piperInstalled = (await response.json()).piper === true;
    if (!piperInstalled) elements['tts-engine'].value = 'espeak';
  } catch {
    elements['tts-engine'].value = 'espeak';
  }
  updateTts();
}
function showMessage(message = '') {
  elements.feedback.textContent = message;
  elements.feedback.hidden = !message;
}
function changeMode(next) {
  if (next === mode) return;
  const oldSample = examples[mode][elements.language.value];
  mode = next;
  const chat = mode === 'chat';
  elements['mode-direct'].setAttribute('aria-pressed', String(!chat));
  elements['mode-chat'].setAttribute('aria-pressed', String(chat));
  elements['model-field'].hidden = !chat;
  elements['input-label'].textContent = chat ? 'Mesaj pentru Ollama' : 'Text pentru avatar';
  elements['submit-label'].textContent = chat ? 'Generează și redă' : 'Redă textul';
  if (!input.value.trim() || input.value === oldSample) input.value = examples[mode][elements.language.value];
  showMessage();
  updateCount();
  updateButtons();
}

async function checkModels() {
  const button = elements.connection;
  button.disabled = true;
  const status = elements['connection-text'];
  status.textContent = 'Verific Ollama…';
  try {
    const response = await fetch('/api/models', { cache: 'no-store' });
    if (!response.ok) throw new Error();
    const { models } = await response.json();
    const previous = elements.model.value;
    elements.model.replaceChildren(...models.map(model => new Option(model, model)));
    if (!models.length) elements.model.add(new Option('Niciun model', ''));
    const preferred = [previous, 'qwen3.5:4b', 'llama3.2:3b'].find(model => models.includes(model));
    if (preferred) elements.model.value = preferred;
    button.dataset.state = 'online';
    status.textContent = models.length ? 'Ollama conectat' : 'Ollama fără modele';
  } catch {
    elements.model.replaceChildren(new Option('Ollama indisponibil', ''));
    button.dataset.state = 'offline';
    status.textContent = 'Ollama indisponibil';
  } finally {
    button.disabled = false;
    updateButtons();
  }
}

async function post(url, payload, signal) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal
  });
  if (!response.ok) throw new Error((await response.json()).error ?? 'Cererea a eșuat.');
  return response;
}

async function readChat(response, onText) {
  let buffer = '';
  let complete = false;
  function processLine(line) {
    if (!line.trim()) return;
    const data = JSON.parse(line);
    if (data.error) throw new Error(data.error);
    if (data.text) onText(data.text);
    if (data.done) complete = true;
  }
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    lines.forEach(processLine);
  }
  processLine(buffer);
  if (!complete) throw new Error('Fluxul de text s-a întrerupt.');
}

function end(session, message) {
  if (!session || current !== session) return;
  session.controller.abort();
  playback.stop();
  updateFps(session.metrics);
  current = undefined;
  updateButtons();
  if (message) showMessage(message);
}

function beginSession(label, state) {
  const session = {
    controller: new AbortController(), state, prepared: false, paused: false,
    metrics: { started: performance.now(), count: 0, span: 0, lastUpdate: 0 }
  };
  current = session;
  elements['inspect-pose'].value = '';
  elements.pronunciation.hidden = true;
  elements['metric-mode'].textContent = label;
  for (const name of ['metric-text', 'metric-audio', 'metric-fps']) elements[name].textContent = '—';
  renderTrack();
  showMessage();
  updateButtons();
  return session;
}

function showPronunciation(clips) {
  elements.pronunciation.hidden = !clips.some(({ speech, original }) => speech.spokenText !== original);
  if (!elements.pronunciation.hidden) {
    elements['spoken-text'].textContent = clips.map(({ speech }) => speech.spokenText).join(' ');
  }
}

function updateFps(metrics) {
  if (metrics.span > 0) {
    writeText(elements['metric-fps'], `${formatWeight.format(metrics.count * 1000 / metrics.span)} FPS`);
  }
}

function observeRender(frame, weights, now) {
  if (elements.inspector.open) {
    writeText(elements['inspect-ipa'], frame?.phoneme || '—');
    const syllable = elements['syllable-info'];
    syllable.hidden = !frame?.syllable;
    if (frame?.syllable) {
      writeText(syllable, `${frame.syllables} · silaba „${frame.syllable}” · grafem „${frame.grapheme}” · reguli RO`);
    }
    weightRows.forEach(({ value, bar }, axis) => {
      const rounded = Math.round(weights[axis] * 100) / 100;
      writeText(value, formatWeight.format(rounded));
      if (bar.value !== rounded) bar.value = rounded;
    });
  }
  if (!current) return;
  const metrics = current.metrics;
  if (!frame?.clip || frame.paused || document.hidden) {
    metrics.previousFrame = undefined;
    return;
  }
  if (metrics.previousFrame !== undefined && now > metrics.previousFrame) {
    metrics.span += now - metrics.previousFrame;
    metrics.count++;
  }
  metrics.previousFrame = now;
  if (now - metrics.lastUpdate >= 250) {
    updateFps(metrics);
    metrics.lastUpdate = now;
  }
}

elements['speech-form'].addEventListener('submit', async event => {
  event.preventDefault();
  if (current || !input.value.trim() || elements.submit.disabled) return;
  const language = elements.language.value;
  const speed = Number(elements.speed.value);
  const engine = elements['tts-engine'].value;
  const text = input.value.trim();
  const chat = mode === 'chat';
  const model = elements.model.value;
  const languageName = elements.language.selectedOptions[0].text;
  const label = chat ? `Ollama · ${model}` : 'Text direct';
  const session = beginSession(`${label} · ${languageName} · ${engine === 'piper' ? 'Piper Mihai' : 'eSpeak'} · ${speed}×`, chat ? 'Generez răspunsul' : 'Pregătesc vocea');
  const { signal } = session.controller;
  const recording = [];
  let buffer = '';
  let queue = Promise.resolve();
  const transcript = document.createTextNode(chat ? '' : text);
  elements.output.replaceChildren(transcript);

  function queueFragments(final = false) {
    if (language === 'ro') buffer = stripSpeechCode(buffer, final);
    for (let cut = splitFragment(buffer, language, final); cut; cut = splitFragment(buffer, language, final)) {
      const fragment = buffer.slice(0, cut).trim();
      buffer = buffer.slice(cut);
      if (!fragment) continue;
      queue = queue.then(async () => {
        if (signal.aborted) return;
        const response = await post('/api/speech', { text: fragment, language, speed, engine }, signal);
        const speech = await response.json();
        if (!speech.duration) return;
        const pause = pauseAfter(fragment) / speed;
        await playback.add(speech, pause, signal);
        if (signal.aborted) return;
        recording.push({ speech, pause, original: fragment });
        showPronunciation(recording);
      }).catch(error => end(session, error.message));
    }
  }

  try {
    await playback.unlock();
    if (signal.aborted) return;
    if (chat) {
      const response = await post('/api/chat', { text, language, model }, signal);
      await readChat(response, token => {
        if (!session.metrics.hasText && token.trim()) {
          session.metrics.hasText = true;
          elements['metric-text'].textContent = `${Math.round(performance.now() - session.metrics.started)} ms`;
        }
        transcript.appendData(token);
        elements.output.scrollTop = elements.output.scrollHeight;
        buffer += token;
        queueFragments();
      });
      if (!elements.output.textContent.trim()) throw new Error('Ollama a terminat fără text de rostit.');
    } else {
      buffer = text;
    }
    session.state = 'Pregătesc vocea';
    queueFragments(true);
    await queue;
    if (signal.aborted) return;
    if (!recording.length) {
      end(session, 'Textul nu conține cuvinte de rostit.');
      return;
    }
    lastSpeech = { clips: recording, text: transcript.data };
    session.prepared = true;
  } catch (error) {
    if (!signal.aborted) end(session, error.message);
  }
});

elements.pause.addEventListener('click', async () => {
  const session = current;
  if (!session?.playing || session.pausePending) return;
  session.pausePending = true;
  updateButtons();
  try {
    const paused = !session.paused;
    await playback.setPaused(paused);
    if (current === session) session.paused = paused;
  } catch (error) {
    end(session, error.message);
  } finally {
    session.pausePending = false;
    updateButtons();
  }
});

elements.replay.addEventListener('click', async () => {
  if (current || !lastSpeech) return;
  const { clips, text } = lastSpeech;
  const session = beginSession('Reluare audio', 'Pregătesc redarea');
  const { signal } = session.controller;
  elements.output.textContent = text;
  showPronunciation(clips);
  try {
    await playback.unlock();
    for (const { speech, pause } of clips) {
      if (signal.aborted) return;
      await playback.add(speech, pause, signal);
    }
    session.prepared = true;
  } catch (error) {
    if (!signal.aborted) end(session, error.message);
  }
});

function renderTrack(clip) {
  drawnClip = clip;
  const track = elements['cue-track'];
  for (const segment of track.querySelectorAll('span')) segment.remove();
  if (!clip) {
    elements.time.textContent = '0.00 s';
    return;
  }
  const { cues, duration } = clip.speech;
  const bars = document.createDocumentFragment();
  for (const cue of cues) {
    if (cue.shape === 'REST') continue;
    const segment = document.createElement('span');
    segment.dataset.shape = cue.shape;
    segment.style.left = `${cue.start / duration * 100}%`;
    segment.style.width = `${(cue.end - cue.start) / duration * 100}%`;
    bars.append(segment);
  }
  track.prepend(bars);
}

const shapeLabels = { A: 'A / O', EI: 'E / I', MBP: 'M / B / P', FV: 'F / V', U: 'U / W', LTD: 'L / T / D', REST: 'Repaus' };
function animationFrame() {
  if (current?.prepared && !playback.clips.length) end(current);
  let frame = playback.frame(elements.transition.value === 'smooth');
  if (frame && current) {
    frame.paused = current.paused;
    if (!current.playing) {
      current.playing = true;
      elements['metric-audio'].textContent = `${Math.round(performance.now() - current.metrics.started)} ms`;
      updateButtons();
    }
  } else if (!current && elements['inspect-pose'].value) {
    const shape = elements['inspect-pose'].value;
    frame = { shape, from: shape, to: shape };
  }
  updateAnimationDisplay(frame);
  return frame;
}

function updateAnimationDisplay(frame) {
  const hasAudio = Boolean(frame?.clip);
  if (hasAudio && frame.clip !== drawnClip) renderTrack(frame.clip);
  const state = current?.paused ? 'paused' : hasAudio ? 'playing' : current ? 'loading' : 'idle';
  const label = current?.paused ? 'În pauză' : hasAudio ? 'Vorbește' : current?.state ?? (frame ? 'Poziție manuală' : 'În așteptare');
  if (elements['stage-status'].dataset.state !== state) elements['stage-status'].dataset.state = state;
  if (elements['stage-state'].textContent !== label) elements['stage-state'].textContent = label;
  const shape = shapeLabels[frame?.shape ?? 'REST'];
  if (elements.viseme.textContent !== shape) elements.viseme.textContent = shape;
  elements.viseme.title = frame?.phoneme ? `Fonem IPA: ${frame.phoneme}` : '';
  elements.playhead.style.opacity = hasAudio ? '1' : '0';
  if (hasAudio) {
    elements.playhead.style.left = `${frame.elapsed / frame.clip.speech.duration * 100}%`;
    elements.time.textContent = `${frame.elapsed.toFixed(2)} s`;
  }
}

elements['mode-direct'].addEventListener('click', () => changeMode('direct'));
elements['mode-chat'].addEventListener('click', () => changeMode('chat'));
elements.example.addEventListener('click', () => {
  input.value = examples[mode][elements.language.value];
  updateCount();
  input.focus();
});
elements.language.addEventListener('change', () => {
  if (Object.values(examples[mode]).includes(input.value)) {
    input.value = examples[mode][elements.language.value];
    updateCount();
  }
  if (elements.language.value === 'ro' && piperInstalled) elements['tts-engine'].value = 'piper';
  updateTts();
});
elements['tts-engine'].addEventListener('change', updateTts);
elements.model.addEventListener('change', updateButtons);
input.addEventListener('input', updateCount);
elements.stop.addEventListener('click', () => end(current));
elements.connection.addEventListener('click', checkModels);
document.addEventListener('visibilitychange', () => {
  if (current) current.metrics.previousFrame = undefined;
});
updateCount();
updateButtons();
checkModels();
checkTts();

const stageError = elements['stage-error'];

try {
  const selectModel = setupAvatar(elements.avatar, elements['reset-view'], animationFrame, observeRender);
  selectModel('/performer.glb').catch(error => {
    console.error(error);
    stageError.textContent = 'Modelul umanoid nu s-a putut încărca.';
    stageError.hidden = false;
  });
} catch (error) {
  console.error(error);
  stageError.textContent = 'Previzualizarea 3D este indisponibilă. Verifică dacă browserul permite WebGL.';
  stageError.hidden = false;
  function monitor() {
    animationFrame();
    requestAnimationFrame(monitor);
  }
  requestAnimationFrame(monitor);
}
