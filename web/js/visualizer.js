/**
 * Clone Hero Chart Fix — Interactive Highway / Fretboard Visualizer
 * Renders notes, sustains, chords, HOPOs, and Open notes on an animated canvas highway.
 */

import { I18n } from './i18n.js';

export class ChartVisualizer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.parsedChart = null;
    this.currentSectionKey = null;
    this.currentTime = 0; // seconds
    this.isPlaying = false;
    this.playbackSpeed = 1.0;
    this.noteSpeed = 600; // pixels per second on highway
    this.lastFrameTime = 0;
    this.animationFrameId = null;

    // Fret Colors (Clone Hero Standard Neon Palette)
    this.fretColors = {
      0: { base: '#00e676', glow: 'rgba(0, 230, 118, 0.4)', text: 'Green' },
      1: { base: '#ff1744', glow: 'rgba(255, 23, 68, 0.4)', text: 'Red' },
      2: { base: '#ffea00', glow: 'rgba(255, 234, 0, 0.4)', text: 'Yellow' },
      3: { base: '#2979ff', glow: 'rgba(41, 121, 255, 0.4)', text: 'Blue' },
      4: { base: '#ff9100', glow: 'rgba(255, 145, 0, 0.4)', text: 'Orange' },
      7: { base: '#e040fb', glow: 'rgba(224, 64, 251, 0.4)', text: 'Open' }
    };

    this._setupResize();
  }

  _setupResize() {
    const resize = () => {
      const rect = this.canvas.getBoundingClientRect();
      this.canvas.width = rect.width * (window.devicePixelRatio || 1);
      this.canvas.height = rect.height * (window.devicePixelRatio || 1);
      this.ctx.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);
      this.draw();
    };

    window.addEventListener('resize', resize);
    setTimeout(resize, 50);
  }

  loadChart(parsedChart, preferredSection = null) {
    this.parsedChart = parsedChart;
    this.currentTime = 0;
    this.isPlaying = false;

    const sections = Object.keys(parsedChart.sections);
    if (sections.length > 0) {
      this.currentSectionKey = preferredSection && sections.includes(preferredSection)
        ? preferredSection
        : sections.find(s => s.startsWith('Expert')) || sections[0];
    } else {
      this.currentSectionKey = null;
    }

    this.draw();
  }

  setSection(sectionKey) {
    if (this.parsedChart && this.parsedChart.sections[sectionKey]) {
      this.currentSectionKey = sectionKey;
      this.draw();
    }
  }

  seek(seconds) {
    this.currentTime = Math.max(0, seconds);
    this.draw();
  }

  play() {
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.lastFrameTime = performance.now();
    this._loop();
  }

  pause() {
    this.isPlaying = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  togglePlay() {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  setPlaybackSpeed(speed) {
    this.playbackSpeed = speed;
  }

  setNoteSpeed(speed) {
    this.noteSpeed = speed;
    this.draw();
  }

  _loop() {
    if (!this.isPlaying) return;

    const now = performance.now();
    const dt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;

    this.currentTime += dt * this.playbackSpeed;

    const maxDuration = this.parsedChart?.stats?.totalDurationSeconds || 300;
    if (this.currentTime > maxDuration + 2) {
      this.currentTime = 0;
    }

    this.draw();

    if (this.onTimeUpdate) {
      this.onTimeUpdate(this.currentTime);
    }

    this.animationFrameId = requestAnimationFrame(() => this._loop());
  }

  draw() {
    const width = this.canvas.width / (window.devicePixelRatio || 1);
    const height = this.canvas.height / (window.devicePixelRatio || 1);
    const ctx = this.ctx;

    ctx.clearRect(0, 0, width, height);

    // Background gradient (fretboard highway)
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#0a0d14');
    bgGrad.addColorStop(0.5, '#10141f');
    bgGrad.addColorStop(1, '#080a0f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    if (!this.parsedChart || !this.currentSectionKey) {
      this._drawEmptyState(ctx, width, height);
      return;
    }

    const section = this.parsedChart.sections[this.currentSectionKey];
    if (!section) return;

    // Highway Geometry
    const hitLineY = height - 90;
    const highwayWidth = Math.min(width * 0.85, 460);
    const highwayLeft = (width - highwayWidth) / 2;
    const laneWidth = highwayWidth / 5;

    this._drawHighwayLanes(ctx, highwayLeft, highwayWidth, laneWidth, height, hitLineY);
    this._drawBeats(ctx, highwayLeft, highwayWidth, hitLineY, height);
    this._drawNotes(ctx, section, highwayLeft, laneWidth, hitLineY, height);
    this._drawHitBar(ctx, highwayLeft, highwayWidth, laneWidth, hitLineY);
  }

  _drawEmptyState(ctx, width, height) {
    ctx.save();
    ctx.fillStyle = '#4a5568';
    ctx.font = '15px "Inter", -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(I18n.t('inspector.emptyHighway'), width / 2, height / 2);
    ctx.restore();
  }

  _drawHighwayLanes(ctx, left, width, laneWidth, height, hitLineY) {
    ctx.save();

    // Highway surface with glow border
    ctx.fillStyle = 'rgba(15, 20, 32, 0.85)';
    ctx.fillRect(left, 0, width, height);

    // Left and right side rails (neon glow)
    const railGrad = ctx.createLinearGradient(0, 0, 0, height);
    railGrad.addColorStop(0, 'rgba(0, 229, 255, 0.2)');
    railGrad.addColorStop(1, 'rgba(0, 229, 255, 0.9)');

    ctx.strokeStyle = railGrad;
    ctx.lineWidth = 3;
    ctx.strokeRect(left, 0, width, height);

    // Inner lane divider lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < 5; i++) {
      const x = left + i * laneWidth;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawBeats(ctx, left, width, hitLineY, height) {
    if (!this.parsedChart || !this.parsedChart.syncTrack) return;

    const res = this.parsedChart.song.resolution || 192;
    const bpm = this.parsedChart.syncTrack.find(s => s.type === 'B')?.value || 120;
    const secPerBeat = 60 / bpm;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 1;

    // Draw beat lines visible on screen
    const visibleTimeSpan = hitLineY / this.noteSpeed;
    const startBeat = Math.floor((this.currentTime - 0.2) / secPerBeat);
    const endBeat = Math.ceil((this.currentTime + visibleTimeSpan + 0.5) / secPerBeat);

    for (let b = startBeat; b <= endBeat; b++) {
      const beatTime = b * secPerBeat;
      const dy = (beatTime - this.currentTime) * this.noteSpeed;
      const y = hitLineY - dy;

      if (y >= 0 && y <= height) {
        ctx.strokeStyle = b % 4 === 0 ? 'rgba(255, 255, 255, 0.35)' : 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = b % 4 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(left + width, y);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  _drawNotes(ctx, section, left, laneWidth, hitLineY, height) {
    const notes = section.notes || [];
    const visibleTimeSpan = (hitLineY + 200) / this.noteSpeed;
    const minTime = this.currentTime - 1.0;
    const maxTime = this.currentTime + visibleTimeSpan;

    // Filter visible notes
    const visibleNotes = notes.filter(n => {
      const noteEnd = n.timeSeconds + (n.lengthSeconds || 0);
      return noteEnd >= minTime && n.timeSeconds <= maxTime;
    });

    ctx.save();

    // 1. Draw Sustains
    for (const note of visibleNotes) {
      if (note.lengthSeconds > 0.05) {
        this._drawSustain(ctx, note, left, laneWidth, hitLineY);
      }
    }

    // 2. Draw Note Gems
    for (const note of visibleNotes) {
      this._drawGem(ctx, note, left, laneWidth, hitLineY);
    }

    ctx.restore();
  }

  _drawSustain(ctx, note, left, laneWidth, hitLineY) {
    const colorInfo = this.fretColors[note.lane] || this.fretColors[0];
    const startY = hitLineY - (note.timeSeconds - this.currentTime) * this.noteSpeed;
    const endY = hitLineY - ((note.timeSeconds + note.lengthSeconds) - this.currentTime) * this.noteSpeed;

    if (note.lane === 7) {
      // Open note sustain: wide rectangle
      ctx.fillStyle = 'rgba(224, 64, 251, 0.35)';
      ctx.fillRect(left + 10, endY, (laneWidth * 5) - 20, startY - endY);
      return;
    }

    const x = left + note.lane * laneWidth + laneWidth / 2;
    const sustainWidth = 10;

    // Tail glow
    ctx.fillStyle = colorInfo.glow;
    ctx.fillRect(x - sustainWidth / 2 - 2, endY, sustainWidth + 4, startY - endY);

    // Inner bright beam
    ctx.fillStyle = colorInfo.base;
    ctx.fillRect(x - sustainWidth / 2, endY, sustainWidth, startY - endY);
  }

  _drawGem(ctx, note, left, laneWidth, hitLineY) {
    const colorInfo = this.fretColors[note.lane] || this.fretColors[0];
    const y = hitLineY - (note.timeSeconds - this.currentTime) * this.noteSpeed;

    if (note.lane === 7) {
      // Open Note (Horizontal Purple Bar across all lanes)
      ctx.save();
      ctx.shadowColor = '#e040fb';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#e040fb';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(left + 8, y - 8, (laneWidth * 5) - 16, 16, 8);
      } else {
        ctx.rect(left + 8, y - 8, (laneWidth * 5) - 16, 16);
      }
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(left + 16, y - 3, (laneWidth * 5) - 32, 6, 3);
      } else {
        ctx.rect(left + 16, y - 3, (laneWidth * 5) - 32, 6);
      }
      ctx.fill();
      ctx.restore();
      return;
    }

    const x = left + note.lane * laneWidth + laneWidth / 2;
    const radius = Math.min(laneWidth * 0.38, 22);

    ctx.save();
    // Glowing shadow
    ctx.shadowColor = colorInfo.base;
    ctx.shadowBlur = 14;

    // Outer colored ring
    ctx.fillStyle = colorInfo.base;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Inner dark circle
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#11141c';
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.65, 0, Math.PI * 2);
    ctx.fill();

    // Center jewel highlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y - radius * 0.2, radius * 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawHitBar(ctx, left, width, laneWidth, hitLineY) {
    ctx.save();

    // Hitline glowing bar
    const barGrad = ctx.createLinearGradient(left, 0, left + width, 0);
    barGrad.addColorStop(0, 'rgba(0, 229, 255, 0.4)');
    barGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.9)');
    barGrad.addColorStop(1, 'rgba(0, 229, 255, 0.4)');

    ctx.strokeStyle = barGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(left - 4, hitLineY);
    ctx.lineTo(left + width + 4, hitLineY);
    ctx.stroke();

    // Fret target circles
    for (let lane = 0; lane < 5; lane++) {
      const x = left + lane * laneWidth + laneWidth / 2;
      const color = this.fretColors[lane].base;
      const radius = Math.min(laneWidth * 0.38, 22);

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, hitLineY, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.beginPath();
      ctx.arc(x, hitLineY, radius * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
