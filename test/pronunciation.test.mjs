import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';
import { preparePronunciation } from '../public/pronunciation.js';
import { stripSpeechCode } from '../public/romanian-speech.js';
import { splitFragment } from '../public/speech-text.js';

const prepare = text => preparePronunciation(text, 'ro');

test('Romanian cardinal agreement, currencies and measurement units', () => {
  assert.equal(prepare('Sunt 2 fete și 1 băiat. Am 2 servere si 1 switch, cost 12,5 lei/zi, nr. 4.').display,
    'Sunt două fete și un băiat. Am două servere și un switch, cost doisprezece virgulă cinci lei pe zi, numărul patru.');
  assert.equal(prepare('Consumul a fost 12,5 kWh la 130 km/h, costând 150 lei.').display,
    'Consumul a fost doisprezece virgulă cinci kilowați-oră la o sută treizeci de kilometri pe oră, costând o sută cincizeci de lei.');
  assert.equal(prepare('1 EUR, 2 RON, 21 de zile, 1.200 lei și -5°C.').display,
    'un euro, doi lei, douăzeci și una de zile, o mie două sute de lei și minus cinci grade Celsius.');
});

test('ordinals, validated dates, time expressions and ranges', () => {
  assert.equal(prepare('Locul 1, et. 2, ediția a 3-a, al 22-lea elev.').display,
    'Locul întâi, etajul al doilea, ediția a treia, al douăzeci și doilea elev.');
  assert.equal(prepare('20.11.2026, ora 10:15, 2-4 zile.').display,
    'douăzeci noiembrie două mii douăzeci și șase, ora zece și un sfert, două până la patru zile.');
  assert.equal(prepare('Revizia este intre 10-12 si 14-16; 31.02.2026 și 25:99.').display,
    'Revizia este de la zece la doisprezece și de la paisprezece la șaisprezece; 31.02.2026 și 25:99.');
});

test('diacritics and contextual disambiguation', () => {
  assert.equal(prepare('Ştiinţă, Ţară, limba romana. Sa intre acolo. Pana scriitorului.').display,
    'Știință, Țară, limba română. Să intre acolo. Pana scriitorului.');
  const text = 'Copii se joacă. Am 2 copii ale actelor. Ea este veselă. Spal veselă. O ființă.';
  assert.equal(prepare(text).display,
    'Copíi se joacă. Am două cópii ale actelor. Ea este véselă. Spal vesélă. O fiínță.');
  assert.equal(prepare('Am văzut copii.').input, 'Am văzut copii.');
  assert.equal(preparePronunciation('Dr. Adams uses an API.', 'en').display, 'Doctor Adams uses an A P I.');
});

test('structural tokens and punctuation stay out of speech', () => {
  assert.equal(prepare('Vezi [https://host.local:8080/api](https://host.local:8080/api) (OK).').display,
    'Vezi adresa site-ului (în regulă).');
  assert.equal(prepare('Scrie la a@example.com. Verifică 192.168.1.25. DNS, NASA, USB... 😎').display,
    'Scrie la adresa de e-mail. Verifică adresa i pe. de en es, Nasa, u es be.');
  const source = 'Verificăm.\n```js\nconst value = 25;\nconsole.log(value);\n```\nContinuăm?!';
  assert.equal(prepare(source).display, 'Verificăm. Continuăm?');
  assert.equal(splitFragment('Ex. ', 'ro', false), 0);
  assert.equal(splitFragment('Dr. Popescu vine. Mai stăm.', 'ro', false), 'Dr. Popescu vine.'.length);
  const partial = 'Verificăm.\n```js\n' + 'console.log(value); '.repeat(40);
  assert.equal(splitFragment(partial, 'ro', false), 'Verificăm.'.length);
  assert.equal(stripSpeechCode(partial, true).trim(), 'Verificăm.');
});

test('long phrases get a pause at a recognized conjunction', () => {
  const text = 'Echipa verifică fiecare cadru pe ecran și urmărește mișcarea avatarului în timpul înregistrării iar colegii calculează apoi timpul de redare și notează valorile în raport.';
  assert.match(prepare(text).display, /înregistrării, iar colegii/u);
  assert.equal(prepare('Ascult iar colegii notează rezultatul.').display, 'Ascult iar colegii notează rezultatul.');
});

test('local audio produces the prescribed IPA and matching cue duration', async () => {
  const worker = new Worker(new URL('../speech-worker.mjs', import.meta.url));
  try {
    worker.postMessage({
      id: 1, language: 'ro', voice: 'masculine', speed: 1,
      text: 'Copii se joacă. Cópii ale actelor. Ea este veselă. Spal veselă. O ființă.'
    });
    const [{ speech, error }] = await once(worker, 'message');
    assert.ifError(error);
    const phones = speech.audioPhonemes.filter(cue => cue.phoneme).map(cue => cue.phoneme).join(' ');
    assert.match(phones, /k o p ˈiɪ.*k ˈo p iɪ/u);
    assert.match(phones, /v ˈe s e l ə.*v e s ˈe l ə/u);
    assert.match(phones, /f i ˈi n ts ə/u);
    assert.equal(speech.cues.at(-1).end, speech.duration);
    assert.equal((Buffer.from(speech.audio, 'base64').length - 44) / 44100, speech.duration);
  } finally {
    await worker.terminate();
  }
});
