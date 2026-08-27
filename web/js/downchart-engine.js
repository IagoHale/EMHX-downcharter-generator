/**
 * Clone Hero Chart Fix — Downchart Engine
 * Browser-native downchart engine adapted from ch-chart-fix.py.
 * 
 * Generates Hard, Medium, and Easy difficulty tracks from Expert tracks.
 */

export class DownchartEngine {
  /**
   * Process a full .chart text content and generate missing difficulties.
   * 
   * @param {string} chartText - Complete .chart file content
   * @param {Object} options - Options { forceReplace: boolean, slowerMedium: boolean, defaultResolution: number }
   * @returns {{ chartText: string }}
   */
  static processChart(chartText, options = {}) {
    const forceReplace = options.forceReplace ?? false;
    const slowerMedium = options.slowerMedium ?? false;
    const defaultResolution = options.defaultResolution || 192;

    // Extract resolution from [Song] section
    let resolution = defaultResolution;
    const resMatch = chartText.match(/Resolution\s*=\s*(\d+)/i);
    if (resMatch) {
      resolution = parseInt(resMatch[1], 10);
    }

    // Identify all Expert sections: [ExpertSingle], [ExpertDoubleBass], etc.
    const expertSectionRegex = /\[Expert([A-Za-z0-9]+)\]\s*\{([\s\S]*?)\}/g;
    const expertMatches = [];
    let match;
    while ((match = expertSectionRegex.exec(chartText)) !== null) {
      expertMatches.push({
        instrument: match[1],
        notesContent: match[2]
      });
    }

    if (expertMatches.length === 0) {
      return { chartText };
    }

    let modifiedChart = chartText;
    // If forceReplace is enabled, strip existing Hard/Medium/Easy sections first
    if (forceReplace) {
      for (const exp of expertMatches) {
        for (const diff of ['Hard', 'Medium', 'Easy']) {
          const secRegex = new RegExp(`\\[${diff}${exp.instrument}\\]\\s*\\{[\\s\\S]*?\\}\\r?\\n?`, 'g');
          modifiedChart = modifiedChart.replace(secRegex, '');
        }
      }
    }

    // Now generate missing difficulties for each instrument
    for (const exp of expertMatches) {
      const difficulties = [
        { name: 'Hard', fn: (txt) => this.downchartNotes(txt, 'Hard', resolution) },
        { name: 'Medium', fn: (txt) => this.downchartNotes(txt, 'Medium', resolution, { slowerMedium }) },
        { name: 'Easy', fn: (txt) => this.downchartNotes(txt, 'Easy', resolution) }
      ];

      // Check where to insert the new difficulties (right after Expert<Instrument> block)
      const currentExpRegex = new RegExp(`(\\[Expert${exp.instrument}\\]\\s*\\{[\\s\\S]*?\\})`);
      const expBlockMatch = modifiedChart.match(currentExpRegex);
      if (!expBlockMatch) continue;

      let generatedBlocks = '';

      for (const diff of difficulties) {
        const targetSec = `[${diff.name}${exp.instrument}]`;
        const exists = modifiedChart.includes(targetSec);

        if (!exists || forceReplace) {
          const downchartedNotes = diff.fn(exp.notesContent);
          const newSection = `\n[${diff.name}${exp.instrument}]\n{\n${downchartedNotes}\n}`;
          generatedBlocks += newSection;
        }
      }

      if (generatedBlocks) {
        modifiedChart = modifiedChart.replace(
          currentExpRegex,
          (match) => `${match}${generatedBlocks}`
        );
      }
    }

    return { chartText: modifiedChart };
  }

