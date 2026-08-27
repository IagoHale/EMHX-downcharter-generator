/**
 * Clone Hero Chart Fix — Main Application Controller
 * Orchestrates file uploads, queue management, batch downcharting, UI events, and visualization.
 */

import { ZipHandler } from './zip-handler.js';
import { SngHandler } from './sng-handler.js';
import { Rb3ConHandler } from './rb3con-handler.js';
import { DtaParser } from './dta-parser.js';
import { ChartParser } from './chart-parser.js';
import { ChartVisualizer } from './visualizer.js';
import { DownchartEngine } from './downchart-engine.js';
import { I18n } from './i18n.js';

export class AppController {
  constructor() {
    this.queue = [];
    this.activeItem = null;
    this.visualizer = null;
    this.currentDifficulty = 'Expert';
    this.currentInstrument = 'Single';

    this.initElements();
    this.initI18n();
    this.initVisualizer();
    this.bindEvents();
    this.loadDemoChart(); // Load a sample chart initially for instant preview
  }

  initElements() {
    this.dropzone = document.getElementById('dropzone');
    this.fileInput = document.getElementById('fileInput');
    this.folderInput = document.getElementById('folderInput');
    this.btnSelectFiles = document.getElementById('btnSelectFiles');
    this.btnSelectFolder = document.getElementById('btnSelectFolder');

    this.queueList = document.getElementById('queueList');
    this.queueCounter = document.getElementById('queueCounter');
    this.btnProcessAll = document.getElementById('btnProcessAll');
    this.btnDownloadAll = document.getElementById('btnDownloadAll');
    this.btnClearQueue = document.getElementById('btnClearQueue');

    this.highwayCanvas = document.getElementById('highwayCanvas');
    this.inspectingTitle = document.getElementById('inspectingTitle');
    this.diffTabs = document.getElementById('diffTabs');
    this.instrumentSelect = document.getElementById('instrumentSelect');

    this.btnPlayPause = document.getElementById('btnPlayPause');
    this.playIcon = document.getElementById('playIcon');
    this.pauseIcon = document.getElementById('pauseIcon');
    this.timelineSlider = document.getElementById('timelineSlider');
    this.timeDisplay = document.getElementById('timeDisplay');

    this.statNotes = document.getElementById('statNotes');
    this.statChords = document.getElementById('statChords');
    this.statBpm = document.getElementById('statBpm');
    this.statRes = document.getElementById('statRes');

    this.chkForceReplace = document.getElementById('chkForceReplace');
  }

