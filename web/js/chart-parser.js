/**
 * Clone Hero Chart Fix — Chart Parser & Analyzer
 * Parses .chart file format into rich structured data for inspection and visualization.
 */

export class ChartParser {
  /**
   * Parse complete .chart file text into structured Song object.
   * 
   * @param {string} chartText 
   * @returns {Object} Parsed chart object
   */
  static parse(chartText) {
    const result = {
      song: {
        name: 'Unknown Song',
        artist: 'Unknown Artist',
        charter: 'Clone Hero Tools',
        resolution: 192,
        offset: 0,
        genre: 'rock',
        year: ''
      },
      syncTrack: [], // [{ tick, type: 'B'|'TS', value, timeSeconds }]
      events: [],    // [{ tick, event, timeSeconds }]
      sections: {},  // { 'ExpertSingle': { instrument, difficulty, notes: [], starPower: [] } }
      stats: {}
    };

    if (!chartText || typeof chartText !== 'string') {
      return result;
    }

    const sectionRegex = /\[([A-Za-z0-9_]+)\]\s*\{([\s\S]*?)\}/g;
    let match;

    while ((match = sectionRegex.exec(chartText)) !== null) {
      const sectionName = match[1];
      const sectionContent = match[2];

      if (sectionName.toLowerCase() === 'song') {
        this._parseSongSection(sectionContent, result.song);
      } else if (sectionName.toLowerCase() === 'synctrack') {
        this._parseSyncTrack(sectionContent, result.syncTrack);
      } else if (sectionName.toLowerCase() === 'events') {
        this._parseEvents(sectionContent, result.events);
      } else {
        // Track section (e.g. ExpertSingle, HardDoubleBass, etc.)
        this._parseTrackSection(sectionName, sectionContent, result.sections);
      }
    }

    // Compute timings (seconds) using SyncTrack
    this._computeTimeSeconds(result);

    // Compute stats
    result.stats = this._calculateStats(result);

    return result;
  }

