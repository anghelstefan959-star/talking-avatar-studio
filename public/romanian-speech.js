import { copiesContext } from './romanian-numbers.js';

const url = /\b(?:https?:\/\/|www\.)[^\s<>()\[\]{}]+/giu;
const technicalToken = /(?<![\p{L}\p{N}_])(?:[\p{L}\p{N}.+_%'-]+@[\p{L}\p{N}.-]+\.[a-z]{2,}|(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?|[a-z]:\\(?:[^\s\\<>"|]+\\)*[^\s<>"|]+|(?:\.{1,2}\/|\/(?!\/))(?:[\p{L}\p{N}_.-]+\/)*[\p{L}\p{N}_.-]+|[\p{L}][\p{L}\p{N}]*_[\p{L}\p{N}_]+)(?![\p{L}\p{N}_])/giu;
const completeFence = /^[ \t]*```[^\n]*\n[\s\S]*?^[ \t]*```[ \t]*(?:\r?\n|$)/gmu;
const openFence = /^[ \t]*```/mu;
const trailingPunctuation = /[,.!?;:]+$/u;

export function stripSpeechCode(text, final) {
  const stripped = text.replace(completeFence, '\n');
  const opening = stripped.search(openFence);
  return final && opening >= 0 ? stripped.slice(0, opening) : stripped;
}

export function romanianSegmentationText(text) {
  const opening = text.search(openFence);
  const visible = opening < 0 ? text : text.slice(0, opening);
  const maskToken = token => {
    const tail = token.match(trailingPunctuation)?.[0] ?? '';
    return 'x'.repeat(token.length - tail.length) + tail;
  };
  return visible.replace(url, maskToken).replace(technicalToken, maskToken);
}

export function stripSpeechArtifacts(text) {
  function keepPunctuation(token, label) {
    const trailing = token.match(trailingPunctuation)?.[0] ?? '';
    return label + trailing;
  }
  return stripSpeechCode(text, true)
    .replace(/^\s*\|?[ \t]*:?-{2,}:?[ \t]*(?:\|[ \t]*:?-{2,}:?[ \t]*)+\|?\s*$/gmu, '')
    .replace(/!?\[([^\]\n]+)\]\((?:https?:\/\/|www\.)[^\s)]+\)/giu, '$1')
    .replace(/<\/?[a-z][^>\n]*>/giu, '')
    .replace(url, token => keepPunctuation(token, 'adresa site-ului'))
    .replace(technicalToken, (token, offset, original) => {
      const before = original.slice(0, offset);
      const label = token.includes('@') ? 'adresa de e-mail'
        : /^\d+\./u.test(token) ? 'adresa IP' : /[\\/]/u.test(token) ? 'calea fișierului' : 'identificatorul';
      const [article, ...rest] = label.split(' ');
      const repeated = rest.length && before.trimEnd().toLowerCase().endsWith(' ' + article);
      return keepPunctuation(token, repeated ? rest.join(' ') : label);
    })
    .replace(/^[ \t]*(?:#{1,6}[ \t]+|>[ \t]*|[-*+•][ \t]+|\d+\.[ \t]+)/gmu, '')
    .replace(/\p{Regional_Indicator}|\p{Extended_Pictographic}|[\uFE0F\u200D]/gu, '')
    .replace(/#\d+|\bv\d+(?:\.\d+)+\b/giu, 'identificatorul')
    .replace(/[*_#`~]/gu, '')
    .replace(/[ \t]*\|[ \t]*/gu, ', ')
    .replace(/^[ \t]*,[ \t]*|[ \t]*,[ \t]*$/gmu, '');
}

const diacritics = { Ş: 'Ș', ş: 'ș', Ţ: 'Ț', ţ: 'ț' };
const common = {
  stiinta: 'știința', stiintific: 'științific',
  pronuntie: 'pronunție', pronuntia: 'pronunția', masuratori: 'măsurători', romania: 'România'
};
const preserveInitial = (source, replacement) =>
  /^\p{Lu}/u.test(source) ? replacement[0].toUpperCase() + replacement.slice(1) : replacement;

