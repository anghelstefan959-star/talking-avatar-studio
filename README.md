# Talking Avatar 3D

Prototip web local pentru grafică pe calculator. Avatarul rostește text introdus direct sau răspunsuri generate de Ollama, în română și engleză. Avatarul este un bust umanoid stilizat inspirat de Michael Jackson, cu fedora și păr ondulat.

## Pornire

În Windows, deschide `Porneste-avatar.cmd` și lasă fereastra deschisă cât folosești aplicația. Fișierul folosește Node.js din `.runtime` dacă este disponibil.

Pentru pornire manuală, ai nevoie de Node.js 22 sau mai recent. Dacă directorul `node_modules` lipsește, instalează dependențele cu `npm install`.

```powershell
node server.mjs
```

Deschide [Talking Avatar Studio](http://127.0.0.1:4173). În **Text direct**, poți testa imediat o propoziție exemplu. În **Chat Ollama**, alege limba și un model din lista afișată. Apasă indicatorul de conectare pentru a reîncărca lista după pornirea Ollama.

Meniul **Viteza vocii** aplică ritmul ales la următoarea redare, în ambele moduri. Timpii fonemelor sunt generați la aceeași viteză cu audio.

### Piper Mihai pentru română

În meniul **Motor vocal**, alege **Piper · Mihai** pentru vocea neuronală masculină românească sau **eSpeak** pentru comparație. Piper este selectat implicit când instalarea locală este disponibilă și limba este română. Pentru engleză, aplicația folosește eSpeak.

Piper rulează într-un proces Python local, iar modelul rămâne în memorie între fragmentele unei rostiri și între cererile Ollama. Prima redare include încărcarea modelului. Generarea folosește modelul `ro_RO-mihai-medium`, în format ONNX, cu audio mono la 22 050 Hz.

La mutarea proiectului pe alt calculator, instalează Python 3.12 sau mai recent, apoi rulează din PowerShell, în directorul proiectului:

```powershell
.\Instaleaza-Piper.ps1
.\Porneste-avatar.cmd
```

Instalatorul creează un mediu Python separat în `.runtime/piper-env`, instalează versiunea Piper din `requirements-piper.txt` și descarcă modelul în `.runtime/voices`. Sunt verificate sumele SHA-256 ale modelului și configurației. Informațiile și licența modelului se află în `.runtime/voices/MIHAI_MODEL_CARD.txt`.

Piper furnizează duratele fonemelor pentru audio generat. Aplicația le folosește pentru fonemul IPA din inspector și pentru ferestrele de cuvânt ale mapării vizuale românești. Duratele grafemelor din interiorul cuvântului rămân ponderate prin regulile proiectului. Normalizarea numerelor și abrevierilor se aplică ambelor motoare. Accentele explicite sunt convertite în IPA pentru intrarea Piper.

Pentru a regenera comparația celor trei fraze cu ambele motoare:

```powershell
.\.runtime\node.exe scripts/compare-tts.mjs
```

Cele șase fișiere WAV și textele folosite sunt salvate în `.runtime/comparatie-tts`. Comparația include vorbire conversațională, numere și omografe. [Piper și vocile disponibile](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/VOICES.md) · [Alinierea fonemelor](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/ALIGNMENTS.md)

Previzualizarea 3D necesită un browser cu WebGL 2. Pentru modul **Chat Ollama**, pornește aplicația Ollama și folosește un model descărcat local.

Serverul ascultă implicit pe `127.0.0.1:4173` și interoghează Ollama la `http://127.0.0.1:11434`. Poți schimba portul și adresa Ollama prin variabilele de mediu `PORT` și `OLLAMA_URL`. Modul Text direct folosește numai sinteza locală.

## Pipeline

```mermaid
flowchart LR
    Text[Text direct] --> Frag[Segmentare pentru rostire]
    Ollama[Ollama local] -->|Text NDJSON| Frag
    Frag --> Pron[Normalizare și dicționar de rostire]
    Pron --> Speech[Sinteză locală Piper sau eSpeak]
    Speech -->|Audio WAV| Audio[Web Audio]
    Speech -->|Foneme IPA temporizate| Viseme[Mapare la viseme]
    Audio -->|Ceasul redării| Sampling[Eșantionare pe cadru]
    Viseme --> Sampling
    Sampling -->|Ponderi morph targets| Renderer[Avatar GLB în Three.js]
```

1. **Text.** Serverul citește răspunsul NDJSON de la `/api/chat` și retransmite fragmentele de text. Browserul le afișează pe măsură ce sosesc și pregătește grupuri rostibile la punctuație sau la limite de cuvinte.
2. **Vorbire.** Piper Mihai generează voce românească într-un proces Python persistent. Un worker Node.js rulează eSpeak NG prin WebAssembly pentru engleză și pentru comparația vocilor românești. Ambele variante produc WAV și foneme IPA temporizate. Pentru română, modulul `romanian-visemes.mjs` aplică reguli RegEx pentru grafeme, nuclee vocalice și grupuri consonantice, apoi produce viseme din unitățile silabelor. Folosește reperele de cuvânt și pauzele din sinteza eSpeak pentru temporizare. În interiorul cuvântului, duratele grafemelor sunt ponderate, deci sincronizarea acestor unități este aproximativă. Pentru engleză, maparea folosește direct fonemele IPA și timpii lor din eSpeak NG.
3. **Animație.** Web Audio programează fragmentele în ordine. Three.js eșantionează cronologia visemelor din același ceas audio și interpolează ponderile deformărilor. Interfața afișează visema activă, fonemul IPA la trecerea cursorului peste etichetă și cronologia fragmentului curent.

| Visemă | Exemple | Morph targets |
| --- | --- | --- |
| A / O | /a/, /ɔ/, /ə/ | `jawOpen` + `mouthFunnel` |
| E / I | /e/, /i/, /æ/ | `mouthSmile` + `jawOpen` |
| M / B / P | /m/, /b/, /p/ | `mouthClose` |
| F / V | /f/, /v/ | `mouthShrugLower` |
| U / W | /u/, /ʊ/, /w/ | `mouthPucker` |
| L / T / D | /l/, /t/, /d/, /n/, /s/ | `jawOpen` + `mouthStretch` |

## Pronunție

În **Text direct**, butonul **Încarcă un exemplu** aduce o frază cu abrevieri și termeni de grafică, în limba selectată. După redare, **Transcriere** păstrează textul original, iar **Text pregătit pentru rostire** afișează forma folosită ca reper pentru sinteză. Inspectorul afișează fonemele IPA generate de motor.

| Text | Rostire folosită în proiect |
| --- | --- |
| `Dr. Popescu` | Doctor Popescu |
| `2 fete și 1 băiat` | două fete și un băiat |
| `locul 1, et. 2, ediția a 3-a` | locul întâi, etajul al doilea, ediția a treia |
| `12,5 kWh la 130 km/h` | doisprezece virgulă cinci kilowați-oră la o sută treizeci de kilometri pe oră |
| `20.11.2026, ora 10:15` | douăzeci noiembrie două mii douăzeci și șase, ora zece și un sfert |
| `2-4 zile` | două până la patru zile |
| `copii mici / copii ale actelor` | copíi mici / cópii ale actelor |
| `API` în română | a pe i |
| `GLB` în română | ghe le be |
| `Tweety` în română | /ˈtwiti/ |
| `Three.js` în engleză | three jay ess |

Pentru română, normalizarea îndepărtează marcajele Markdown, blocurile de cod și emojiurile, înlocuiește adresele și căile tehnice cu descrieri scurte, corectează diacriticele în formele recunoscute și dezvoltă abrevierile și numeralele. Acordul numeralelor folosește un dicționar de substantive și unități frecvente. Pauzele se păstrează la granițele frazelor, iar în frazele lungi se poate adăuga o pauză la o conjuncție potrivită. În streaming, abrevierile precum `Dr.` rămân lângă numele care urmează.

Vocea locală aplică accente explicite pentru omografele din lexicon în contexte recunoscute. De exemplu, eSpeak primește secvențe fonetice diferite pentru **copíi mici** și **cópii ale actelor**, iar în **fiínță** pronunță cele două vocale în hiat. Pentru cuvintele ambigue rămase, motorul interpretează contextul. [DOOM³ despre accent și hiat](https://doom.lingv.ro/studiu_introductiv/reguli_scriere_pronuntare)

Regulile se află în `public/pronunciation.js`, `public/romanian-numbers.js` și `public/romanian-speech.js`. Rulează `npm test` sau `.\.runtime\node.exe --test` cu executabilul portabil pentru a verifica exemplele și fonemele efectiv generate.

### Maparea românească pe silabe

Modulul `romanian-visemes.mjs` recunoaște grupurile cu `ch` și `gh`, consoanele palatale `ce/ci/ge/gi`, literele auxiliare din `ceapă`, `ciorbă` sau `ghiozdan` și finala nesilabică din `pomi`. Aplică reguli V-CV, VC-CV și grupurile cu lichide, apoi un lexicon de excepții pentru hiat și succesiuni de vocale. Exemplele verificate includ `flu-tu-re`, `ca-blu`, `punc-te`, `fi-in-ță`, `ie-pu-re` și `pâi-ne`.

Fiecare grafem sonor are o visemă determinată explicit. Pe durata redării în română, inspectorul arată silabisirea cuvântului, silaba activă și grafemul vizual. Fonemul IPA din inspector provine separat din cronologia audio. Vocalele primesc o durată relativă mai mare decât consoanele, în fereastra temporală a fiecărui cuvânt.

Regulile și lexiconul acoperă cazurile demonstrate, cu aproximări pentru împrumuturi și succesiuni de vocale care depind de sens sau accent. O acoperire lexicală completă ar necesita un dicționar mai amplu. [DOOM³ despre grafeme și pronunțare](https://doom.lingv.ro/studiu_introductiv/reguli_scriere_pronuntare) · [Grupuri consonantice și despărțire](https://doom.lingv.ro/studiu_introductiv/despartire_capat_rand)

## Demonstrație la predare

1. Deschide **Inspector de viseme**. Alege **M / B / P**, **A / O** și **U / W** pe rând. Rotește modelul pentru a vedea deformarea din profil. Pentru **A / O**, inspectorul arată `jawOpen` la 0,94 și `mouthFunnel` la 0,69.
2. Revino la **Automată**. În **Text direct**, redă exemplul de mai jos. Apasă **Pauză** pe durata unui sunet și arată fonemul IPA, visema și ponderile. Apasă **Continuă** pentru a termina.
3. Schimbă **Tranziții** din **Interpolate** în **Directe** și apasă **Redă din nou**. Aplicația refolosește ultimul audio complet și timpii fonemelor. Astfel poți compara animațiile pe aceeași rostire, fără o nouă sinteză.
4. Deschide **Măsurători de performanță**, apoi testează **Chat Ollama** cu promptul „Explică în trei propoziții de ce se formează un curcubeu.” și urmărește cum apare textul înainte de prima redare.

### Texte pentru probele de articulare

- Română — „Mama vede un fluture albastru. Paul îi spune să zboare ușor peste pod.”
- Engleză — „My friend sees a blue butterfly. We watch it fly over the pond.”

Fiecare morph target definește un set de deplasări ale vârfurilor. În fiecare cadru, motorul adună la poziția neutră deplasările înmulțite cu ponderile afișate. Tranzițiile directe schimbă ponderea la granița fonemului. Tranzițiile interpolate folosesc o curbă `smoothstep` centrată pe aceeași graniță. Lungimea ferestrei depinde de durata fonemelor vecine și are maximum 33 ms pe fiecare parte.

![Avatarul umanoid actual, cu voce Piper Mihai și inspectorul de viseme în poziția A / O](inspector-viseme.jpg)

## Protocol de măsurare

- **Primul text Ollama** măsoară timpul dintre trimiterea comenzii și primul fragment textual cu conținut primit în browser.
- **Începutul redării audio** este estimat din primul cadru în care ceasul Web Audio indică redarea unui fragment. Valoarea reprezintă timpul observat în browser, înainte de ieșirea fizică a difuzorului.
- **FPS mediu în redare** se calculează din intervalele dintre cadrele randate în timpul unui fragment. Pauzele, intervalele fără audio și timpul cu fila ascunsă sunt excluse.

Pentru un test comparabil, păstrează același avatar, aceeași voce, viteza **1×** și fila vizibilă. Rulează fiecare probă de trei ori și notează mediana pentru fiecare indicator. În modul Ollama, notează separat cererea care încarcă modelul și cererile cu modelul deja încărcat. În raport, consemnează procesorul, placa video, browserul, modelul Ollama și dimensiunea ferestrei.

O verificare în browserul integrat Codex, cu Tweety, voce feminină și viteză 1×, a înregistrat 333 ms până la audio în modul Text direct. Proba Ollama cu `qwen3.5:4b` a înregistrat 25 942 ms până la primul text și 27 427 ms până la audio. Ambele probe au afișat 32 FPS. Valorile provin din câte o singură rulare de verificare.

| Probă | Primul text (ms) | Început audio (ms) | FPS mediu |
| --- | ---: | ---: | ---: |
| Text direct · română | — |  |  |
| Text direct · engleză | — |  |  |
| Chat Ollama · model încărcat |  |  |  |

## Modelul 3D

`public/performer.glb` poate fi importat în Blender. Modelul are șapte morph targets pe buze, dinți și mandibulă. Rulează `npm run avatar` pentru a regenera modelul.

Modelul umanoid a fost construit procedural pentru proiect, cu un design scenic inspirat de Michael Jackson. Aplicația folosește o voce masculină, cu Piper Mihai sau eSpeak.

Suprafața feței înconjoară deschiderea gurii și este conectată cu marginea buzelor. Mandibula se rotește în jurul unei articulații comune cu arcada dentară inferioară, iar dinții superiori rămân fixați. Conturul buzelor își păstrează grosimea la deschidere. Deformările sunt definite în `scripts/facial-rig.mjs`, cu verificări pentru închiderea buzelor și rotația mandibulei.

Aplicația folosește vocea neuronală masculină Piper Mihai în română când este instalată. eSpeak oferă voce masculină în română și engleză. Cele șase familii de viseme aproximează articulația vizuală. Latența inițială a conversației depinde de încărcarea modelului Ollama și de timpul până la primul fragment rostibil.

## Referințe

- [Ollama API și streaming NDJSON](https://docs.ollama.com/api/streaming)
- [eSpeak NG și limbile acceptate](https://github.com/espeak-ng/espeak-ng/blob/master/docs/languages.md)
- [eSpeak NG pentru WebAssembly](https://github.com/echogarden-project/espeak-ng-emscripten)
- [Three.js GLTFLoader](https://threejs.org/docs/#GLTFLoader)
