# Clone Hero Chart Fix — Agent Instructions

This repository contains a browser-based web application and GUI focused on
one workflow: take Expert-only Clone Hero charts and Rock Band packages (`.chart`, `.sng`, `.mid`, `.rb3con`, `.zip`) and
automatically generate Hard, Medium, and Easy difficulty tracks and Clone Hero song packages.

## Scope

- Web entrypoint: `web/js/app.js`
- Generated web artifact: `web/js/bundle.js`
- Inputs: `.chart`, `.sng`, `.mid`, `.rb3con`, `.con`, or `.zip` song packages
- Core operations:
	- In-memory ZIP extraction & repacking (wrapped + flat layouts)
	- Spec-compliant `.sng` container unpacking, downcharting, and repacking
	- Spec-compliant Xbox 360 STFS `.rb3con` package unpacking, DTA metadata parsing, MOGG to OGG audio demuxing, and Clone Hero ZIP packaging
	- MIDI-to-chart conversion when needed (`.mid` / `.midi`), removing residual MIDI
	- Difficulty generation from Expert to Hard/Medium/Easy
	- Interactive Canvas Highway Inspector

## Source Layout

```
web/
	index.html
	css/
		style.css
	js/
	app.js
	audio-preview.js
	chart-parser.js
		downchart-engine.js
		dta-parser.js
		i18n.js
		midi-converter.js
		rb3con-handler.js
		sng-handler.js
		visualizer.js
		zip-handler.js
		bundle.js  # generated; do not edit directly
scripts/
	build-web.mjs
tests/
	test_sng_handler.mjs
	test_rb3con_handler.mjs
.github/workflows/
	deploy-pages.yml
package.json
README.md
```

## Environment & Commands

Use Node.js (v18+):

```bash
npm install
npm run build:web
npm run test:web
npm run check:web
```

## Implementation Conventions

- Treat `web/js/*.js` modules as the source of truth. Generate `web/js/bundle.js` with `npm run build:web`; never edit the bundle manually.
- Preserve `.chart` semantics: `N` notes, `S 2` star power, `B` BPM, `TS` time signature, `E` events.
- Downchart behavior:
	- Hard: 16th-note density cap, max 3 attacks per beat, max 2-note chords, all five frets preserved.
	- Medium: 8th-note density cap, max 2-note chords, orange→blue remap, open note (7)→green (0).
	- Easy: quarter-note density cap, single-note chords, frets >= 3 remap to yellow, open note (7)→green (0).
- When converting MIDI to `.chart`, always delete original `.mid`/`.midi` entries from archives so Clone Hero loads `.chart`.