export function normalizeRomanianSpelling(text) {
  return text.replace(/[ŞşŢţ]/gu, char => diacritics[char])
    .replace(/(?<!\p{L})(?:[Ss]i|[ȘșSs]tiinta|[Ss]tiintific|[Pp]ronuntie|[Pp]ronuntia|[Mm]asuratori|Romania)(?!\p{L})/gu,
      word => preserveInitial(word, word.toLowerCase() === 'si' ? 'și' : common[word.toLowerCase().replace(/^ș/u, 's')]))
    .replace(/(?<!\p{L})[Ii]ntre(?=\s+(?:\d|(?:cele|cei|aceste|acești)(?!\p{L})))/gu, word => preserveInitial(word, 'între'))
    .replace(/(?<!\p{L})[Pp]ana(?=\s+(?:la|când|cand|atunci)(?!\p{L}))/gu, word => preserveInitial(word, 'până'))
    .replace(/(?<!\p{L})[Ss]a(?=\s+(?:intre|fie|facă|spună|aibă)(?!\p{L}))/gu, word => preserveInitial(word, 'să'))
    .replace(/(?<!\p{L})[Ii]n(?=\s+(?:acest|această|acel|acea|românia|proiectul|timpul|jurul|limba)(?!\p{L}))/giu,
      word => preserveInitial(word, 'în'))
    .replace(/(?<!\p{L})(limba\s+)romana(?!\p{L})/giu, '$1română');
}

const stressed = {
  'cópii': "k'opiI", 'copíi': "kop'iI", 'véselă': "v'esel@", 'vesélă': "ves'el@",
  'ácele': "'atSele", 'acéle': "atS'ele", 'fiínță': "fi'ints@"
};
const ambiguous = /(?<!\p{L})(?:copii|cópii|copíi|veselă|véselă|vesélă|acele|ácele|acéle|ființă|fiínță)(?!\p{L})/giu;

export function applyRomanianStress(text, phonetic = false) {
  return text.replace(ambiguous, (token, offset, source) => {
    const word = token.toLowerCase();
    const before = source.slice(0, offset);
    const after = source.slice(offset + token.length);
    let accent = word;
    if (word === 'copii') {
      if (copiesContext(after) || /\bdouă\s*$/iu.test(before)) accent = 'cópii';
      else if (/^\s+(?:se joacă|mici|veseli|curioși)(?!\p{L})/iu.test(after) || /\bdoi\s*$/iu.test(before)) accent = 'copíi';
    } else if (word === 'veselă') {
      if (/^\s+de porțelan(?!\p{L})/iu.test(after) || /(?<!\p{L})(?:spală|spal|spăl|strânge)\s*$/iu.test(before)) accent = 'vesélă';
      else if (/(?<!\p{L})(?:este|e|pare|foarte)\s*$/iu.test(before)) accent = 'véselă';
    } else if (word === 'acele') {
      if (/^\s+de cusut(?!\p{L})/iu.test(after)) accent = 'ácele';
      else if (/^\s+(?:fete|cărți|lucruri|pagini)(?!\p{L})/iu.test(after)) accent = 'acéle';
    } else if (word === 'ființă') {
      accent = 'fiínță';
    }
    if (!Object.hasOwn(stressed, accent)) return token;
    return phonetic ? `[[${stressed[accent]}]]` : preserveInitial(token, accent);
  });
}

const sentences = new Intl.Segmenter('ro', { granularity: 'sentence' });

export function paceRomanian(text) {
  const normalized = text.replace(/\.{2,}|…+/gu, '.')
    .replace(/([!?])[.!?]+/gu, '$1')
    .replace(/\s*[—–]\s*/gu, ', ')
    .replace(/([.!?]),(?=\s)/gu, '$1')
    .replace(/\s+([,.;!?])/gu, '$1')
    .replace(/(?:,\s*){2,}/gu, ', ')
    .replace(/\s+/gu, ' ').trim();
  return Array.from(sentences.segment(normalized), ({ segment }) => {
    const matches = [...segment.matchAll(/\p{L}+/gu)];
    let clauseStart = 0;
    let result = '';
    let last = 0;
    if (matches.length <= 22) return segment;
    for (const [index, match] of matches.entries()) {
      if (matches.length - index >= 6 && index - clauseStart >= 12 &&
          /^(?:iar|dar|însă|deoarece|întrucât)$/iu.test(match[0])) {
        const clause = segment.slice(last, match.index).trimEnd();
        result += /[,;:]$/u.test(clause) ? clause + ' ' : clause + ', ';
        last = match.index;
        clauseStart = index;
      }
    }
    return result + segment.slice(last);
  }).join('');
}
