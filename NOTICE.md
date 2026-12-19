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
