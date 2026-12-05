const small = ['zero', 'unu', 'doi', 'trei', 'patru', 'cinci', 'șase', 'șapte', 'opt', 'nouă', 'zece',
  'unsprezece', 'doisprezece', 'treisprezece', 'paisprezece', 'cincisprezece', 'șaisprezece',
  'șaptesprezece', 'optsprezece', 'nouăsprezece'];
const tens = ['', '', 'douăzeci', 'treizeci', 'patruzeci', 'cincizeci', 'șaizeci', 'șaptezeci', 'optzeci', 'nouăzeci'];
const months = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august',
  'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
const ordinal = {
  m: ['', 'întâi', 'al doilea', 'al treilea', 'al patrulea', 'al cincilea', 'al șaselea', 'al șaptelea',
    'al optulea', 'al nouălea', 'al zecelea'],
  f: ['', 'întâia', 'a doua', 'a treia', 'a patra', 'a cincea', 'a șasea', 'a șaptea', 'a opta', 'a noua', 'a zecea']
};

function usesDe(n) {
  return n >= 20 && (n % 100 === 0 || n % 100 >= 20);
}

function cardinal(n, gender = 'm', noun = false) {
  if (n < 0) return 'minus ' + cardinal(-n, gender, noun);
  if (n === 1) return gender === 'f' ? noun ? 'o' : 'una' : noun ? 'un' : 'unu';
  if (n === 2 && gender === 'f') return 'două';
  if (n === 12 && gender === 'f') return 'douăsprezece';
  if (n < 20) return small[n];
  if (n < 100) {
    const rest = n % 10;
    return tens[Math.floor(n / 10)] + (rest ? ' și ' + cardinal(rest, gender) : '');
  }
  const [size, singular, plural] = n >= 1_000_000 ? [1_000_000, 'un milion', 'milioane']
    : n >= 1000 ? [1000, 'o mie', 'mii'] : [100, 'o sută', 'sute'];
  const count = Math.floor(n / size);
  const rest = n % size;
  const prefix = count === 1 ? singular : cardinal(count, 'f') + (usesDe(count) ? ' de ' : ' ') + plural;
  return prefix + (rest ? ' ' + cardinal(rest, gender) : '');
}

const nouns = {
  fete: 'f', băieți: 'm', zile: 'f', ore: 'f', minute: 'f', secunde: 'f', săptămâni: 'f',
  luni: 'f', femei: 'f', bărbați: 'm', copii: 'm', copil: 'm', persoane: 'f', lei: 'm', pagini: 'f',
  fată: 'f', băiat: 'm', zi: 'f', oră: 'f', minut: 'm', secundă: 'f', săptămână: 'f', lună: 'f',
  femeie: 'f', bărbat: 'm', persoană: 'f', leu: 'm', pagină: 'f', ani: 'm', an: 'm',
  servere: 'f', server: 'm', documente: 'f', document: 'm', camere: 'f', cameră: 'f',
  switch: 'm', switchuri: 'f', copie: 'f', carte: 'f', cărți: 'f',
  exemplar: 'm', exemplare: 'f', cadru: 'm', mese: 'f', masă: 'f', bani: 'm', ban: 'm'
};
const units = {
  'lei/zi': ['leu pe zi', 'lei pe zi'], 'ron/zi': ['leu pe zi', 'lei pe zi'],
  leu: ['leu', 'lei'], lei: ['leu', 'lei'], ron: ['leu', 'lei'],
  eur: ['euro', 'euro'], '€': ['euro', 'euro'], usd: ['dolar american', 'dolari americani'],
  'km/h': ['kilometru pe oră', 'kilometri pe oră'], 'm/s': ['metru pe secundă', 'metri pe secundă'],
  kwh: ['kilowatt-oră', 'kilowați-oră'], kw: ['kilowatt', 'kilowați'], w: ['watt', 'wați'],
  km: ['kilometru', 'kilometri'], m: ['metru', 'metri'], cm: ['centimetru', 'centimetri'],
  mm: ['milimetru', 'milimetri'], kg: ['kilogram', 'kilograme'], g: ['gram', 'grame'],
  l: ['litru', 'litri'], ml: ['mililitru', 'mililitri'], '°c': ['grad Celsius', 'grade Celsius'],
  '%': ['la sută', 'la sută'], fps: ['cadru pe secundă', 'cadre pe secundă'],
  'cadre pe secundă': ['cadru pe secundă', 'cadre pe secundă'],
  'cadru pe secundă': ['cadru pe secundă', 'cadre pe secundă']
};

