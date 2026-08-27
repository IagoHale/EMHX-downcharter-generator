import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);

async function read(relativePath) {
  return readFile(new URL(relativePath, root), 'utf8');
}

test('web UI exposes only the single-file import and download flow', async () => {
  const [html, app, translations] = await Promise.all([
    read('web/index.html'),
    read('web/js/app.js'),
    read('web/js/i18n.js'),
  ]);

  assert.doesNotMatch(html, /webkitdirectory|folderInput|btnSelectFolder|btnDownloadAll|\bmultiple\b/i);
  assert.doesNotMatch(app, /folderInput|btnSelectFolder|btnDownloadAll|downloadAllProcessed|processAllQueue/i);
  assert.doesNotMatch(translations, /btn\.downloadAll|btn\.selectFolder/i);
  assert.doesNotMatch(app, /btn-inspect|btn\.inspect/);
  assert.doesNotMatch(translations, /btn\.inspect/);

  assert.match(html, /<input type="file" id="fileInput"[^>]*>/);
  assert.match(html, /<link rel="icon" type="image\/webp" href="assets\/logo\.webp">/);
  assert.match(app, /this\.queue = \[nextItem\]/);
  assert.match(app, /if \(this\.queue\[0\]\?\.id !== item\.id\) return;/);

  const handleFileList = app.slice(
    app.indexOf('handleFileList(fileList)'),
    app.indexOf('renderQueue() {'),
  );
  assert.doesNotMatch(handleFileList, /processQueueItem/);
  assert.match(app, /btnProcessFile\.addEventListener\('click', \(\) => this\.processCurrentFile\(\)\)/);
  assert.match(html, /id="btnEmhxHelp"[^>]*aria-haspopup="dialog"[^>]*aria-controls="emhxHelpDialog"/);
  assert.match(html, /<dialog id="emhxHelpDialog"[\s\S]*data-i18n="help\.easy"[\s\S]*data-i18n="help\.medium"[\s\S]*data-i18n="help\.hard"[\s\S]*data-i18n="help\.expert"[\s\S]*<\/dialog>/);
  assert.match(app, /this\.emhxHelpDialog\.showModal\(\)/);
  assert.match(app, /event\.target === this\.emhxHelpDialog/);
  assert.match(translations, /'help\.title': 'O que significa EMHX\?'/);
  assert.match(html, /data-i18n="hero\.taglineLead"[\s\S]*class="hero-emhx">EMHX<button id="btnEmhxHelp"/);
  assert.doesNotMatch(html.slice(html.indexOf('<header'), html.indexOf('</header>')), /btnEmhxHelp/);
  assert.doesNotMatch(html, /No file selected yet\.|Waiting for a file|Process a file to unlock/);
  assert.doesNotMatch(translations, /queue\.empty|inspector\.noChart|inspector\.emptyState/);
  assert.match(app, /this\.queueList\.innerHTML = ''/);
  assert.match(app, /this\.inspectingTitle\.textContent = ''/);
  assert.match(html, /id="dropzone"[\s\S]*id="selectedFileOverlay"[\s\S]*id="selectedFileName"[\s\S]*id="btnProcessFile"/);
  assert.match(app, /selectedFileOverlay\.hidden = false/);
  assert.doesNotMatch(html, /<details[^>]*config-panel/);
  assert.match(html, /id="btnProcessFile"[\s\S]*id="chkForceReplace"/);
  assert.match(html, /id="chkSlowerMedium"/);
  assert.match(app, /slowerMedium: this\.chkSlowerMedium\.checked/);
  assert.match(translations, /'config\.slowerMedium': 'Medium mais lento em músicas rápidas'/);
  assert.match(html, /id="diffTabs"[\s\S]*data-diff="Hard"[\s\S]*data-diff="Medium"[\s\S]*data-diff="Easy"/);
  assert.doesNotMatch(html.slice(html.indexOf('id="diffTabs"'), html.indexOf('class="instrument-control"')), /data-diff="Expert"/);
  assert.match(html, /id="expertHighwayCanvas"[\s\S]*id="highwayCanvas"/);
  assert.match(html, /class="diff-tab active" data-diff="Medium"/);
  assert.match(html, /id="selectedDifficultyLabel">Medium</);
  assert.match(html, /src="js\/bundle\.js\?v=20260827-medium-default"/);
  assert.match(app, /this\.currentDifficulty = 'Medium'/);
  assert.match(app, /this\.setComparisonDifficulty\('Medium', false\)/);
  assert.match(app, /tab\.classList\.toggle\('active', tab\.dataset\.diff === this\.currentDifficulty\)/);
  assert.match(app, /this\.expertVisualizer\.loadChart\(songInfo, expertSection\)/);
  assert.match(app, /this\.expertVisualizer\.currentTime = timeSec/);
  assert.ok(html.indexOf('id="inspectorPanel"') < html.indexOf('id="fileWorkspaceTitle"'));
  assert.match(html, /id="inspectorPanel"[\s\S]*?<span>2<\/span>/);
  assert.match(html, /<span>3<\/span>[\s\S]*?id="fileWorkspaceTitle"/);
});