  initI18n() {
    I18n.applyTranslations();
    I18n.onLanguageChange = () => {
      this.renderQueue();
      if (this.activeItem && this.activeItem.processedData) {
        this.inspectItem(this.activeItem);
      } else {
        this.updateInstrumentSelectOptions();
      }
      this.visualizer.draw();
    };

    document.querySelectorAll('.lang-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        I18n.setLanguage(btn.dataset.lang);
      });
    });
  }

  initVisualizer() {
    this.visualizer = new ChartVisualizer(this.highwayCanvas);
    this.visualizer.onTimeUpdate = (timeSec) => {
      const maxDur = this.visualizer.parsedChart?.stats?.totalDurationSeconds || 1;
      this.timelineSlider.value = (timeSec / maxDur) * 100;
      this.timeDisplay.textContent = `${this.formatTime(timeSec)} / ${this.formatTime(maxDur)}`;
    };
  }

  bindEvents() {
    // Dropzone Click
    this.btnSelectFiles.addEventListener('click', (e) => {
      e.stopPropagation();
      this.fileInput.click();
    });

    this.btnSelectFolder.addEventListener('click', (e) => {
      e.stopPropagation();
      this.folderInput.click();
    });

    this.dropzone.addEventListener('click', () => {
      this.fileInput.click();
    });

    // File Input Changes
    this.fileInput.addEventListener('change', (e) => {
      this.handleFileList(e.target.files);
      this.fileInput.value = '';
    });

    this.folderInput.addEventListener('change', (e) => {
      this.handleFileList(e.target.files);
      this.folderInput.value = '';
    });

    // Drag & Drop
    ['dragenter', 'dragover'].forEach(name => {
      this.dropzone.addEventListener(name, (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.dropzone.classList.add('drag-over');
      });
    });

    ['dragleave', 'drop'].forEach(name => {
      this.dropzone.addEventListener(name, (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.dropzone.classList.remove('drag-over');
      });
    });

    this.dropzone.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files.length > 0) {
        this.handleFileList(e.dataTransfer.files);
      }
    });

    // Global drag prevent
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => e.preventDefault());

    // Queue Action Buttons
    this.btnProcessAll.addEventListener('click', () => this.processAllQueue());
    this.btnDownloadAll.addEventListener('click', () => this.downloadAllProcessed());
    this.btnClearQueue.addEventListener('click', () => this.clearQueue());

    // Difficulty Tabs
    this.diffTabs.querySelectorAll('.diff-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.diffTabs.querySelectorAll('.diff-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this.currentDifficulty = tab.dataset.diff;
        this.updateVisualizerSection();
      });
    });

    // Instrument Select
    this.instrumentSelect.addEventListener('change', (e) => {
      this.currentInstrument = e.target.value;
      this.updateVisualizerSection();
    });

    // Playback Controls
    this.btnPlayPause.addEventListener('click', () => {
      this.visualizer.togglePlay();
      this.updatePlayPauseIcon();
    });

    this.timelineSlider.addEventListener('input', (e) => {
      const maxDur = this.visualizer.parsedChart?.stats?.totalDurationSeconds || 1;
      const targetSec = (parseFloat(e.target.value) / 100) * maxDur;
      this.visualizer.seek(targetSec);
      this.timeDisplay.textContent = `${this.formatTime(targetSec)} / ${this.formatTime(maxDur)}`;
    });
  }

  updatePlayPauseIcon() {
    if (this.visualizer.isPlaying) {
      this.playIcon.style.display = 'none';
      this.pauseIcon.style.display = 'block';
    } else {
      this.playIcon.style.display = 'block';
      this.pauseIcon.style.display = 'none';
    }
  }

  handleFileList(fileList) {
    if (!fileList || fileList.length === 0) return;

    for (const file of fileList) {
      const name = file.name;
      const lower = name.toLowerCase();

      // Check supported formats (.zip, .sng, .chart, .mid, .midi, .rb3con, .con, .live, .pirs)
      if (
        lower.endsWith('.zip') ||
        lower.endsWith('.sng') ||
        lower.endsWith('.chart') ||
        lower.endsWith('.mid') ||
        lower.endsWith('.midi') ||
        lower.endsWith('.rb3con') ||
        lower.endsWith('.con') ||
        lower.endsWith('.live') ||
        lower.endsWith('.pirs')
      ) {
        const item = {
          id: `song_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
          file,
          name,
          size: file.size,
          status: 'pending', // 'pending' | 'processing' | 'done' | 'error'
          errorMsg: null,
          processedData: null
        };
        this.queue.push(item);
      }
    }

    this.renderQueue();
    this.btnProcessAll.disabled = this.queue.length === 0;

    // Auto-process if only 1 item added and queue was empty
    if (this.queue.length === 1 && this.queue[0].status === 'pending') {
      this.processQueueItem(this.queue[0]);
    }
  }

  renderQueue() {
    const count = this.queue.length;
    const countKey = count === 1 ? 'queue.songsCount' : 'queue.songsCountPlural';
    this.queueCounter.textContent = I18n.t(countKey, { n: count });

    if (this.queue.length === 0) {
      this.queueList.innerHTML = `
        <div class="queue-empty-state">
          <p>${I18n.t('queue.empty')}</p>
        </div>
      `;
      this.btnProcessAll.disabled = true;
      this.btnDownloadAll.disabled = true;
      return;
    }

    const hasDone = this.queue.some(i => i.status === 'done');
    this.btnDownloadAll.disabled = !hasDone;

    this.queueList.innerHTML = this.queue.map(item => {
      const isActive = this.activeItem && this.activeItem.id === item.id;
      const sizeStr = this.formatFileSize(item.size);

      let statusBadge = `<span class="status-badge pending">${I18n.t('status.pending')}</span>`;
      if (item.status === 'processing') {
        statusBadge = `<span class="status-badge processing">${I18n.t('status.processing')}</span>`;
      } else if (item.status === 'done') {
        statusBadge = `<span class="status-badge done">${I18n.t('status.done')}</span>`;
      } else if (item.status === 'error') {
        statusBadge = `<span class="status-badge error">${I18n.t('status.error', { msg: item.errorMsg || 'Failed' })}</span>`;
      }

      return `
        <div class="queue-item ${isActive ? 'active' : ''}" data-id="${item.id}">
          <div class="queue-item-info">
            <div class="queue-item-title" title="${item.name}">${item.name}</div>
            <div class="queue-item-meta">
              <span>${sizeStr}</span>
              <span>•</span>
              ${statusBadge}
            </div>
          </div>
          <div class="queue-actions">
            ${item.status === 'done' ? `
              <button class="btn-icon btn-inspect" data-id="${item.id}" title="${I18n.t('tooltip.inspect')}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                  <circle cx="12" cy="12" r="3"></circle>
                </svg>
              </button>
              <button class="btn-icon btn-download" data-id="${item.id}" title="${I18n.t('tooltip.download')}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="7 10 12 15 17 10"></polyline>
                  <line x1="12" y1="15" x2="12" y2="3"></line>
                </svg>
              </button>
            ` : ''}
            <button class="btn-icon btn-remove" data-id="${item.id}" title="${I18n.t('tooltip.remove')}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
        </div>
      `;
    }).join('');

    // Attach Item Click Handlers
    this.queueList.querySelectorAll('.queue-item').forEach(el => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('.btn-icon')) return;
        const id = el.dataset.id;
        const item = this.queue.find(i => i.id === id);
        if (item && item.processedData) {
          this.inspectItem(item);
        }
      });
    });

    this.queueList.querySelectorAll('.btn-inspect').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        const item = this.queue.find(i => i.id === id);
        if (item) this.inspectItem(item);
      });
    });

    this.queueList.querySelectorAll('.btn-download').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        const item = this.queue.find(i => i.id === id);
        if (item && item.processedData) {
          this.downloadItem(item);
        }
      });
    });

    this.queueList.querySelectorAll('.btn-remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        this.queue = this.queue.filter(i => i.id !== id);
        this.renderQueue();
      });
    });
  }

  async processQueueItem(item) {
    if (item.status === 'processing' || item.status === 'done') return;

    item.status = 'processing';
    this.renderQueue();

    const options = {
      forceReplace: this.chkForceReplace.checked
    };
    const lowerName = item.name.toLowerCase();

    try {
      let result;
      if (lowerName.endsWith('.sng')) {
        result = await SngHandler.processSngFile(item.file, options);
      } else if (lowerName.endsWith('.zip')) {
        result = await ZipHandler.processZipFile(item.file, options);
      } else if (
        lowerName.endsWith('.rb3con') ||
        lowerName.endsWith('.con') ||
        lowerName.endsWith('.live') ||
        lowerName.endsWith('.pirs')
      ) {
        result = await Rb3ConHandler.processRb3ConFile(item.file, options);
      } else {
        result = await ZipHandler.processSingleFile(item.file, options);
      }

      item.status = 'done';
      item.processedData = result;
      this.inspectItem(item);
    } catch (err) {
      console.error(`Error processing ${item.name}:`, err);
      item.status = 'error';
      item.errorMsg = err.message || 'Processing failed';
    }

    this.renderQueue();
  }

  async processAllQueue() {
    const pendingItems = this.queue.filter(i => i.status === 'pending');
    for (const item of pendingItems) {
      await this.processQueueItem(item);
    }
  }

  updateInstrumentSelectOptions(instruments = null) {
    const available = instruments || this.visualizer?.parsedChart?.stats?.instrumentsFound || ['Single'];
    this.instrumentSelect.innerHTML = available.map(inst => {
      const label = I18n.t(`inst.${inst}`) || inst;
      return `<option value="${inst}">${label}</option>`;
    }).join('');

    if (available.includes(this.currentInstrument)) {
      this.instrumentSelect.value = this.currentInstrument;
    } else {
      this.currentInstrument = available[0] || 'Single';
      this.instrumentSelect.value = this.currentInstrument;
    }
  }

  inspectItem(item) {
    this.activeItem = item;
    const songInfo = item.processedData.songInfo;
    const songName = songInfo.song.name || item.name;
    const artist = songInfo.song.artist || 'Unknown';

    this.inspectingTitle.textContent = `${artist} - ${songName}`;

    const instruments = songInfo.stats.instrumentsFound || ['Single'];
    this.updateInstrumentSelectOptions(instruments);

    // Load chart into visualizer
    const targetSection = `${this.currentDifficulty}${this.currentInstrument}`;
    this.visualizer.loadChart(songInfo, targetSection);

    this.updateStatsDisplay(songInfo, targetSection);
    this.renderQueue();
  }

  updateVisualizerSection() {
    if (!this.visualizer || !this.visualizer.parsedChart) return;
    const targetSection = `${this.currentDifficulty}${this.currentInstrument}`;
    this.visualizer.setSection(targetSection);
    this.updateStatsDisplay(this.visualizer.parsedChart, targetSection);
  }

  updateStatsDisplay(songInfo, sectionKey) {
    const sec = songInfo.sections[sectionKey];
    const totalNotes = sec ? sec.notes.length : (songInfo.stats.totalNotes[sectionKey] || 0);
    const chords = songInfo.stats.chords[sectionKey] || 0;
    const bpm = songInfo.syncTrack.find(s => s.type === 'B')?.value || 120;
    const res = songInfo.song.resolution || 192;

    this.statNotes.textContent = totalNotes;
    this.statChords.textContent = chords;
    this.statBpm.textContent = Math.round(bpm);
    this.statRes.textContent = res;
  }

  downloadItem(item) {
    if (!item.processedData || !item.processedData.outputBlob) return;
    const blob = item.processedData.outputBlob;
    let fileName = item.processedData.outputName || item.name;

    if (!item.processedData.outputName) {
      if (item.name.toLowerCase().endsWith('.zip')) {
        fileName = item.name.replace(/\.zip$/i, '_fixed.zip');
      } else if (item.name.toLowerCase().endsWith('.sng')) {
        fileName = item.name.replace(/\.sng$/i, '_fixed.sng');
      } else if (item.name.toLowerCase().match(/\.(rb3con|con|live|pirs)$/i)) {
        fileName = item.name.replace(/\.(rb3con|con|live|pirs)$/i, '_CloneHero.zip');
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async downloadAllProcessed() {
    const doneItems = this.queue.filter(i => i.status === 'done' && i.processedData);
    if (doneItems.length === 0) return;

    if (doneItems.length === 1) {
      this.downloadItem(doneItems[0]);
      return;
    }

    // Bundle all into a single master ZIP
    const JSZip = window.JSZip;
    const masterZip = new JSZip();

    for (const item of doneItems) {
      if (item.processedData.isChartOnly) {
        masterZip.file(item.name, item.processedData.chartText);
      } else if (item.name.toLowerCase().endsWith('.sng')) {
        masterZip.file(item.name.replace(/\.sng$/i, '_fixed.sng'), item.processedData.outputBlob);
      } else if (item.processedData.outputName) {
        masterZip.file(item.processedData.outputName, item.processedData.outputBlob);
      } else {
        masterZip.file(item.name.replace(/\.zip$/i, '_fixed.zip'), item.processedData.outputBlob);
      }
    }

    const masterBlob = await masterZip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(masterBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CloneHero_Fixed_Songs_Batch.zip';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  clearQueue() {
    this.queue = [];
    this.activeItem = null;
    this.renderQueue();
  }

  loadDemoChart() {
    // Generate an exciting demo chart to showcase the visualizer right away!
    const res = 192;
    let demoChart = `[Song]
{
  Name = "Through the Fire and Flames (Demo Sample)"
  Artist = "DragonForce"
  Charter = "Clone Hero Tools"
  Resolution = ${res}
  Offset = 0
  Player2 = bass
  Difficulty = 0
  PreviewStart = 0
  PreviewEnd = 0
  Genre = "power metal"
  MediaType = "cd"
}
[SyncTrack]
{
  0 = TS 4
  0 = B 200000
}
[Events]
{
  0 = E "section Intro"
}
[ExpertSingle]
{
`;
    // Create an intense galloping intro with chords, tap notes, and hopos
    for (let i = 0; i < 64; i++) {
      const tick = i * 48; // 16th notes at 200 BPM
      const lane = i % 5;
      demoChart += `  ${tick} = N ${lane} 0\n`;
      if (i % 8 === 0) {
        demoChart += `  ${tick} = N ${(lane + 1) % 5} 0\n`; // Chord
      }
    }
    demoChart += `}\n`;

    // Process downchart
    const result = DownchartEngine.processChart(demoChart);
    const fullChart = ChartParser.parse(result.chartText);
    this.visualizer.loadChart(fullChart, 'ExpertSingle');
    this.inspectingTitle.textContent = 'DragonForce - Demo Sample';
    this.updateStatsDisplay(fullChart, 'ExpertSingle');
  }

  formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  formatFileSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}

// Bootstrap on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  window.app = new AppController();
});

export { SngHandler, Rb3ConHandler, DtaParser };