const positiveNumber = '(?:\\d{1,3}(?:[ .]\\d{3}){1,2}|\\d{1,9})(?:,\\d+)?';
const number = `-?${positiveNumber}`;
const left = '(?<![\\p{L}\\p{N}_/.,:+–—-])';
const right = '(?![\\p{L}\\p{N}_/]|[.,:]\\d|[-–—](?:\\d|lea\\b|a\\b))';
const space = '[ \\t]+';
const measurement = new RegExp(`${left}(${number})[ \\t]*(${Object.keys(units).join('|')})${right}`, 'giu');
const countedNoun = new RegExp(`${left}(${number})(?:${space}de)?${space}(\\p{L}+)`, 'giu');
const dash = '[ \\t]*[-–—][ \\t]*';
const ranges = new RegExp(`${left}(?:(între)${space})?(${number})${dash}(${positiveNumber})${right}(?:${space}(\\p{L}+))?`, 'giu');
const pairedRanges = new RegExp(`(?<!\\p{L})(între)${space}(${number})${dash}(${positiveNumber})${space}și${space}(${number})${dash}(${positiveNumber})${right}`, 'giu');
const bareNumber = new RegExp(`${left}(${number})${right}`, 'gu');

function numberWords(value, gender = 'm', noun = false) {
  const negative = value.startsWith('-') ? 'minus ' : '';
  const [integer, fraction] = value.replace(/^-/, '').replace(/[ .]/gu, '').split(',');
  const leadingZeros = integer.length > 1 && integer.startsWith('0');
  const whole = leadingZeros ? Array.from(integer, digit => small[Number(digit)]).join(' ')
    : cardinal(Number(integer), fraction ? 'm' : gender, !fraction && noun);
  if (!fraction) return negative + whole;
  const decimals = fraction.length <= 2 && !fraction.startsWith('0') ? cardinal(Number(fraction))
    : Array.from(fraction, digit => small[Number(digit)]).join(' ');
  return negative + whole + ' virgulă ' + decimals;
}

function withNoun(value, gender, phrase, percent = false) {
  const n = Math.abs(Number(value.replace(/[ .]/gu, '')));
  const join = !percent && usesDe(n) ? ' de ' : ' ';
  return numberWords(value, gender, !percent) + join + phrase;
}

function dateWords(original, day, month, year) {
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 ||
      date.getUTCDate() !== Number(day)) return original;
  const first = Number(day) === 1 ? 'întâi' : cardinal(Number(day));
  return `${first} ${months[Number(month) - 1]} ${cardinal(Number(year))}`;
}

function timeWords(original, hour, minute) {
  const h = Number(hour);
  const m = Number(minute);
  if (h > 23 || m > 59) return original;
  const hourWords = cardinal(h, h % 10 === 2 ? 'f' : 'm');
  if (!m) return hourWords;
  if (m === 15 || m === 30) return hourWords + (m === 15 ? ' și un sfert' : ' și jumătate');
  return hourWords + ' și ' + withNoun(minute.replace(/^0(?=\d)/, ''), 'm', m === 1 ? 'minut' : 'minute');
}

