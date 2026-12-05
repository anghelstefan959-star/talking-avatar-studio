import { endsWithTitleOrNumberPrefix } from './pronunciation.js';
import { romanianSegmentationText } from './romanian-speech.js';

const sentences = {
  ro: new Intl.Segmenter('ro', { granularity: 'sentence' }),
  en: new Intl.Segmenter('en', { granularity: 'sentence' })
};
const sentenceEnd = /[.!?…]["”’»)\]]*$/u;
const clauseEnd = /[,;:]["”’»)\]]*$/u;

// Read complete text as one passage when possible. For a live stream, release
// a complete sentence as soon as the next token confirms its boundary.
export function splitFragment(text, language, final) {
  const limit = final ? 420 : 240;
  if (final && text.length <= limit) return text.length;

  const scan = language === 'ro' ? romanianSegmentationText(text) : text;
  let boundary = 0;
  for (const { index, segment } of sentences[language].segment(scan)) {
    const phrase = segment.trimEnd();
    const end = index + phrase.length;
    if (end > limit) break;
    if (!sentenceEnd.test(phrase) || end === text.length) continue;
    if (endsWithTitleOrNumberPrefix(text.slice(index, end), text.slice(end), language)) continue;
    if (!final) return end;
    boundary = end;
  }
  if (boundary || scan.length <= limit) return boundary;

  const window = scan.slice(0, limit + 1);
  const clause = [...window.matchAll(/[,;:](?=\s)/gu)].at(-1);
  if (clause && clause.index >= limit / 2) return clause.index + 1;
  const space = window.search(/\s\S*$/u);
  if (space > 0) return space;
  // A long token can exceed the limit. Keep surrogate pairs together.
  return /[\uD800-\uDBFF]/u.test(text[limit - 1]) ? limit - 1 : limit;
}

export function pauseAfter(fragment) {
  if (sentenceEnd.test(fragment)) return .085;
  if (clauseEnd.test(fragment)) return .045;
  return 0;
}

