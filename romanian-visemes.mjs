// Orthographic exceptions resolve hiatus, diphthongs and final syllabic i.
// The general rules intentionally keep unknown loanwords available for inspection.
const exceptions = {
  copii: 'co-pii', copiii: 'co-pi-ii', ființă: 'fi-in-ță', știință: 'ști-in-ță',
  fiică: 'fii-că', fiind: 'fi-ind', alee: 'a-le-e', idee: 'i-de-e',
  alcool: 'al-co-ol', poezie: 'po-e-zi-e', poet: 'po-et',
  aer: 'a-er', aeroport: 'a-e-ro-port', reuniune: 're-u-ni-u-ne',
  iepure: 'ie-pu-re', iarbă: 'iar-bă', doi: 'doi', trei: 'trei',
  două: 'do-uă', nouă: 'no-uă', eu: 'eu', ei: 'ei', ea: 'ea',
  este: 'es-te', ești: 'ești', erau: 'e-rau',
  geologie: 'ge-o-lo-gi-e', cianură: 'ci-a-nu-ră', ghiozdan: 'ghioz-dan',
  afli: 'a-fli', umbli: 'um-bli', codri: 'co-dri', membri: 'mem-bri'
};
const finalVowel = new Set(['fi', 'zi', 'și', 'ci', 'a', 'i', 'mi', 'ți']);
const vowels = /^[aăâeéiíîoóuú]$/u;
const diphthongs = /^(?:ea|oa|ia|ie|io|ua|uă|ai|au|ei|eu|oi|ou|ui|iu|âi|îi)$/u;
const triphthongs = /^(?:eai|eau|iai|iau|ioa|oai)$/u;
const lexicalHiatus = new Set(['geologie', 'cianură']);
const onsets = /^(?:[bcdfghkptv][lr])$/u;
const threeSplit = /^(?:lpt|mpt|mpț|ncs|ncș|nct|ncț|ndv|rct|rtf|stm)$/u;
const phones = {
  a: 'a', ă: 'ə', â: 'ɨ', î: 'ɨ', e: 'e', i: 'i', o: 'o', u: 'u',
  b: 'b', p: 'p', m: 'm', f: 'f', v: 'v', c: 'k', g: 'ɡ', h: 'h',
  d: 'd', t: 't', n: 'n', l: 'l', r: 'r', s: 's', z: 'z', ș: 'ʃ', ț: 'ts',
  j: 'ʒ', k: 'k', q: 'k', w: 'w', y: 'j'
};
const letters = /ch(?=[ei])|gh(?=[ei])|[a-zăâîșț]/gu;

function normalize(word) {
  return word.normalize('NFD').replace(/\u0301/gu, '').normalize('NFC')
    .toLowerCase().replace(/[şţ]/gu, char => char === 'ş' ? 'ș' : 'ț');
}

function graphemes(word) {
  const tokens = [...word.matchAll(letters)].map(match => ({
    text: match[0], start: match.index, end: match.index + match[0].length,
    vowel: vowels.test(match[0]), silent: false
  }));
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const next = tokens[i + 1];
    const following = tokens[i + 2];
    const soft = /^[cg]$/u.test(token.text) && /^[ei]$/u.test(next?.text ?? '');
    token.phone = token.text === 'ch' ? 'k' : token.text === 'gh' ? 'ɡ'
      : soft ? token.text === 'c' ? 'tʃ' : 'dʒ' : phones[token.text] ?? 'ks';
    const auxiliary = next && following?.vowel && (
      /^[cg]$/u.test(token.text) && /^[ei]$/u.test(next.text) ||
      /^(?:ch|gh)$/u.test(token.text) && next.text === 'i'
    );
    if (auxiliary && !lexicalHiatus.has(word)) {
      token.text += next.text;
      token.end = next.end;
      tokens.splice(i + 1, 1);
    }
  }
  const last = tokens.at(-1);
  const hasOtherVowel = tokens.slice(0, -1).some(token => token.vowel);
  const syllabicEnding = /[bcdfghkptv][lr]i$/u.test(word);
  if (last?.text === 'i' && !tokens.at(-2)?.vowel && hasOtherVowel &&
      !syllabicEnding && !finalVowel.has(word)) {
    last.vowel = false;
    last.silent = true;
    last.phone = 'ʲ';
  }
  return tokens;
}