function ordinalWords(n, gender) {
  if (ordinal[gender][n]) return ordinal[gender][n];
  if (n >= 11 && n < 20) {
    const value = cardinal(n, gender);
    return gender === 'f' ? `a ${value}a` : `al ${value}lea`;
  }
  if (n >= 20 && n < 100) {
    const decade = tens[Math.floor(n / 10)];
    const rest = n % 10;
    if (!rest) return gender === 'f' ? `a ${decade.slice(0, -1)}ea` : `al ${decade}lea`;
    const ending = rest === 1 ? gender === 'f' ? 'una' : 'unulea' : ordinal[gender][rest].split(' ')[1];
    return `${gender === 'f' ? 'a' : 'al'} ${decade} și ${ending}`;
  }
  return '';
}

export function expandRomanianNumbers(text) {
  return text
    .replace(/(?<![\d./-])(\d{1,2})([./])(\d{1,2})\2(\d{4})(?![\d./-])/gu,
      (raw, day, _sep, month, year) => dateWords(raw, day, month, year))
    .replace(/(?<![\d./-])(\d{4})-(\d{2})-(\d{2})(?![\d./-])/gu,
      (raw, year, month, day) => dateWords(raw, day, month, year))
    .replace(/(?<![\d:])(\d{1,2}):(\d{2})(?![\d:])/gu, timeWords)
    .replace(/\b(al|a) ([1-9]\d?)-(lea|a)\b/giu, (raw, prefix, value, ending) => {
      if ((prefix.toLowerCase() === 'al') !== (ending.toLowerCase() === 'lea')) return raw;
      const spoken = ordinalWords(Number(value), ending.toLowerCase() === 'a' ? 'f' : 'm');
      return spoken && /^\p{Lu}/u.test(prefix) ? spoken[0].toUpperCase() + spoken.slice(1) : spoken || raw;
    })
    .replace(/(?<!\p{L})(locul|etajul|ediția) (\d{1,2})(?![\p{L}\d]|[.,/-]\d)/giu,
      (raw, word, value) => {
        const spoken = ordinalWords(Number(value), word.toLowerCase() === 'ediția' ? 'f' : 'm');
        return spoken ? `${word} ${spoken}` : raw;
      })
    .replace(pairedRanges, (_raw, between, low1, high1, low2, high2) => {
      const start = /^\p{Lu}/u.test(between) ? 'De la' : 'de la';
      return `${start} ${numberWords(low1)} la ${numberWords(high1)} și de la ${numberWords(low2)} la ${numberWords(high2)}`;
    })
    .replace(ranges, (raw, between, low, high, following) => {
      const descriptor = following?.toLowerCase();
      const gender = Object.hasOwn(nouns, descriptor) ? nouns[descriptor] : 'm';
      const unit = Object.hasOwn(units, descriptor) ? units[descriptor][1] : undefined;
      const to = unit ? withNoun(high, 'm', unit) : Object.hasOwn(nouns, descriptor)
        ? withNoun(high, gender, following) : numberWords(high);
      const tail = following && !unit && !Object.hasOwn(nouns, descriptor) ? ' ' + following : '';
      return between ? `${between} ${numberWords(low, gender)} și ${to}${tail}`
        : `${numberWords(low, gender)} până la ${to}${tail}`;
    })
    .replace(measurement, (_raw, value, symbol) => {
      const unit = units[symbol.toLowerCase()];
      return withNoun(value, 'm', unit[Math.abs(Number(value)) === 1 ? 0 : 1], symbol === '%');
    })
    .replace(countedNoun, (raw, value, noun, offset, source) => {
      const key = noun.toLowerCase();
      if (!Object.hasOwn(nouns, key)) return raw;
      const gender = key === 'copii' && copiesContext(source.slice(offset + raw.length)) ? 'f' : nouns[key];
      return withNoun(value, gender, noun);
    })
    .replace(bareNumber, (_raw, value) => numberWords(value));
}

export function copiesContext(after) {
  return /^\s+(?:ale|legalizate|conforme|xerox|de pe)(?!\p{L})/iu.test(after);
}
