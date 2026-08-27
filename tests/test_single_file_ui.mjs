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
  assert.match(visualizer, /const highwayWidth = Math\.max\(240, logicalWidth - 48\)/);
  assert.match(visualizer, /ctx\.rotate\(Math\.PI \/ 2\)/);
  assert.match(visualizer, /new ResizeObserver\(\(\) => this\.resize\(\)\)/);
  assert.match(visualizer, /this\.audio = new Audio\(this\.audioUrl\)/);
  assert.match(visualizer, /this\.audio\.addEventListener\('timeupdate'/);
  assert.match(visualizer, /this\.audio\.load\(\)/);
  assert.match(visualizer, /this\.currentTime = this\.audio\.currentTime/);
  assert.match(visualizer, /URL\.revokeObjectURL\(this\.audioUrl\)/);
  assert.match(visualizer, /ctx\.rect\(left, 0, laneWidth \* 5, hitLineY\);\s*ctx\.clip\(\)/);
  const drawGem = visualizer.slice(
    visualizer.indexOf('_drawGem(ctx'),
    visualizer.indexOf('_drawHitEffects(ctx'),
  );
  assert.doesNotMatch(drawGem, /#11141c|#ffffff|Inner dark circle|Center jewel highlight/);
  assert.match(app, /this\.visualizer\.loadAudio\(item\.processedData\.audioBlob\)/);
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
