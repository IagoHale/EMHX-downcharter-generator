/**
 * Clone Hero Chart Fix — Main Application Controller
 * Orchestrates one-file processing, downcharting, UI events, and visualization.
 */

import { ZipHandler } from './zip-handler.js';
import { SngHandler } from './sng-handler.js';
import { Rb3ConHandler } from './rb3con-handler.js';
import { DtaParser } from './dta-parser.js';
import { ChartVisualizer } from './visualizer.js';
import { I18n } from './i18n.js';

export class AppController {
  constructor() {
    this.queue = [];
    this.activeItem = null;
    this.visualizer = null;
    this.expertVisualizer = null;
    this.currentDifficulty = 'Medium';
    this.currentInstrument = 'Single';

    this.initElements();
    this.initI18n();
    this.initVisualizer();
    this.bindEvents();
    this.renderQueue();
    this.resetInspector();
  }

  initElements() {
    this.dropzone = document.getElementById('dropzone');
    this.fileInput = document.getElementById('fileInput');
    this.btnSelectFile = document.getElementById('btnSelectFile');
    this.btnChangeFile = document.getElementById('btnChangeFile');
    this.selectedFileOverlay = document.getElementById('selectedFileOverlay');
    this.selectedFileName = document.getElementById('selectedFileName');

    this.queueList = document.getElementById('queueList');
    this.queueCounter = document.getElementById('queueCounter');
    this.btnProcessFile = document.getElementById('btnProcessFile');
    this.btnClearQueue = document.getElementById('btnClearQueue');
    this.conversionProgress = document.getElementById('conversionProgress');

    this.highwayCanvas = document.getElementById('highwayCanvas');
    this.expertHighwayCanvas = document.getElementById('expertHighwayCanvas');
    this.selectedDifficultyLabel = document.getElementById('selectedDifficultyLabel');
    this.inspectorPanel = document.getElementById('inspectorPanel');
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
    this.chkSlowerMedium = document.getElementById('chkSlowerMedium');

    this.btnEmhxHelp = document.getElementById('btnEmhxHelp');
    this.btnCloseEmhxHelp = document.getElementById('btnCloseEmhxHelp');
    this.emhxHelpDialog = document.getElementById('emhxHelpDialog');
  }

