# MonkeyMoa Studio

**A free browser music studio — no account, no sign-up.** Open the studio, start a song, and make it
yours. MonkeyMoa Studio is a browser DAW in the spirit of GarageBand, Ableton and FL Studio: tracks,
piano roll, a step sequencer for drums, a mixer, effects, automation, audio recording and instant
WAV/MIDI export.

🌐 **[Open MonkeyMoa Studio](https://music.monkeymoa.com/)** · 🇮🇹 [Italiano](README.it.md)

![MonkeyMoa Studio welcome screen: New song, Open project, Surprise me, Example songs](docs/monkeymoa-welcome.png)

## Make your first song

1. Open **[music.monkeymoa.com](https://music.monkeymoa.com/)**.
2. On the welcome screen pick **New song** (an empty project), **Open project** (a project or MIDI
   from your PC), **Surprise me** (an 8-bar demo loop, ready in a second) or **Example songs** (Lo-fi,
   Rock, House, Bossa nova, Ambient and more).
3. Add an instrument or drums, draw regions and notes, record with your microphone or MIDI keyboard,
   then mix with the Mixer and Effects tabs. Press `?` for keyboard shortcuts.

Nothing to install, nothing to sign into. The first-run welcome and every core editing feature work
without AI.

## Save to your PC, open it again, export

- **Autosave** — your song is saved in this browser as you work. Come back in the same browser and
  pick up where you left off.
- **Save to your PC** — menu **⋯ → Save project** downloads the song to your computer: a
  `.openband.json` project, or a `.openband` bundle with its imported sounds inside.
- **Open a saved project** — use **Open project** on the welcome screen, **⋯ → Open project**, or drag
  the file onto the window. `.openband` and `.openband.json` files round-trip; MIDI and DAWproject
  files import too.
- **Export** — **⋯ → Export song as WAV…** renders a WAV master (16/24-bit or 32-bit float, dither
  optional). **⋯ → Export MIDI** writes a Standard MIDI File. DAWproject export is also in the menu.

The browser autosave is only on this computer and in this browser profile: clearing site data (or
opening the site in another browser) starts from a clean studio. Use **Save project** for the copy you
keep.

## What's inside

- Instrument, drum and audio tracks · piano roll · drum step sequencer · a large built-in sound
  library: 50 synthesized presets plus 18 sampled instruments from the MIT-licensed FluidR3
  SoundFont (piano, electric piano, guitars, strings, choir, brass, winds, basses, mallets, organ,
  pads) · mixer with sends · effects · automation. See [`NOTICE.md`](NOTICE.md) and
  [`public/fluidr3-license.txt`](public/fluidr3-license.txt) for the FluidR3 attribution.
- **MonkeyMoa plugins** in the Effects tab: Tune Up (Auto-Tune-style monophonic pitch correction),
  Multiband Glue (OTT-style dynamics), Stutter Gate (Gross Beat-style rhythm gate), Thickener,
  Cloud Reverb, Tempo Echo, Wide Chorus, Moa Limiter, Bass Bloom and Auto Pan — built in, saved
  with the project and rendered into WAV exports.
- Loops, example songs, templates, takes and blind A/B tests, versions like git for songs, a 30-day
  history and crash recovery.
- Microphone recording, hum-to-MIDI, MIDI keyboard input and musical typing (`K`).
- Installable as a PWA and usable offline (Chrome/Edge: **Install MonkeyMoa Studio**; Safari: *Add to
  Dock*), in English and Italian, with dark, light or system theme.
- **Local by default:** this hosted deployment has no accounts, API keys, sign-in, AI chat, remote
  collaboration rooms, plugin catalog or external publishing. The studio runs in your browser and
  your songs stay on your machine. (The open-source engine also contains optional AI / MCP, plugin
  and publishing modules; they are switched off by `public/config.json` in this deployment and are
  not shown in the studio navigation.)

## Built on OpenBand

**Built on OpenBand (MIT) — https://github.com/iltempe/openband**

MonkeyMoa Studio is a modified distribution of [OpenBand](https://github.com/iltempe/openband), the
open-source GarageBand-style studio by OpenBand contributors. Thank you to the OpenBand authors and
contributors. The original MIT license and copyright notice are kept unchanged in
[`LICENSE`](LICENSE) and are served with the site at `/openband-license.txt`; see also
[`NOTICE.md`](NOTICE.md).

MonkeyMoa Studio is an independent project and is not affiliated with or endorsed by OpenBand or its
contributors. “GarageBand” is a trademark of Apple Inc. The `.openband` project format and the
existing browser storage keys are kept for compatibility with OpenBand.

## Development

Requires Node.js 18 or newer.

```bash
npm ci            # install dependencies
npm run dev       # Vite dev server (http://localhost:5173)
npm run typecheck # TypeScript, no emit
npm test          # unit tests (Vitest)
npm run build     # typecheck + production build in dist/
npm run preview   # serve the production build
```

`npm run build` produces a static site in `dist/` (including `dist/config.json`, the web manifest,
service worker and icons) that can be served from any static host. The app uses relative asset paths,
so the same build works at a domain root or in a sub-folder.

### Runtime configuration

`public/config.json` (copied to `dist/config.json`) configures the deployment without rebuilding:

```json
{
  "instanceName": "MonkeyMoa Studio",
  "defaultLanguage": "en",
  "features": { "byoKey": false, "plugins": false, "collab": false }
}
```

`byoKey` enables the bring-your-own-key AI chat, `plugins` the WAM plugin catalog, and `collab`
multiplayer rooms. All three are off here, which keeps the hosted studio account-free and local.
See [`config.example.json`](config.example.json) and [`docs/SELF-HOSTING.md`](docs/SELF-HOSTING.md)
for the rest of OpenBand's options.

## License

MIT. See [`LICENSE`](LICENSE) (OpenBand copyright) and [`NOTICE.md`](NOTICE.md) for attribution and
the list of MonkeyMoa Studio modifications.
