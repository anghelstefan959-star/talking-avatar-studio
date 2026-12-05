function transitionWidth(left, right) {
  return Math.min(.033, (left.end - left.start) * .36, (right.end - right.start) * .36);
}

// Center each blend on its phoneme boundary while giving both poses time to settle.
export function poseAt(cues, index, elapsed) {
  const cue = cues[index];
  if (!cue) return {};
  const previous = cues[index - 1];
  const next = cues[index + 1];
  const entry = previous ? transitionWidth(previous, cue) : 0;
  const exit = next ? transitionWidth(cue, next) : 0;
  const sinceStart = elapsed - cue.start;
  const untilEnd = cue.end - elapsed;
  if (sinceStart < entry) {
    const t = .5 + .5 * sinceStart / entry;
    return { from: previous.shape, to: cue.shape, blend: t * t * (3 - 2 * t) };
  }
  if (untilEnd < exit) {
    const t = .5 - .5 * untilEnd / exit;
    return { from: cue.shape, to: next.shape, blend: t * t * (3 - 2 * t) };
  }
  return { from: cue.shape, to: cue.shape, blend: 1 };
}

export class Playback {
  context;
  clips = [];
  end = 0;

  async unlock() {
    this.context ??= new AudioContext();
    await this.context.resume();
  }

  async add(speech, gapAfter, signal) {
    const bytes = Uint8Array.from(atob(speech.audio), char => char.charCodeAt(0));
    const audio = await this.context.decodeAudioData(bytes.buffer);
    if (signal.aborted) return;
    const source = this.context.createBufferSource();
    source.buffer = audio;
    source.connect(this.context.destination);
    const start = Math.max(this.end, this.context.currentTime + .045);
    const end = start + audio.duration;
    this.end = end + gapAfter;
    const clip = { start, end, source, speech, index: 0, phonemeIndex: 0 };
    this.clips.push(clip);
    source.onended = () => {
      source.disconnect();
      this.clips = this.clips.filter(item => item !== clip);
    };
    source.start(start);
  }

  frame(interpolate = true) {
    const now = this.context?.currentTime ?? 0;
    const clip = this.clips.find(({ start, end }) => start <= now && now < end);
    if (!clip) return null;
    const elapsed = now - clip.start;
    const { cues } = clip.speech;
    while (cues[clip.index + 1]?.start <= elapsed) clip.index++;
    const cue = cues[clip.index];
    if (!cue) return { clip, elapsed, shape: 'REST' };
    const phones = clip.speech.audioPhonemes ?? cues;
    while (phones[clip.phonemeIndex + 1]?.start <= elapsed) clip.phonemeIndex++;
    const pose = interpolate ? poseAt(cues, clip.index, elapsed) : { from: cue.shape, to: cue.shape, blend: 1 };
    return {
      clip, elapsed, shape: cue.shape, phoneme: phones[clip.phonemeIndex]?.phoneme ?? '',
      word: cue.word, syllable: cue.syllable, syllables: cue.syllables, grapheme: cue.grapheme,
      source: cue.source, ...pose
    };
  }

  setPaused(paused) {
    return paused ? this.context.suspend() : this.context.resume();
  }

  stop() {
    for (const { source } of this.clips) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    this.clips = [];
    this.end = 0;
  }
}