function syllabify(word, tokens) {
  if (Object.hasOwn(exceptions, word)) return exceptions[word].split('-');
  const nuclei = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!tokens[i].vowel) continue;
    let end = i;
    const three = tokens.slice(i, i + 3).map(token => token.text).join('');
    const two = tokens.slice(i, i + 2).map(token => token.text).join('');
    if (triphthongs.test(three) && tokens.slice(i, i + 3).every(token => token.vowel)) end += 2;
    else if (diphthongs.test(two) && tokens[i + 1]?.vowel) end++;
    nuclei.push({ start: i, end });
    i = end;
  }
  const cuts = [0];
  for (let i = 1; i < nuclei.length; i++) {
    const previous = nuclei[i - 1];
    const next = nuclei[i];
    const count = next.start - previous.end - 1;
    const cluster = tokens.slice(previous.end + 1, next.start).map(token => token.text).join('');
    let before = next.start;
    if (count === 1) before--;
    else if (count === 2) before -= onsets.test(cluster) ? 2 : 1;
    else if (count === 3) before -= threeSplit.test(cluster) ? 1 : 2;
    else if (count > 3) before -= onsets.test(tokens.slice(next.start - 2, next.start).map(token => token.text).join('')) ? 2 : 1;
    cuts.push(tokens[before].start);
  }
  cuts.push(word.length);
  return cuts.slice(0, -1).map((cut, index) => word.slice(cut, cuts[index + 1])).filter(Boolean);
}

function shapeFor(token) {
  if (/^[bmp]$/u.test(token.text)) return 'MBP';
  if (/^[fv]$/u.test(token.text)) return 'FV';
  if (/^[uw]$/u.test(token.text)) return 'U';
  if (/^[aăo]$/u.test(token.text)) return 'A';
  if (/^[eiyâî]$/u.test(token.text)) return 'EI';
  return 'LTD';
}

export function analyzeRomanianWord(original) {
  const word = normalize(original);
  const tokens = graphemes(word);
  const syllables = syllabify(word, tokens);
  const boundaries = [];
  let length = 0;
  for (const syllable of syllables) {
    length += syllable.length;
    boundaries.push(length);
  }
  const units = tokens.filter(token => !token.silent).map(token => ({
    grapheme: token.text, phone: token.phone, shape: shapeFor(token),
    syllable: Math.max(0, boundaries.findIndex(end => token.start < end)),
    weight: token.vowel ? 1.8 : /^[bmpfv]$/u.test(token.text) ? 1 : .75
  }));
  return { word: original, syllables, units };
}

export function makeRomanianCues(display, events, duration) {
  const words = [...display.matchAll(/\p{L}+/gu)].map(match => analyzeRomanianWord(match[0]));
  const spans = [];
  let active;
  let wordIndex = 0;
  for (const event of events) {
    const time = Math.min(duration, Math.max(0, event.audio_position / 1000));
    if (event.type === 'word') {
      if (active) active.end = active.silence ?? time;
      active = { ...words[wordIndex++], start: time, end: duration };
      spans.push(active);
    } else if (event.type === 'phoneme') {
      if (event.id && active) {
        active.first ??= time;
        active.silence = undefined;
      } else if (active) {
        active.silence ??= time;
      }
    } else if (event.type === 'end' && active) {
      active.end = active.silence ?? time;
      active = undefined;
    }
  }
  if (active?.silence !== undefined) active.end = active.silence;

  const cues = [];
  const rest = (start, end) => {
    if (end > start) cues.push({ start, end, shape: 'REST', phoneme: '', source: 'ro-regex' });
  };
  let cursor = 0;
  for (const span of spans) {
    const start = Math.max(cursor, span.first ?? span.start);
    const end = Math.max(start, span.end);
    rest(cursor, start);
    if (!span.units?.length || end === start) {
      rest(start, end);
      cursor = end;
      continue;
    }
    const weight = span.units.reduce((total, unit) => total + unit.weight, 0);
    let position = start;
    for (const [index, unit] of span.units.entries()) {
      const finish = index === span.units.length - 1 ? end : position + (end - start) * unit.weight / weight;
      cues.push({
        start: position, end: finish, shape: unit.shape, phoneme: unit.phone,
        word: span.word, syllable: span.syllables[unit.syllable], syllables: span.syllables.join('·'),
        grapheme: unit.grapheme, source: 'ro-regex'
      });
      position = finish;
    }
    cursor = end;
  }
  rest(cursor, duration);
  if (!cues.length && duration > 0) rest(0, duration);
  return cues;
}
