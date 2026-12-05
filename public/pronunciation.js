import { expandRomanianNumbers } from './romanian-numbers.js';
import { applyRomanianStress, normalizeRomanianSpelling, paceRomanian, stripSpeechArtifacts } from './romanian-speech.js';

const terms = {
  ro: {
    '3d': 'trei de',
    api: 'a pe i',
    cd: 'ce de',
    dns: 'de en es',
    fps: 'cadre pe secundă',
    glb: 'ghe le be',
    gltf: 'ghe le te fe',
    llm: 'le le me',
    http: 'haș te te pe',
    https: 'haș te te pe es',
    ip: 'i pe',
    nasa: 'Nasa',
    nato: 'Nato',
    ok: 'în regulă',
    ollama: 'Olama',
    pvc: 'pe ve ce',
    ram: 'ram',
    sql: 'es chiu el',
    'three.js': 'trii gei es',
    tweety: { display: 'Tuiti', phonemes: "tw'iti" },
    tv: 'te ve',
    unesco: 'Unesco',
    usb: 'u es be',
    webgl: 'ueb ghe le'
  },
  en: {
    '3d': 'three dee',
    api: { display: 'A P I', phonemes: ",eIp,i:'aI" },
    fps: 'frames per second',
    glb: 'G L B',
    gltf: 'G L T F',
    llm: 'L L M',
    ollama: 'Oh llama',
    'three.js': 'three jay ess',
    webgl: 'web G L'
  }
};

const abbreviations = {
  ro: { dr: 'doctor', prof: 'profesor', dl: 'domnul', 'd-l': 'domnul', dna: 'doamna', 'd-na': 'doamna',
    nr: 'numărul', str: 'strada', et: 'etajul', ex: 'de exemplu', etc: 'et cetera', cf: 'conform', cca: 'circa' },
  en: { dr: 'doctor', prof: 'professor', mr: 'mister', mrs: 'missus', ms: 'miz', no: 'number' }
};

const numericAbbreviations = new Set(['nr', 'no', 'et', 'cca']);
const abbreviationTail = /(?<![\p{L}\p{N}_./@])([a-z]+(?:-[a-z]+)?)\.$/iu;
function abbreviationBeforeNextWord(key, following) {
  if (key === 'ex' || key === 'cf') return /^\s+\S/u.test(following);
  if (key === 'etc') return /^\s+\p{Ll}/u.test(following) || /^\s*[,;:]/u.test(following);
  if (key === 'str') return /^\s+[\p{Lu}\d]/u.test(following);
  return numericAbbreviations.has(key) ? /^\s+\d/u.test(following) : /^\s+\p{Lu}/u.test(following);
}

export function endsWithTitleOrNumberPrefix(before, after, language) {
  const ending = before.match(abbreviationTail)?.[1].toLowerCase();
  return Object.hasOwn(abbreviations[language], ending) && (!after.trim() || abbreviationBeforeNextWord(ending, after));
}

const termPattern = Object.keys({ ...terms.ro, ...terms.en })
  .sort((a, b) => b.length - a.length).map(term => term.replace(/\./gu, '\\.')).join('|');
const techTerms = new RegExp(`(?<![\\p{L}\\p{N}_./@])(?:${termPattern})(?![\\p{L}\\p{N}_]|[./@][\\p{L}\\p{N}_])`, 'giu');
const abbreviationToken = /(?<![\p{L}\p{N}_./@])(?:([a-z]+(?:-[a-z]+)?)\.|(d-l|d-na)(?!\p{L}))/giu;
const piperPhonemes = {
  "k'opiI": 'kˈopiɪ', "kop'iI": 'kopˈiɪ',
  "v'esel@": 'vˈeselə', "ves'el@": 'vesˈelə',
  "'atSele": 'ˈatʃele', "atS'ele": 'atʃˈele',
  "fi'ints@": 'fiˈintsə', "tw'iti": 'twˈiti'
};

export function preparePronunciation(text, language) {
  const source = language === 'ro' ? stripSpeechArtifacts(text) : text;
  const clean = source.normalize('NFC')
    .replace(/[\u00a0\u202f]/gu, ' ')
    .replace(/[<>&]|\[\[|\]\]/gu, ' ');
  const orthography = language === 'ro' ? normalizeRomanianSpelling(clean) : clean;
  const expanded = orthography.replace(abbreviationToken, (token, dotted, title, offset, original) => {
    const key = (dotted ?? title).toLowerCase();
    const expansion = abbreviations[language][key];
    const inPhrase = abbreviationBeforeNextWord(key, original.slice(offset + token.length));
    if (!Object.hasOwn(abbreviations[language], key) || (!inPhrase && key !== 'etc')) return token;
    const spoken = /^\p{Lu}/u.test(token) ? expansion[0].toUpperCase() + expansion.slice(1) : expansion;
    return !inPhrase ? spoken + '.' : spoken;
  });

  const domain = expanded.replace(techTerms, token => {
    const entry = terms[language][token.toLowerCase()];
    return typeof entry === 'string' ? entry : token;
  });
  const paced = language === 'ro' ? paceRomanian(expandRomanianNumbers(domain)) : domain;
  const inputTerms = paced.replace(techTerms, token => {
    const entry = terms[language][token.toLowerCase()];
    return entry?.phonemes ? `[[${entry.phonemes}]]` : token;
  });
  const spoken = paced.replace(techTerms, token => terms[language][token.toLowerCase()]?.display ?? token);
  if (language !== 'ro') return { input: inputTerms, display: spoken };
  const input = applyRomanianStress(inputTerms, true);
  const piperInput = input.replace(/\[\[([^\]]+)\]\]/gu, (block, phonemes) =>
    Object.hasOwn(piperPhonemes, phonemes) ? `[[${piperPhonemes[phonemes]}]] ` : block);
  return { input, display: applyRomanianStress(spoken), piperInput };
}