test('editorial visual system stays flat, compact, and free of glass effects', async () => {
  const [html, css, visualizer, app] = await Promise.all([
    read('web/index.html'),
    read('web/css/style.css'),
    read('web/js/visualizer.js'),
    read('web/js/app.js'),
  ]);

  assert.doesNotMatch(css, /backdrop-filter|(?:linear|radial)-gradient|box-shadow/i);
  assert.doesNotMatch(html, /workflow-summary|workspace-grid|brand-mark/);
  assert.match(html, /assets\/logo\.webp/);
  assert.match(css, /--radius-md:\s*7px/);
  assert.match(css, /\.page-section\s*\{/);
  assert.match(css, /color-scheme:\s*dark/);
  assert.match(html, /id="btnClearQueue"[\s\S]*id="btnProcessFile"[\s\S]*id="conversionProgress"/);
  assert.match(html, /<progress><\/progress>/);
  assert.match(html, /href="https:\/\/github\.com\/IagoHale\/EMHX-downcharter-generator"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
  assert.match(html, /data-i18n="footer\.repository"/);
  assert.match(html, /class="footer-repository"[\s\S]*<svg aria-hidden="true"/);
  assert.doesNotMatch(html, /footer-actions|data-i18n="footer\.credits"/);
  const footerStyles = css.slice(css.indexOf('.app-footer {'), css.indexOf('@media (max-width: 720px)'));
  assert.match(footerStyles, /position:\s*fixed/);
  assert.match(footerStyles, /bottom:\s*0/);
  assert.match(footerStyles, /\.footer-inner\s*\{[\s\S]*?height:\s*28px/);
  assert.match(footerStyles, /justify-content:\s*center/);
  assert.match(css, /body\s*\{[\s\S]*?padding-bottom:\s*28px/);
  assert.match(visualizer, /const highwayWidth = Math\.max\(160, logicalWidth - 36\)/);
  assert.match(visualizer, /ctx\.rotate\(Math\.PI \/ 2\)/);
  assert.match(visualizer, /new ResizeObserver\(\(\) => this\.resize\(\)\)/);
  assert.match(visualizer, /this\.audioTracks = this\.audioUrls\.map/);
  assert.match(visualizer, /const track = new Audio\(audioUrl\)/);
  assert.match(visualizer, /this\.audio\.addEventListener\('timeupdate'/);
  assert.match(visualizer, /this\.audioTracks\.forEach\(track => track\.load\(\)\)/);
  assert.match(visualizer, /this\.currentTime = this\.audio\.currentTime/);
  assert.match(visualizer, /this\.audioUrls\.forEach\(audioUrl => URL\.revokeObjectURL\(audioUrl\)\)/);
  assert.match(visualizer, /Math\.abs\(track\.currentTime - this\.currentTime\) > 0\.08/);
  assert.match(visualizer, /ctx\.rect\(left, 0, laneWidth \* 5, hitLineY\);\s*ctx\.clip\(\)/);
  const drawGem = visualizer.slice(
    visualizer.indexOf('_drawGem(ctx'),
    visualizer.indexOf('_drawHitEffects(ctx'),
  );
  assert.doesNotMatch(drawGem, /#11141c|#ffffff|Inner dark circle|Center jewel highlight/);
  assert.match(app, /this\.visualizer\.loadAudio\(item\.processedData\.audioBlobs \|\| item\.processedData\.audioBlob\)/);
  assert.doesNotMatch(app, /this\.expertVisualizer\.loadAudio/);
  assert.match(css, /\.highway-comparison\s*\{[\s\S]*?display:\s*grid/);
  assert.match(css, /\.canvas-wrapper\s*\{[\s\S]*?height:\s*220px/);
  assert.doesNotMatch(visualizer, /highwayWidth = Math\.min\(width \* 0\.85, 460\)/);

  const queueStyles = css.slice(css.indexOf('.queue-list {'), css.indexOf('.queue-item {'));
  assert.doesNotMatch(queueStyles, /border-(?:top|bottom)/);
});

test('highway hit effects animate only while notes are being played', async () => {
  globalThis.localStorage = {
    getItem() { return null; },
    setItem() {},
  };
  const { ChartVisualizer } = await import('../web/js/visualizer.js');
  const visualizer = Object.create(ChartVisualizer.prototype);
  visualizer.isPlaying = true;
  visualizer.currentTime = 1.1;
  visualizer.fretColors = {
    2: { base: '#ffea00' },
    7: { base: '#e040fb' },
  };

  const arcs = [];
  const fills = [];
  const context = {
    beginPath() {},
    save() {},
    restore() {},
    fill() { fills.push('fill'); },
    stroke() {},
    fillRect() { fills.push('fillRect'); },
    strokeRect() {},
    arc(...args) { arcs.push(args); },
  };
  const section = {
    notes: [
      { tick: 192, lane: 2, timeSeconds: 1 },
      { tick: 192, lane: 7, timeSeconds: 1 },
      { tick: 384, lane: 1, timeSeconds: 2 },
    ],
  };

  visualizer._drawHitEffects(context, section, 0, 80, 300);
  assert.equal(arcs.length, 6, 'one flash, one ring, and four sparks should render');
  assert.ok(fills.includes('fillRect'), 'open notes should flash across the highway');

  visualizer.isPlaying = false;
  arcs.length = 0;
  fills.length = 0;
  visualizer._drawHitEffects(context, section, 0, 80, 300);
  assert.equal(arcs.length, 0);
  assert.equal(fills.length, 0);
});

test('visualizer starts, seeks, pauses, and clears every package audio stem together', async () => {
  globalThis.localStorage = globalThis.localStorage || {
    getItem() { return null; },
    setItem() {},
  };
  const { ChartVisualizer } = await import('../web/js/visualizer.js');
  const originalAudio = globalThis.Audio;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;
  const createdTracks = [];

  class FakeAudio {
    constructor(src) {
      this.src = src;
      this.currentTime = 0;
      this.duration = 10;
      this.paused = true;
      this.listeners = new Map();
      createdTracks.push(this);
    }

    addEventListener(name, callback) { this.listeners.set(name, callback); }
    load() { this.loaded = true; }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
    removeAttribute(name) { if (name === 'src') this.src = ''; }
  }

  globalThis.Audio = FakeAudio;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};

  try {
    const visualizer = Object.create(ChartVisualizer.prototype);
    Object.assign(visualizer, {
      audio: null,
      audioUrl: null,
      audioTracks: [],
      audioUrls: [],
      currentTime: 0,
      isPlaying: false,
      playbackSpeed: 1,
      lastFrameTime: 0,
      animationFrameId: null,
      parsedChart: { stats: { totalDurationSeconds: 10 } },
      draw() {},
    });

    visualizer.loadAudio([new Blob(['song']), new Blob(['vocals']), new Blob(['drums'])]);
    assert.equal(createdTracks.length, 3);
    assert.ok(createdTracks.every(track => track.loaded));

    visualizer.seek(4);
    assert.deepEqual(createdTracks.map(track => track.currentTime), [4, 4, 4]);

    visualizer.play();
    assert.ok(createdTracks.every(track => !track.paused));

    visualizer.pause();
    assert.ok(createdTracks.every(track => track.paused));

    visualizer.clearAudio();
    assert.equal(visualizer.audioTracks.length, 0);
    assert.equal(visualizer.audioUrls.length, 0);
    assert.ok(createdTracks.every(track => track.src === ''));
  } finally {
    globalThis.Audio = originalAudio;
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  }
});
