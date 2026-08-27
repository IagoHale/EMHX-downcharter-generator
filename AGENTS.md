# Clone Hero Chart Fix — Agent Instructions

This repository contains a browser-based web application and GUI focused on
one workflow: take Expert-only Clone Hero charts (`.chart`, `.sng`, `.mid`, `.zip`) and
automatically generate Hard, Medium, and Easy difficulty tracks.

## Scope

- Web entrypoint: `web/js/app.js`
- Generated web artifact: `web/js/bundle.js`
- Inputs: `.chart`, `.sng`, `.mid`, or `.zip` song packages
- Core operations:
	- In-memory ZIP extraction & repacking (wrapped + flat layouts)
	- Spec-compliant `.sng` container unpacking, downcharting, and repacking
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
		chart-parser.js
		downchart-engine.js
		i18n.js
		midi-converter.js
		sng-handler.js
		visualizer.js
		zip-handler.js
		bundle.js  # generated; do not edit directly
scripts/
	build-web.mjs
tests/
	test_sng_handler.mjs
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
	- Hard: pass-through notes.
	- Medium: 8th-note density cap, max 2-note chords, orange→blue remap, open note (7)→green (0).
	- Easy: quarter-note density cap, single-note chords, frets >= 3 remap to yellow, open note (7)→green (0).
- When converting MIDI to `.chart`, always delete original `.mid`/`.midi` entries from archives so Clone Hero loads `.chart`.