  /**
   * Downchart notes content from Expert to target difficulty.
   * 
   * @param {string} notesStr - Raw string content inside the section brackets
   * @param {string} difficulty - 'Hard' | 'Medium' | 'Easy'
   * @param {number} resolution - Chart resolution (ticks per beat)
   * @param {Object} options - Difficulty options { slowerMedium: boolean }
   * @returns {string} - Downcharted notes string
   */
  static downchartNotes(notesStr, difficulty, resolution = 192, options = {}) {
    // Parse lines
    const rawLines = notesStr.split(/\r?\n/);
    const parsedNotes = [];
    const otherEvents = [];

    for (const line of rawLines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Note line: <tick> = N <lane> <length>
      const noteMatch = trimmed.match(/^(\d+)\s*=\s*N\s+(\d+)\s+(\d+)/);
      if (noteMatch) {
        parsedNotes.push({
          tick: parseInt(noteMatch[1], 10),
          lane: parseInt(noteMatch[2], 10),
          length: parseInt(noteMatch[3], 10),
          raw: trimmed
        });
      } else {
        // Special events, star power (S 2 ...), track events, etc.
        const eventMatch = trimmed.match(/^(\d+)\s*=\s*(.*)/);
        if (eventMatch) {
          otherEvents.push({
            tick: parseInt(eventMatch[1], 10),
            raw: trimmed
          });
        }
      }
    }

    // Group notes by tick
    const notesByTick = new Map();
    for (const n of parsedNotes) {
      if (!notesByTick.has(n.tick)) {
        notesByTick.set(n.tick, []);
      }
      notesByTick.get(n.tick).push(n);
    }

    const sortedTicks = Array.from(notesByTick.keys()).sort((a, b) => a - b);
    const keptNotes = [];

    // Difficulty-specific limits
    const minInterval = difficulty === 'Hard'
      ? Math.max(1, Math.floor(resolution / 4)) // 16th notes
      : difficulty === 'Medium'
        ? options.slowerMedium
          ? resolution                              // Quarter notes (optional slower Medium)
          : Math.max(1, Math.floor(resolution / 2)) // 8th notes (standard Medium)
        : resolution;                              // Quarter notes (Easy)

    const maxChordSize = difficulty === 'Easy' ? 1 : 2;

    let lastKeptTick = -999999;
    let currentHardBeat = -1;
    let hardAttacksInBeat = 0;

    for (const tick of sortedTicks) {
      // Speed thinning: skip tick if too close to previous kept tick
      if (tick - lastKeptTick < minInterval) {
        continue;
      }

      // Hard keeps short bursts and all five frets, but creates a small breath
      // before the next beat in sustained 16th-note runs. Medium remains capped
      // at two attacks per beat through its eighth-note interval.
      if (difficulty === 'Hard') {
        const beat = Math.floor(tick / resolution);
        if (beat !== currentHardBeat) {
          currentHardBeat = beat;
          hardAttacksInBeat = 0;
        }
        if (hardAttacksInBeat >= 3) continue;
      }

      let chord = notesByTick.get(tick);

      // Separate playable notes (lanes 0-4 and 7) from modifiers (lanes 5, 6)
      let playableNotes = chord.filter(n => n.lane <= 4 || n.lane === 7);
      const modifierNotes = chord.filter(n => n.lane === 5 || n.lane === 6);

      if (playableNotes.length === 0) continue;

      // Chord limit: thin chords if exceeding maxChordSize
      if (playableNotes.length > maxChordSize) {
        // Hard keeps the outside notes to preserve the chord span (including
        // Orange when present). Medium favors the lower frets.
        playableNotes.sort((a, b) => a.lane - b.lane);
        playableNotes = difficulty === 'Hard'
          ? [playableNotes[0], playableNotes[playableNotes.length - 1]]
          : playableNotes.slice(0, maxChordSize);
      }

      // Fret remapping
      const remappedChord = playableNotes.map(n => {
        let newLane = n.lane;
        if (difficulty === 'Medium') {
          // Orange (4) -> Blue (3)
          if (newLane === 4) newLane = 3;
          // Open note (7) -> Green (0) for 5-fret Medium
          if (newLane === 7) newLane = 0;
        } else if (difficulty === 'Easy') {
          // Blue (3) or Orange (4) -> Yellow (2)
          if (newLane === 3 || newLane === 4) newLane = 2;
          // Open note (7) -> Green (0) for Easy
          if (newLane === 7) newLane = 0;
        }
        return {
          tick: n.tick,
          lane: newLane,
          length: n.length,
          originalLane: n.lane
        };
      });

      // Deduplicate lanes at same tick if remapping created duplicates
      const uniqueByLane = new Map();
      for (const n of remappedChord) {
        if (!uniqueByLane.has(n.lane) || n.length > uniqueByLane.get(n.lane).length) {
          uniqueByLane.set(n.lane, n);
        }
      }

      // Keep gameplay modifiers (forced HOPO/strum and tap) attached to notes
      // that survived the density reduction. Modifiers on removed attacks are
      // naturally discarded with that tick.
      keptNotes.push(...Array.from(uniqueByLane.values()), ...modifierNotes);
      lastKeptTick = tick;
      if (difficulty === 'Hard') hardAttacksInBeat += 1;
    }

    // Sustain overlap trimming for remapped notes
    this._trimSustainOverlaps(keptNotes, resolution);

    return this._formatSection(keptNotes, otherEvents);
  }

  /**
   * Trim sustains that overlap next note on same lane after remapping.
   */
  static _trimSustainOverlaps(notes, resolution) {
    // Sort notes by lane then tick
    notes.sort((a, b) => a.tick - b.tick || a.lane - b.lane);

    for (let i = 0; i < notes.length; i++) {
      const current = notes[i];
      if (current.length <= 0) continue;

      // Find next note on same lane
      for (let j = i + 1; j < notes.length; j++) {
        const next = notes[j];
        if (next.lane === current.lane) {
          const maxAllowedLength = next.tick - current.tick;
          if (current.length > maxAllowedLength) {
            current.length = maxAllowedLength;
            if (current.length <= Math.floor(resolution / 3)) {
              current.length = 0;
            }
          }
          break;
        }
      }
    }
  }

  /**
   * Combine notes and events into a sorted, formatted section body.
   */
  static _formatSection(notes, events) {
    const allItems = [];

    for (const n of notes) {
      allItems.push({
        tick: n.tick,
        text: `  ${n.tick} = N ${n.lane} ${n.length}`
      });
    }

    for (const e of events) {
      allItems.push({
        tick: e.tick,
        text: `  ${e.raw}`
      });
    }

    allItems.sort((a, b) => a.tick - b.tick);

    return allItems.map(item => item.text).join('\n');
  }
}
