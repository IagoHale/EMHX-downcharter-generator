/**
 * Clone Hero Chart Fix — Interactive Highway / Fretboard Visualizer
 * Renders notes, sustains, chords, HOPOs, and Open notes on an animated canvas highway.
 */

import { I18n } from './i18n.js';

export class ChartVisualizer {
  constructor(canvas) {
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
    this.audio = null;
    this.audioUrl = null;
    this.audioTracks = [];
    this.audioUrls = [];

    // Fret Colors (Clone Hero Standard Neon Palette)
    this.fretColors = {
      0: { base: '#00e676', glow: 'rgba(0, 230, 118, 0.4)' },
      1: { base: '#ff1744', glow: 'rgba(255, 23, 68, 0.4)' },
      2: { base: '#ffea00', glow: 'rgba(255, 234, 0, 0.4)' },
      3: { base: '#2979ff', glow: 'rgba(41, 121, 255, 0.4)' },
      4: { base: '#ff9100', glow: 'rgba(255, 145, 0, 0.4)' },
      7: { base: '#e040fb', glow: 'rgba(224, 64, 251, 0.4)' }
    };

    this._setupResize();
  }

  _setupResize() {
    window.addEventListener('resize', () => this.resize());
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    }
    setTimeout(() => this.resize(), 50);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const pixelRatio = window.devicePixelRatio || 1;
    const targetWidth = Math.round(rect.width * pixelRatio);
    const targetHeight = Math.round(rect.height * pixelRatio);
    if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
      this.canvas.width = targetWidth;
      this.canvas.height = targetHeight;
      this.ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    }
    this.draw();
  }

  loadChart(parsedChart, preferredSection = null) {
    this.pause();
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

  loadAudio(audioSource) {
    this.clearAudio();
    const audioBlobs = (Array.isArray(audioSource) ? audioSource : [audioSource]).filter(Boolean);
    if (audioBlobs.length === 0) return;

    this.audioUrls = audioBlobs.map(audioBlob => URL.createObjectURL(audioBlob));
    this.audioTracks = this.audioUrls.map(audioUrl => {
      const track = new Audio(audioUrl);
      track.preload = 'metadata';
      return track;
    });
    this.audio = this.audioTracks[0];
    this.audioUrl = this.audioUrls[0];
    this.audio.addEventListener('loadedmetadata', () => {
      this.seek(this.currentTime);
      if (this.onDurationChange) this.onDurationChange(this.getDuration());
    });
    this.audio.addEventListener('timeupdate', () => {
      if (!this.isPlaying) return;
      this.currentTime = this.audio.currentTime;
      this.draw();
      if (this.onTimeUpdate) this.onTimeUpdate(this.currentTime);
    });
    this.audio.addEventListener('ended', () => {
      this.isPlaying = false;
      this.currentTime = this.getDuration();
      this.audioTracks.forEach(track => track.pause());
      if (this.animationFrameId) {
        cancelAnimationFrame(this.animationFrameId);
        this.animationFrameId = null;
      }
      this.draw();
      if (this.onTimeUpdate) this.onTimeUpdate(this.currentTime);
      if (this.onPlaybackStateChange) this.onPlaybackStateChange(false);
    });
    this.audioTracks.forEach(track => track.load());
  }

  clearAudio() {
    this.audioTracks.forEach(track => {
      track.pause();
      track.removeAttribute('src');
    });
    this.audioUrls.forEach(audioUrl => URL.revokeObjectURL(audioUrl));
    this.audioTracks = [];
    this.audioUrls = [];
    this.audio = null;
    this.audioUrl = null;
  }

  hasAudio() {
    return this.audioTracks.length > 0;
  }

  getDuration() {
    const audioDuration = this.audio?.duration;
    if (Number.isFinite(audioDuration) && audioDuration > 0) return audioDuration;
    return this.parsedChart?.stats?.totalDurationSeconds || 1;
  }

  setSection(sectionKey) {
    if (this.parsedChart && this.parsedChart.sections[sectionKey]) {
      this.currentSectionKey = sectionKey;
      this.draw();
    }
  }

  seek(seconds) {
    this.currentTime = Math.min(this.getDuration(), Math.max(0, seconds));
    this.audioTracks.forEach(track => {
      try {
        track.currentTime = this.currentTime;
      } catch {}
    });
    this.draw();
  }

  play() {
    if (this.isPlaying) return;
    if (this.currentTime >= this.getDuration()) this.seek(0);
    this.isPlaying = true;
    this.lastFrameTime = performance.now();
    if (this.audio) {
      this.audioTracks.forEach(track => {
        try {
          track.currentTime = this.currentTime;
        } catch {}
        const playPromise = track.play();
        if (playPromise) {
          playPromise.catch(() => {
            if (track === this.audio) this.pause();
          });
        }
      });
    }
    if (this.onPlaybackStateChange) this.onPlaybackStateChange(true);
    this._loop();
  }

  pause() {
    this.isPlaying = false;
    if (this.audio) {
      if (Number.isFinite(this.audio.currentTime)) {
        this.currentTime = this.audio.currentTime;
      }
      this.audioTracks.forEach(track => track.pause());
    }
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    if (this.onPlaybackStateChange) this.onPlaybackStateChange(false);
  }

  togglePlay() {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  _loop() {
    if (!this.isPlaying) return;

    const now = performance.now();
    const dt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;

    if (this.audio) {
      this.currentTime = this.audio.currentTime;
      this.audioTracks.forEach(track => {
        if (
          track !== this.audio &&
          !track.paused &&
          Number.isFinite(track.currentTime) &&
          Math.abs(track.currentTime - this.currentTime) > 0.08
        ) {
          try {
            track.currentTime = this.currentTime;
          } catch {}
        }
      });
    } else {
      this.currentTime += dt * this.playbackSpeed;
      if (this.currentTime > this.getDuration() + 2) {
        this.currentTime = 0;
      }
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

    // Rotate the traditional vertical highway 90 degrees so time travels
    // horizontally from right to left while the five fret lanes stack vertically.
    const logicalWidth = height;
    const logicalHeight = width;
    const hitLineY = logicalHeight - 90;
    const highwayWidth = Math.max(160, logicalWidth - 36);
    const highwayLeft = (logicalWidth - highwayWidth) / 2;
    const laneWidth = highwayWidth / 5;

    ctx.save();
    ctx.translate(width, 0);
    ctx.rotate(Math.PI / 2);
    this._drawHighwayLanes(ctx, highwayLeft, highwayWidth, laneWidth, logicalHeight, hitLineY);
    this._drawBeats(ctx, highwayLeft, highwayWidth, hitLineY, logicalHeight);
    this._drawNotes(ctx, section, highwayLeft, laneWidth, hitLineY, logicalHeight);
    this._drawHitBar(ctx, highwayLeft, highwayWidth, laneWidth, hitLineY);
    this._drawHitEffects(ctx, section, highwayLeft, laneWidth, hitLineY);
    ctx.restore();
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
    // Notes and sustain tails stop at the hit line. The impact animation is
    // drawn later, outside this clip, so the gem looks consumed on contact.
    ctx.beginPath();
    ctx.rect(left, 0, laneWidth * 5, hitLineY);
    ctx.clip();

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
      ctx.restore();
      return;
    }

    const x = left + note.lane * laneWidth + laneWidth / 2;
    const radius = Math.min(laneWidth * 0.38, 22);

    ctx.save();
    // Glowing shadow
    ctx.shadowColor = colorInfo.base;
    ctx.shadowBlur = 14;

    // Solid colored gem. The target sockets remain hollow, so moving notes
    // stay visually distinct even without the former black and white center.
    ctx.fillStyle = colorInfo.base;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawHitEffects(ctx, section, left, laneWidth, hitLineY) {
    if (!this.isPlaying) return;

    const effectDuration = 0.22;
    const notes = section.notes || [];

    for (const note of notes) {
      const elapsed = this.currentTime - note.timeSeconds;
      if (elapsed < 0 || elapsed > effectDuration) continue;

      const progress = elapsed / effectDuration;
      if (note.lane === 7) {
        this._drawOpenHitEffect(ctx, left, laneWidth, hitLineY, progress);
      } else if (note.lane >= 0 && note.lane < 5) {
        this._drawLaneHitEffect(ctx, note, left, laneWidth, hitLineY, progress);
      }
    }
  }

  _drawLaneHitEffect(ctx, note, left, laneWidth, hitLineY, progress) {
    const color = this.fretColors[note.lane].base;
    const x = left + note.lane * laneWidth + laneWidth / 2;
    const targetRadius = Math.min(laneWidth * 0.38, 22);
    const fade = 1 - progress;
    const expansion = 1 - Math.pow(1 - progress, 3);
    const seedAngle = (((note.tick || 0) + note.lane * 47) % 360) * (Math.PI / 180);

    ctx.save();

    // A brief target flash makes the fret look pressed at the hit line.
    ctx.globalAlpha = 0.42 * fade;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12 * fade;
    ctx.beginPath();
    ctx.arc(x, hitLineY, targetRadius * (0.72 + expansion * 0.18), 0, Math.PI * 2);
    ctx.fill();

    // The expanding ring reads as impact without covering nearby notes.
    ctx.globalAlpha = 0.9 * fade;
    ctx.shadowBlur = 6 * fade;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5 + 3 * fade;
    ctx.beginPath();
    ctx.arc(x, hitLineY, targetRadius * (1 + expansion * 1.05), 0, Math.PI * 2);
    ctx.stroke();

    // Four deterministic sparks avoid visual jitter between animation frames.
    ctx.globalAlpha = 0.85 * fade;
    ctx.fillStyle = color;
    ctx.shadowBlur = 0;
    for (let index = 0; index < 4; index++) {
      const angle = seedAngle + index * (Math.PI / 2);
      const distance = targetRadius * (0.85 + expansion * 1.55);
      const sparkX = x + Math.cos(angle) * distance;
      const sparkY = hitLineY + Math.sin(angle) * distance;
      ctx.beginPath();
      ctx.arc(sparkX, sparkY, Math.max(0.8, 2.6 * fade), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawOpenHitEffect(ctx, left, laneWidth, hitLineY, progress) {
    const color = this.fretColors[7].base;
    const fade = 1 - progress;
    const expansion = 1 - Math.pow(1 - progress, 3);
    const width = laneWidth * 5 - 16;
    const height = 12 + expansion * 18;

    ctx.save();
    ctx.globalAlpha = 0.42 * fade;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14 * fade;
    ctx.fillRect(left + 8, hitLineY - height / 2, width, height);

    ctx.globalAlpha = 0.85 * fade;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5 + 2.5 * fade;
    ctx.strokeRect(left + 8 - expansion * 5, hitLineY - height / 2, width + expansion * 10, height);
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