  initI18n() {
    I18n.applyTranslations();
    I18n.onLanguageChange = () => {
      this.renderQueue();
      if (this.activeItem && this.activeItem.processedData) {
        const songInfo = this.activeItem.processedData.songInfo;
        this.updateInstrumentSelectOptions(songInfo.stats.instrumentsFound || ['Single']);
        this.updateStatsDisplay(songInfo, `${this.currentDifficulty}${this.currentInstrument}`);
      } else {
        this.updateInstrumentSelectOptions();
      }
      this.updatePlaybackAvailability();
      this.updateComparisonLabels();
      this.visualizer.draw();
      this.expertVisualizer.draw();
    };

    document.querySelectorAll('.lang-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        I18n.setLanguage(btn.dataset.lang);
      });
    });
  }

  initVisualizer() {
    this.visualizer = new ChartVisualizer(this.highwayCanvas);
    this.expertVisualizer = new ChartVisualizer(this.expertHighwayCanvas);
    this.visualizer.onTimeUpdate = (timeSec) => {
      this.syncExpertVisualizer(timeSec);
      this.updatePlaybackDisplay(timeSec);
    };
    this.visualizer.onDurationChange = () => this.updatePlaybackDisplay();
    this.visualizer.onPlaybackStateChange = () => {
      this.syncExpertVisualizer();
      this.updatePlayPauseIcon();
    };
    this.updateComparisonLabels();
  }

  bindEvents() {
    this.btnEmhxHelp.addEventListener('click', () => {
      this.emhxHelpDialog.showModal();
    });

    this.btnCloseEmhxHelp.addEventListener('click', () => {
      this.emhxHelpDialog.close();
    });

    this.emhxHelpDialog.addEventListener('click', (event) => {
      if (event.target === this.emhxHelpDialog) this.emhxHelpDialog.close();
    });

    this.emhxHelpDialog.addEventListener('close', () => {
      this.btnEmhxHelp.focus();
    });

    // Dropzone Click
    this.btnSelectFile.addEventListener('click', (e) => {
      e.stopPropagation();
      this.fileInput.click();
    });

    this.selectedFileOverlay.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    this.btnChangeFile.addEventListener('click', () => {
      this.fileInput.click();
    });

    this.dropzone.addEventListener('click', () => {
      this.fileInput.click();
    });

    // File Input Changes
    this.fileInput.addEventListener('change', (e) => {
      this.handleFileList(e.target.files);
      this.fileInput.value = '';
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

    // Current file actions
    this.btnProcessFile.addEventListener('click', () => this.processCurrentFile());
    this.btnClearQueue.addEventListener('click', () => this.clearQueue());

    // Difficulty Tabs
    this.diffTabs.querySelectorAll('.diff-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        this.setComparisonDifficulty(tab.dataset.diff);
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
      const maxDur = this.visualizer.getDuration();
      const targetSec = (parseFloat(e.target.value) / 100) * maxDur;
      this.visualizer.seek(targetSec);
      this.syncExpertVisualizer(targetSec);
      this.updatePlaybackDisplay(targetSec);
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

  updatePlaybackDisplay(timeSec = this.visualizer.currentTime) {
    const maxDur = this.visualizer.getDuration();
    this.timelineSlider.value = maxDur > 0 ? (timeSec / maxDur) * 100 : 0;
    this.timeDisplay.textContent = `${this.formatTime(timeSec)} / ${this.formatTime(maxDur)}`;
  }

  syncExpertVisualizer(timeSec = this.visualizer.currentTime) {
    if (!this.expertVisualizer) return;
    this.expertVisualizer.currentTime = timeSec;
    this.expertVisualizer.isPlaying = this.visualizer.isPlaying;
    this.expertVisualizer.draw();
  }

  updateComparisonLabels() {
    if (!this.selectedDifficultyLabel) return;
    this.selectedDifficultyLabel.textContent = I18n.t(`diff.${this.currentDifficulty.toLowerCase()}`);
  }

  setComparisonDifficulty(difficulty, updateVisualizer = true) {
    const allowedDifficulties = ['Hard', 'Medium', 'Easy'];
    this.currentDifficulty = allowedDifficulties.includes(difficulty) ? difficulty : 'Medium';
    this.diffTabs.querySelectorAll('.diff-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.diff === this.currentDifficulty);
    });
    this.updateComparisonLabels();
    if (updateVisualizer && this.visualizer?.parsedChart) {
      this.updateVisualizerSection();
    }
  }

  updatePlaybackAvailability() {
    const label = I18n.t(this.visualizer.hasAudio()
      ? 'inspector.playWithAudio'
      : 'inspector.playChartOnly');
    this.btnPlayPause.title = label;
    this.btnPlayPause.setAttribute('aria-label', label);
  }

  handleFileList(fileList) {
    if (!fileList || fileList.length === 0) return;

    let nextItem = null;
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
        nextItem = {
          id: `song_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
          file,
          name,
          size: file.size,
          status: 'pending', // 'pending' | 'processing' | 'done' | 'error'
          errorMsg: null,
          processedData: null
        };
        break;
      }
    }

    if (!nextItem) return;

    // The product intentionally supports one song at a time. A new selection
    // replaces the previous file instead of accumulating a batch queue.
    this.queue = [nextItem];
    this.activeItem = null;
    this.resetInspector();
    this.inspectingTitle.textContent = nextItem.name;

    this.renderQueue();
    this.btnProcessFile.disabled = false;
  }

  renderQueue() {
    const count = this.queue.length;
    this.queueCounter.textContent = I18n.t(count === 1 ? 'file.oneFile' : 'file.noFile');

    if (this.queue.length === 0) {
      this.queueList.innerHTML = '';
      this.btnProcessFile.disabled = true;
      this.btnClearQueue.disabled = true;
      this.conversionProgress.hidden = true;
      this.selectedFileOverlay.hidden = true;
      this.dropzone.classList.remove('has-file');
      this.dropzone.classList.remove('is-processing');
      return;
    }

    const currentItem = this.queue[0];
    this.btnProcessFile.disabled = currentItem.status === 'processing' || currentItem.status === 'done';
    this.btnClearQueue.disabled = currentItem.status === 'processing';
    this.conversionProgress.hidden = currentItem.status !== 'processing';
    this.selectedFileName.textContent = currentItem.name;
    this.selectedFileOverlay.hidden = false;
    this.dropzone.classList.add('has-file');
    this.dropzone.classList.toggle('is-processing', currentItem.status === 'processing');

    this.queueList.innerHTML = this.queue.map(item => {
      const isActive = this.activeItem && this.activeItem.id === item.id;
      const sizeStr = this.formatFileSize(item.size);
      const safeName = this.escapeHtml(item.name);

      let statusBadge = `<span class="status-badge pending">${I18n.t('status.pending')}</span>`;
      if (item.status === 'processing') {
        statusBadge = `<span class="status-badge processing">${I18n.t('status.processing')}</span>`;
      } else if (item.status === 'done') {
        statusBadge = `<span class="status-badge done">${I18n.t('status.done')}</span>`;
      } else if (item.status === 'error') {
        statusBadge = `<span class="status-badge error">${I18n.t('status.error', { msg: this.escapeHtml(item.errorMsg || 'Failed') })}</span>`;
      }

      return `
        <div class="queue-item ${isActive ? 'active' : ''}" data-id="${item.id}">
          <div class="queue-item-info">
            <div class="queue-item-title" title="${safeName}">${safeName}</div>
            <div class="queue-item-meta">
              <span>${sizeStr}</span>
              <span>•</span>
              ${statusBadge}
            </div>
          </div>
          <div class="queue-actions">
            ${item.status === 'done' ? `
              <button class="btn-primary btn-download" data-id="${item.id}">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="7 10 12 15 17 10"></polyline>
                  <line x1="12" y1="15" x2="12" y2="3"></line>
                </svg>
                <span>${I18n.t('btn.download')}</span>
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    // Attach Item Click Handlers
    this.queueList.querySelectorAll('.queue-item').forEach(el => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        const id = el.dataset.id;
        const item = this.queue.find(i => i.id === id);
        if (item && item.processedData) {
          this.inspectItem(item);
        }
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

  }

  async processQueueItem(item) {
    if (item.status === 'processing' || item.status === 'done') return;

    item.status = 'processing';
    this.renderQueue();

    const options = {
      forceReplace: this.chkForceReplace.checked,
      slowerMedium: this.chkSlowerMedium.checked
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

      if (this.queue[0]?.id !== item.id) return;

      item.status = 'done';
      item.processedData = result;
      this.inspectItem(item);
    } catch (err) {
      if (this.queue[0]?.id !== item.id) return;
      console.error(`Error processing ${item.name}:`, err);
      item.status = 'error';
      item.errorMsg = err.message || 'Processing failed';
    }

    this.renderQueue();
  }

  async processCurrentFile() {
    const item = this.queue[0];
    if (!item || item.status === 'processing' || item.status === 'done') return;
    await this.processQueueItem(item);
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
    this.setInspectorEnabled(true);
    const songInfo = item.processedData.songInfo;
    const songName = songInfo.song.name || item.name;
    const artist = songInfo.song.artist || 'Unknown';

    this.inspectingTitle.textContent = `${artist} - ${songName}`;

    const instruments = songInfo.stats.instrumentsFound || ['Single'];
    this.updateInstrumentSelectOptions(instruments);

    // Expert remains fixed above while the selected generated difficulty is
    // shown below. The lower visualizer owns audio and the shared clock.
    const expertSection = `Expert${this.currentInstrument}`;
    const targetSection = `${this.currentDifficulty}${this.currentInstrument}`;
    this.expertVisualizer.loadChart(songInfo, expertSection);
    this.visualizer.loadChart(songInfo, targetSection);
    this.visualizer.loadAudio(item.processedData.audioBlobs || item.processedData.audioBlob);
    this.syncExpertVisualizer(0);
    this.updateComparisonLabels();
    this.updatePlaybackAvailability();
    this.updatePlaybackDisplay(0);

    this.updateStatsDisplay(songInfo, targetSection);
    this.renderQueue();
  }

  updateVisualizerSection() {
    if (!this.visualizer || !this.visualizer.parsedChart) return;
    const expertSection = `Expert${this.currentInstrument}`;
    const targetSection = `${this.currentDifficulty}${this.currentInstrument}`;
    this.expertVisualizer.setSection(expertSection);
    this.visualizer.setSection(targetSection);
    this.syncExpertVisualizer();
    this.updateComparisonLabels();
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

  clearQueue() {
    this.queue = [];
    this.activeItem = null;
    this.visualizer.pause();
    this.updatePlayPauseIcon();
    this.renderQueue();
    this.resetInspector();
  }

  resetInspector() {
    this.setComparisonDifficulty('Medium', false);
    this.visualizer.pause();
    this.visualizer.clearAudio();
    this.visualizer.parsedChart = null;
    this.visualizer.currentSectionKey = null;
    this.visualizer.currentTime = 0;
    this.expertVisualizer.pause();
    this.expertVisualizer.clearAudio();
    this.expertVisualizer.parsedChart = null;
    this.expertVisualizer.currentSectionKey = null;
    this.expertVisualizer.currentTime = 0;
    this.inspectingTitle.textContent = '';
    this.timelineSlider.value = 0;
    this.timeDisplay.textContent = '0:00 / 0:00';
    this.statNotes.textContent = '0';
    this.statChords.textContent = '0';
    this.statBpm.textContent = '—';
    this.statRes.textContent = '—';
    this.updateInstrumentSelectOptions(['Single']);
    this.updateComparisonLabels();
    this.updatePlaybackAvailability();
    this.setInspectorEnabled(false);
    this.visualizer.draw();
    this.expertVisualizer.draw();
  }

  setInspectorEnabled(enabled) {
    this.inspectorPanel.classList.toggle('is-empty', !enabled);
    this.diffTabs.querySelectorAll('.diff-tab').forEach(tab => {
      tab.disabled = !enabled;
    });
    this.instrumentSelect.disabled = !enabled;
    this.btnPlayPause.disabled = !enabled;
    this.timelineSlider.disabled = !enabled;
    if (enabled) {
      requestAnimationFrame(() => {
        this.visualizer.resize();
        this.expertVisualizer.resize();
      });
    }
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

  escapeHtml(value) {
    return String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }
}

// Bootstrap on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  window.app = new AppController();
});

export { SngHandler, Rb3ConHandler, DtaParser };
