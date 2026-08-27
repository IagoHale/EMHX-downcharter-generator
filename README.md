# EMHX Downcharter Generator

A modern, fast, and **serverless Web Application** to automatically generate missing difficulties (**Hard**, **Medium**, and **Easy**) for **Expert-only** Clone Hero charts.

Runs entirely in your web browser with zero server uploads, zero installations.

---

## ⚡ Launch Web App (Online)

👉 **[Open EMHX Downcharter Generator](https://iagohale.github.io/EMHX-downcharter-generator/)**

---

## ✨ Key Features

- 🔒 **100% Private & Serverless (Client-Side)**: All chart conversions, downcharting algorithms, MIDI parsing, and container repacking run locally inside your browser's JavaScript engine (V8). No song files or audio are ever uploaded to an external server.
- 📦 **Container & Archive Support (`.sng`, `.zip`, `.rb3con`, `.chart`, `.mid`)**:
  - **Rock Band 3 CON Packages (`.rb3con`, `.con`, `.live`)**: In-browser STFS container unpacker, `songs.dta` metadata extraction to `song.ini`, MOGG multi-channel audio demuxing to `song.ogg`, and automated Clone Hero packaging.
  - **SNG Containers**: Full native unpack, edit, and repack support for the official Clone Hero `.sng` (`SNGPKG` v1) container standard.
  - **ZIP Archives**: Handles both wrapped folders (`Artist - Song/notes.chart`) and flat root files.
  - **MIDI Conversion**: Automatically converts `.mid` / `.midi` files into `.chart` and removes residual MIDI files so Clone Hero loads the new 4-difficulty chart seamlessly.
  - **Single Files**: Direct drag & drop for standalone `.chart` or `.mid` files.
- 🎸 **Interactive Canvas Highway Inspector**:
  - Two synchronized HTML5 highways compare the original Expert chart with a selectable Hard, Medium, or Easy chart in real time.
  - Mixes embedded backing, vocal, instrument, and drum stems in sync with the highways for `.zip`, `.sng`, and `.rb3con` inputs.
  - Renders gems, open notes, sustains, chords, HOPOs, and tempo changes.
  - Real-time note counts, chord statistics, resolution, and BPM inspector.
- 🌐 **Multi-Language (i18n)**: Built-in instant language switcher for **English (EN)** and **Português do Brasil (PT-BR)**.
- 📄 **Focused Single-File Workflow**: Import, process, inspect, and download one song at a time. Selecting another file replaces the current one.

---

## 🛠️ How it Works & Charting Rules

Most community-charted songs only ship an Expert track. This tool parses the note data and applies progressive difficulty rules:

| Difficulty | Speed limit | Chord limit | Fret remapping | Open Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Expert** | Unmodified | Unmodified | All 5 frets (0–4) | Supported (`lane 7`) |
| **Hard** | 16th notes (`res / 4`), up to 3 attacks per beat | 2 notes max | All 5 frets (0–4) | Supported (`lane 7`) |
| **Medium** | 8th notes (`res / 2`) | 2 notes max | Orange (4) → Blue (3) | Remapped to Green (0) |
| **Easy** | Quarter notes (`res`) | 1 note max (singles) | Blue (3) & Orange (4) → Yellow (2) | Remapped to Green (0) |

---

## 🚀 Origin & Evolution from the CLI

This web application was created by porting, consolidating, and enhancing the core logic from the original Python command-line tools:

1. **Pure JavaScript Architecture**: Replaced the Python CLI engine with pure, zero-dependency ES2020 JavaScript modules running client-side.
2. **Native SNG Support**: Implemented a standalone, spec-compliant binary parser and generator for the `SNGPKG` format without needing external desktop binaries.
3. **In-Browser MIDI Engine**: Built an in-memory MIDI-to-Chart binary parser in JavaScript.
4. **GUI & Highway Visualizer**: Added a focused single-file UI with animated fretboard inspection and direct per-file downloading.

---

## 🙏 Credits & Acknowledgments

This project builds upon the foundational algorithms and specifications created by the Clone Hero community:

- **[TuckerWarlock/clone-hero-tools](https://github.com/TuckerWarlock/clone-hero-tools)** — Original Python CLI script and consolidated pipeline.
- **[mdsitton/SngFileFormat](https://github.com/mdsitton/SngFileFormat)** — Official `.sng` Song Container file format specification.
- **[lililwavezlilil](https://github.com/lililwavezlilil)**:
  - [Clone-Hero-Midi-2-Chart](https://github.com/lililwavezlilil/Clone-Hero-Midi-2-Chart) — MIDI conversion algorithms.
  - [Clone-Hero-Difficulty-Creator](https://github.com/lililwavezlilil/Clone-Hero-Difficulty-Creator) — Core downcharting logic.
  - [Clone-Hero-No-Part-Deleter](https://github.com/lililwavezlilil/Clone-Hero-No-Part-Deleter) — Instrument validation.

---

## Local preview

Use the project server instead of opening `web/index.html` through `file://`:

```bash
npm run build:web
npm run dev:web
```

Then open `http://127.0.0.1:4173`. The preview server disables browser caching so the latest generated bundle is always loaded.

---

## 💻 Project Structure

```text
├── web/
│   ├── index.html          # Main HTML5 application
│   ├── css/
│   │   └── style.css       # Clear, compact single-file interface
│   └── js/
│       ├── app.js          # Single-file workflow controller
│       ├── audio-preview.js # Package audio selection for synchronized preview
│       ├── chart-parser.js # .chart format parser & AST
│       ├── downchart-engine.js # Difficulty generation algorithms
│       ├── dta-parser.js   # Rock Band songs.dta parser & INI generator
│       ├── i18n.js         # Translation engine (EN / PT-BR)
│       ├── midi-converter.js   # Binary MIDI to .chart converter
│       ├── rb3con-handler.js # Xbox 360 STFS / RB3CON unpacker & audio extractor
│       ├── sng-handler.js  # SNGPKG binary container parser & repacker
│       ├── visualizer.js   # Canvas highway visualizer
│       ├── zip-handler.js  # In-memory ZIP package processor
│       └── bundle.js       # Compiled production artifact (do not edit directly)
├── scripts/
│   ├── build-web.mjs       # esbuild bundler script
│   └── serve-web.mjs       # Local static preview server
├── tests/
│   ├── test_sng_handler.mjs # SNG, ZIP, and downchart tests
│   ├── test_rb3con_handler.mjs # DTA and RB3CON tests
│   └── test_single_file_ui.mjs # Single-file UI contract tests
├── .github/workflows/
│   └── deploy-pages.yml    # Auto-deployment to GitHub Pages
├── package.json
└── README.md
```

---

<sub>*This project was developed with the assistance of AI.*</sub>
