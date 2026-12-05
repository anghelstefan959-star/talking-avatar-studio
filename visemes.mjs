import { makeRomanianCues } from './romanian-visemes.mjs';

const ipaRules = [
  ['MBP', /^[bmp]/u],
  ['FV', /^[fv]/u],
  ['U', /^[uwʊ]/u],
  ['A', /^[aɑɒɔoʌəɐ]/u],
  ['EI', /^[eɛæiɪɨɜɚɝj]/u],
  ['LTD', /^[ldtnszɹrθðʃʒɫɲçkɡghŋx]/u]
];

function classify(phone) {
  const clean = phone.replace(/[ˈˌːˑ͜͡]/gu, '');
  if (!clean || /^[_\s]/u.test(clean)) return 'REST';
  return ipaRules.find(([, rule]) => rule.test(clean))?.[0] ?? 'LTD';
}

export function makeCues(text, language, events, duration, display = text) {
  if (language === 'ro') return makeRomanianCues(display, events, duration);
  const points = [{ start: 0, phoneme: '', shape: 'REST' }];
  for (const event of events) {
    if (event.type !== 'phoneme') continue;

    const phoneme = typeof event.id === 'string' ? event.id : '';
    const start = Math.max(points.at(-1).start, event.audio_position / 1000);
    if (start >= duration) continue;
    let shape = classify(phoneme);
    const point = { start, phoneme, shape };
    if (start === points.at(-1).start) points[points.length - 1] = point;
    else points.push(point);
  }
  return points.map((point, index) => ({ ...point, end: points[index + 1]?.start ?? duration }));
}
