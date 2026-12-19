# NOTICE — MonkeyMoa Studio

MonkeyMoa Studio is a modified distribution of OpenBand.

Copyright © 2026 MonkeyMoa. All rights reserved in MonkeyMoa's original additions; see `COPYRIGHT.md`.
The upstream OpenBand code remains under the MIT License below.

**Built on OpenBand (MIT) — https://github.com/iltempe/openband**

OpenBand is Copyright (c) 2026 OpenBand contributors and is licensed under the MIT License.
The original license text is kept unchanged in [LICENSE](LICENSE) and is served with the site at `/openband-license.txt`.

Modifications for MonkeyMoa Studio: MonkeyMoa Studio branding (name, logo and icons), welcome and
onboarding copy, About attribution, and a local-first runtime configuration (`public/config.json`)
that disables the in-browser AI key, plugin catalog and collaboration rooms in the hosted studio UI.

MonkeyMoa Studio is an independent project and is not affiliated with or endorsed by OpenBand or its
contributors. “GarageBand” is a trademark of Apple Inc.

Project file formats (`.openband`, `.openband.json`) and existing browser storage keys are kept for
compatibility with OpenBand.

## Bundled sampled instruments — FluidR3

The factory sampled instruments in `public/instruments/fluidr3/` (18 built-in presets, 209 WAV
files) are mono 16-bit excerpts of **FluidR3_GM.sf2**, the Fluid (R3) SoundFont by Frank Wen and
contributors. Fluid is released under the MIT License:

> Copyright (c) 2000-2002, 2008 Frank Wen
> Copyright (c) 2008 Toby Smithe (Debian packaging)

The full attribution and MIT licence text is in [`public/fluidr3-license.txt`](public/fluidr3-license.txt)
and is served with the app at `./fluidr3-license.txt`. The presets are rebuilt from the source
SoundFont with `scripts/build-fluidr3.ts`; the generated manifest is `src/audio/factorySamples.generated.ts`.

## Bundled sampled instruments — Meta Open Sound (CC0 1.0)

The recorded factory presets in `public/instruments/meta/` (3 built-in presets, 182 OGG Vorbis files,
16.80 MB) are curated excerpts from **Meta Open Sound** by Meta Platforms, Inc.:

| Preset | Collection | Sampled pitches | Layers | Files | Size |
|---|---|---|---:|---:|---:|
| Meta Piano | Meta Piano | 45 (A0–C8, every 2 semitones) | 2 (mp, mf) | 90 | 11.70 MB |
| Meta Nylon Guitar | Meta Nylon Guitar | 23 (E2–B5, every 2 semitones) | 2 (fingerstyle, light pick) | 46 | 2.00 MB |
| Meta Steel Guitar | Meta Steel Guitar | 23 (E2–C6, every 2 semitones) | 2 (soft, medium) | 46 | 3.10 MB |

Source: <https://github.com/facebookincubator/Meta-open-sound>, pinned at commit
`514c926efecdb3c7812bf00eedf8e5c8d61dd681`. Each instrument collection is dedicated to the
public domain under **CC0 1.0 Universal** (its `LICENSE` in the source repository; the instrument
manifests carry `"license": "CC0-1.0"`). CC0 requires no attribution — credit is given here as a
courtesy. The full licence text is in [`public/licenses/meta-open-sound-cc0.txt`](public/licenses/meta-open-sound-cc0.txt)
(served at `./licenses/meta-open-sound-cc0.txt`). The files are unmodified official mono OGG
previews, cut down to a curated subset (every second semitone plus the top note, two velocity
layers, first-position string choice from the official SFZ for the guitars). Every downloaded file
is verified against the repository's SHA256SUMS. `scripts/build-meta-samples.ts` rebuilds the
subset and the generated manifest `src/audio/metaSamples.generated.ts`.
