# MonkeyMoa Studio

**Uno studio musicale gratuito nel browser — senza account, senza registrazione.** Apri lo studio,
inizia un brano e fallo tuo. MonkeyMoa Studio è una DAW nel browser nello spirito di GarageBand,
Ableton e FL Studio: tracce, piano roll, step sequencer per la batteria, mixer, effetti, automazione,
registrazione audio ed esportazione immediata in WAV/MIDI.

🌐 **[Apri MonkeyMoa Studio](https://music.monkeymoa.com/)** · 🇬🇧 [English](README.md)

![Schermata di benvenuto di MonkeyMoa Studio: Nuovo brano, Apri progetto, Sorprendimi, Brani d'esempio](docs/monkeymoa-welcome.png)

## Il tuo primo brano

1. Apri **[music.monkeymoa.com](https://music.monkeymoa.com/)**.
2. Dalla schermata di benvenuto scegli **Nuovo brano** (un progetto vuoto), **Apri progetto** (un
   progetto o un MIDI dal tuo PC), **Sorprendimi** (un loop demo di 8 battute, pronto in un secondo)
   oppure **Brani d'esempio** (Lo-fi, Rock, House, Bossa nova, Ambient e altri).
3. Aggiungi uno strumento o la batteria, disegna regioni e note, registra con il microfono o una
   tastiera MIDI, poi mixa con Mixer ed Effetti. Premi `?` per le scorciatoie da tastiera.

Niente da installare, niente da cui accedere. Il benvenuto iniziale e tutte le funzioni principali di
editing funzionano senza AI.

## Salva sul tuo PC, riapri, esporta

- **Salvataggio automatico** — il brano viene salvato in questo browser mentre lavori. Torna nello
  stesso browser e riparti da dove eri rimasto.
- **Salva sul tuo PC** — menu **⋯ → Salva progetto** scarica il brano sul tuo computer: un progetto
  `.openband.json`, oppure un pacchetto `.openband` con dentro i suoni importati.
- **Apri un progetto salvato** — usa **Apri progetto** nella schermata di benvenuto, **⋯ → Apri
  progetto**, oppure trascina il file nella finestra. I file `.openband` e `.openband.json` si
  riaprono; anche MIDI e DAWproject si importano.
- **Esporta** — **⋯ → Esporta brano in WAV…** crea un master WAV (16/24 bit o 32 bit float, dither
  opzionale). **⋯ → Esporta MIDI** scrive un file MIDI standard. Anche l'esportazione DAWproject è nel
  menu.

Il salvataggio del browser è solo su questo computer e in questo profilo del browser: cancellando i
dati del sito (o aprendo il sito in un altro browser) si riparte da uno studio pulito. Usa **Salva
progetto** per la copia che vuoi conservare.

## Cosa c'è dentro

- Tracce strumento, batteria e audio · piano roll · step sequencer per la batteria · una ricca
  libreria integrata: 50 preset sintetizzati più 18 strumenti campionati dal FluidR3 SoundFont
  (licenza MIT): pianoforte, piano elettrico, chitarre, archi, coro, ottoni, fiati, bassi, mallets,
  organo e pad · mixer con mandate · effetti · automazione. Vedi [`NOTICE.md`](NOTICE.md) e
  [`public/fluidr3-license.txt`](public/fluidr3-license.txt) per l'attribuzione FluidR3.
- Loop, brani d'esempio, modelli, take e test A/B alla cieca, versioni tipo git per i brani, una
  cronologia di 30 giorni e il recupero dopo un crash.
- Registrazione dal microfono, hum-to-MIDI, tastiera MIDI e tastiera musicale del computer (`K`).
- Installabile come PWA e utilizzabile offline (Chrome/Edge: **Installa MonkeyMoa Studio**; Safari:
  *Aggiungi al Dock*), in inglese e italiano, con tema scuro, chiaro o di sistema.
- **Locale per impostazione predefinita:** questa installazione ospitata non ha account, chiavi API,
  accesso, chat AI, stanze di collaborazione remote, catalogo plugin né pubblicazione esterna. Lo
  studio gira nel tuo browser e i brani restano sulla tua macchina. (Il motore open source contiene
  anche moduli opzionali AI / MCP, plugin e pubblicazione; in questa installazione sono disattivati da
  `public/config.json` e non compaiono nella navigazione dello studio.)

## Basato su OpenBand

**Built on OpenBand (MIT) — https://github.com/iltempe/openband**

MonkeyMoa Studio è una distribuzione modificata di [OpenBand](https://github.com/iltempe/openband), lo
studio open source in stile GarageBand degli OpenBand contributors. Grazie agli autori e ai
contributori di OpenBand. La licenza MIT e il copyright originali sono conservati senza modifiche in
[`LICENSE`](LICENSE) e serviti con il sito su `/openband-license.txt`; vedi anche
[`NOTICE.md`](NOTICE.md).

MonkeyMoa Studio è un progetto indipendente e non è affiliato né approvato da OpenBand o dai suoi
contributori. “GarageBand” è un marchio di Apple Inc. Il formato di progetto `.openband` e le chiavi di
archiviazione del browser esistenti sono mantenuti per compatibilità con OpenBand.

## Sviluppo

Richiede Node.js 18 o successivo.

```bash
npm ci            # installa le dipendenze
npm run dev       # server di sviluppo Vite (http://localhost:5173)
npm run typecheck # TypeScript, senza output
npm test          # test unitari (Vitest)
npm run build     # typecheck + build di produzione in dist/
npm run preview   # serve la build di produzione
```

`npm run build` produce un sito statico in `dist/` (inclusi `dist/config.json`, il manifest web, il
service worker e le icone) che può essere servito da qualsiasi host statico. L'app usa percorsi relativi
agli asset, quindi la stessa build funziona alla radice di un dominio o in una sottocartella.

### Configurazione a runtime

`public/config.json` (copiato in `dist/config.json`) configura la distribuzione senza ricompilare:

```json
{
  "instanceName": "MonkeyMoa Studio",
  "defaultLanguage": "en",
  "features": { "byoKey": false, "plugins": false, "collab": false }
}
```

`byoKey` abilita la chat AI con la tua chiave, `plugins` il catalogo plugin WAM, `collab` le stanze
multiplayer. Qui sono tutti disattivati, il che mantiene lo studio ospitato senza account e locale. Per
le altre opzioni di OpenBand vedi [`config.example.json`](config.example.json) e
[`docs/SELF-HOSTING.it.md`](docs/SELF-HOSTING.it.md).

## Licenza

MIT. Vedi [`LICENSE`](LICENSE) (copyright OpenBand) e [`NOTICE.md`](NOTICE.md) per l'attribuzione e
l'elenco delle modifiche di MonkeyMoa Studio.