  static _parseSongSection(content, songObj) {
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      const m = line.trim().match(/^([A-Za-z0-9_]+)\s*=\s*"?([^"]*)"?/);
      if (m) {
        const key = m[1].toLowerCase();
        const value = m[2];
        if (key === 'name') songObj.name = value;
        else if (key === 'artist') songObj.artist = value;
        else if (key === 'charter') songObj.charter = value;
        else if (key === 'resolution') songObj.resolution = parseInt(value, 10) || 192;
        else if (key === 'offset') songObj.offset = parseFloat(value) || 0;
        else if (key === 'genre') songObj.genre = value;
        else if (key === 'year') songObj.year = value;
      }
    }
  }

  static _parseSyncTrack(content, syncTrack) {
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      const m = trimmed.match(/^(\d+)\s*=\s*(B|TS)\s+(\d+)/);
      if (m) {
        const tick = parseInt(m[1], 10);
        const type = m[2];
        const val = parseInt(m[3], 10);
        syncTrack.push({
          tick,
          type,
          value: type === 'B' ? val / 1000 : val, // BPM is stored * 1000
          raw: trimmed
        });
      }
    }
    syncTrack.sort((a, b) => a.tick - b.tick);
  }

  static _parseEvents(content, events) {
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      const m = trimmed.match(/^(\d+)\s*=\s*E\s+"?([^"]*)"?/);
      if (m) {
        events.push({
          tick: parseInt(m[1], 10),
          event: m[2],
          raw: trimmed
        });
      }
    }
    events.sort((a, b) => a.tick - b.tick);
  }

  static _parseTrackSection(sectionName, content, sections) {
    // Parse difficulty and instrument from sectionName, e.g. "ExpertSingle"
    const diffMatch = sectionName.match(/^(Expert|Hard|Medium|Easy)(.*)$/i);
    let difficulty = 'Expert';
    let instrument = sectionName;

    if (diffMatch) {
      difficulty = diffMatch[1];
      instrument = diffMatch[2] || 'Single';
    }

    const notes = [];
    const starPower = [];
    const modifiers = [];

    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      const noteMatch = trimmed.match(/^(\d+)\s*=\s*N\s+(\d+)\s+(\d+)/);
      if (noteMatch) {
        const tick = parseInt(noteMatch[1], 10);
        const lane = parseInt(noteMatch[2], 10);
        const length = parseInt(noteMatch[3], 10);

        if (lane <= 4 || lane === 7) {
          notes.push({ tick, lane, length, originalLane: lane });
        } else if (lane === 5) {
          modifiers.push({ tick, type: 'HOPO' });
        } else if (lane === 6) {
          modifiers.push({ tick, type: 'TAP' });
        }
      } else {
        const spMatch = trimmed.match(/^(\d+)\s*=\s*S\s+(\d+)\s+(\d+)/);
        if (spMatch) {
          starPower.push({
            tick: parseInt(spMatch[1], 10),
            type: parseInt(spMatch[2], 10),
            length: parseInt(spMatch[3], 10)
          });
        }
      }
    }

    sections[sectionName] = {
      name: sectionName,
      difficulty,
      instrument,
      notes,
      starPower,
      modifiers
    };
  }

  static _computeTimeSeconds(result) {
    const res = result.song.resolution || 192;
    const bpmEvents = result.syncTrack.filter(s => s.type === 'B');
    if (bpmEvents.length === 0) {
      bpmEvents.push({ tick: 0, type: 'B', value: 120 });
    }

    // Helper: tick to seconds conversion
    function tickToSec(targetTick) {
      let time = 0;
      let lastTick = 0;
      let currentBpm = bpmEvents[0].value;

      for (let i = 0; i < bpmEvents.length; i++) {
        const bp = bpmEvents[i];
        if (bp.tick >= targetTick) break;

        const deltaTicks = bp.tick - lastTick;
        const secondsPerTick = 60 / (currentBpm * res);
        time += deltaTicks * secondsPerTick;

        lastTick = bp.tick;
        currentBpm = bp.value;
      }

      const remainingTicks = targetTick - lastTick;
      const secondsPerTick = 60 / (currentBpm * res);
      time += remainingTicks * secondsPerTick;

      return time;
    }

    // Attach timeSeconds to syncTrack and events
    result.syncTrack.forEach(st => { st.timeSeconds = tickToSec(st.tick); });
    result.events.forEach(ev => { ev.timeSeconds = tickToSec(ev.tick); });

    // Attach timeSeconds to notes in each section
    for (const sec of Object.values(result.sections)) {
      sec.notes.forEach(n => {
        n.timeSeconds = tickToSec(n.tick);
        n.lengthSeconds = tickToSec(n.tick + n.length) - n.timeSeconds;
      });
      sec.starPower.forEach(sp => {
        sp.timeSeconds = tickToSec(sp.tick);
        sp.lengthSeconds = tickToSec(sp.tick + sp.length) - sp.timeSeconds;
      });
    }
  }

  static _calculateStats(result) {
    const stats = {
      totalDurationSeconds: 0,
      totalNotes: {},
      chords: {},
      instrumentsFound: new Set(),
      difficultiesFound: new Set()
    };

    let maxTime = 0;

    for (const [secName, sec] of Object.entries(result.sections)) {
      stats.instrumentsFound.add(sec.instrument);
      stats.difficultiesFound.add(sec.difficulty);

      stats.totalNotes[secName] = sec.notes.length;

      // Calculate chord count
      const ticksMap = new Map();
      for (const n of sec.notes) {
        ticksMap.set(n.tick, (ticksMap.get(n.tick) || 0) + 1);
        if (n.timeSeconds + (n.lengthSeconds || 0) > maxTime) {
          maxTime = n.timeSeconds + (n.lengthSeconds || 0);
        }
      }

      let chordCount = 0;
      for (const count of ticksMap.values()) {
        if (count > 1) chordCount++;
      }
      stats.chords[secName] = chordCount;
    }

    stats.totalDurationSeconds = Math.ceil(maxTime);
    stats.instrumentsFound = Array.from(stats.instrumentsFound);
    stats.difficultiesFound = Array.from(stats.difficultiesFound);

    return stats;
  }
}
