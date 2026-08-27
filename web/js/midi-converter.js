/**
 * Clone Hero Chart Fix — MIDI to .chart Converter
 * Pure JavaScript 1:1 port of MIDI -> .chart conversion from ch-chart-fix.py
 */

export class MidiConverter {
  /**
   * Convert MIDI ArrayBuffer or Uint8Array to .chart string.
   * 
   * @param {ArrayBuffer|Uint8Array} midiBuffer 
   * @param {Object} [metadata={}]
   * @returns {string} .chart file content
   */
  static convert(midiBuffer, metadata = {}) {
    const data = midiBuffer instanceof Uint8Array ? midiBuffer : new Uint8Array(midiBuffer);
    const parsedMidi = this._parseMidi(data);
    return this._generateChart(parsedMidi, metadata);
  }

  // ─────────────────────────────────────────────────────────────────
  // MIDI Binary Parser (Zero Dependencies)
  // ─────────────────────────────────────────────────────────────────
  static _parseMidi(data) {
    let offset = 0;

    function readString(len) {
      let str = '';
      for (let i = 0; i < len; i++) {
        str += String.fromCharCode(data[offset++]);
      }
      return str;
    }

    function readUint16() {
      const val = (data[offset] << 8) | data[offset + 1];
      offset += 2;
      return val;
    }

    function readUint32() {
      const val = ((data[offset] << 24) >>> 0) + (data[offset + 1] << 16) + (data[offset + 2] << 8) + data[offset + 3];
      offset += 4;
      return val;
    }

    function readVarLen() {
      let value = 0;
      let byte;
      do {
        byte = data[offset++];
        value = (value << 7) | (byte & 0x7f);
      } while (byte & 0x80);
      return value;
    }

    // Check Header 'MThd'
    const headerChunk = readString(4);
    if (headerChunk !== 'MThd') {
      throw new Error('Invalid MIDI file: Missing MThd chunk');
    }

    const headerLength = readUint32();
    const format = readUint16();
    const numTracks = readUint16();
    const timeDivision = readUint16();

    // Skip any extra header bytes
    if (headerLength > 6) {
      offset += headerLength - 6;
    }

    const resolution = (timeDivision & 0x8000) === 0 ? timeDivision : 480;
    const tracks = [];

    for (let t = 0; t < numTracks; t++) {
      if (offset >= data.length) break;

      const trackChunk = readString(4);
      const trackLength = readUint32();
      const trackEnd = offset + trackLength;

      if (trackChunk !== 'MTrk') {
        offset = trackEnd;
        continue;
      }

      const events = [];
      let runningStatus = 0;
      let trackTime = 0;

      while (offset < trackEnd && offset < data.length) {
        const delta = readVarLen();
        trackTime += delta;

        let statusByte = data[offset];

        if (statusByte < 0x80) {
          // Running status
          statusByte = runningStatus;
        } else {
          offset++;
          runningStatus = statusByte;
        }

        const eventType = statusByte >> 4;
        const channel = statusByte & 0x0f;

        if (statusByte === 0xff) {
          // Meta event
          const metaType = data[offset++];
          const metaLength = readVarLen();
          const metaData = data.slice(offset, offset + metaLength);
          offset += metaLength;

          let text = '';
          if ([0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07].includes(metaType)) {
            const decoder = new TextDecoder('utf-8');
            try {
              text = decoder.decode(metaData);
            } catch {
              text = Array.from(metaData).map(b => String.fromCharCode(b)).join('');
            }
          }

          events.push({
            time: trackTime,
            delta,
            type: 'meta',
            metaType,
            data: metaData,
            text
          });
        } else if (statusByte === 0xf0 || statusByte === 0xf7) {
          // SysEx
          const sysexLen = readVarLen();
          offset += sysexLen;
        } else if (eventType === 0x8 || (eventType === 0x9 && data[offset + 1] === 0)) {
          // Note Off
          const note = data[offset++];
          const velocity = data[offset++];
          events.push({
            time: trackTime,
            delta,
            type: 'note_off',
            channel,
            note,
            velocity
          });
        } else if (eventType === 0x9) {
          // Note On
          const note = data[offset++];
          const velocity = data[offset++];
          events.push({
            time: trackTime,
            delta,
            type: 'note_on',
            channel,
            note,
            velocity
          });
        } else if (eventType === 0xb || eventType === 0xe || eventType === 0xa) {
          // Controller / Pitch bend / Polyphonic key pressure (2 bytes)
          offset += 2;
        } else if (eventType === 0xc || eventType === 0xd) {
          // Program change / Channel pressure (1 byte)
          offset += 1;
        } else {
          // Unknown or unhandled event - advance to prevent infinite loop
          offset++;
        }
      }

      tracks.push(events);
      offset = trackEnd;
    }

    return {
      resolution,
      tracks
    };
  }

  // ─────────────────────────────────────────────────────────────────
  // MIDI to .chart Data Transformation
  // ─────────────────────────────────────────────────────────────────
  static _generateChart(parsedMidi, metadata = {}) {
    const resolution = parsedMidi.resolution;
    const syncTrack = [];
    const events = [];
    const globalNotes = new Map(); // sectionName -> Set<[tick, lineText]>

    parsedMidi.tracks.forEach((track, idx) => {
      let trackName = '';
      for (const msg of track) {
        if (msg.type === 'meta' && msg.metaType === 0x03) {
          trackName = (msg.text || '').toUpperCase().trim();
          break;
        }
      }
      if (!trackName) {
        trackName = `TRACK_${idx}`;
      }

      // Skip non-instrument tracks
      if (/ANIM|REAL|VOCAL|HARM/.test(trackName)) {
        return;
      }

      // Map track name -> instrument key
      let instrument = null;
      if (/BASS|T2 GEMS/.test(trackName)) {
        instrument = 'DoubleBass';
      } else if (/DRUM|T4 GEMS/.test(trackName)) {
        instrument = 'Drums';
      } else if (/KEY|T5 GEMS/.test(trackName)) {
        instrument = 'Keyboard';
      } else if (/RHYTHM|T3 GEMS/.test(trackName)) {
        instrument = 'DoubleRhythm';
      } else if (/GUITAR|T1 GEMS/.test(trackName)) {
        instrument = 'Single';
      }

      const rawPitches = new Set();
      for (const msg of track) {
        if (msg.type === 'meta') {
          if (msg.metaType === 0x58 && msg.data.length >= 2) {
            // Time signature
            const numerator = msg.data[0];
            syncTrack.push({ tick: msg.time, text: `  ${msg.time} = TS ${numerator}` });
          } else if (msg.metaType === 0x51 && msg.data.length === 3) {
            // Tempo (microseconds per quarter note)
            const mpqn = (msg.data[0] << 16) | (msg.data[1] << 8) | msg.data[2];
            const bpm = Math.round((60000000 / mpqn) * 1000);
            syncTrack.push({ tick: msg.time, text: `  ${msg.time} = B ${bpm}` });
          } else if ((msg.metaType === 0x01 || msg.metaType === 0x05) && msg.text) {
            events.push({ tick: msg.time, text: `  ${msg.time} = E "${msg.text.trim()}"` });
          }
        } else if (msg.type === 'note_on' && msg.velocity > 0) {
          rawPitches.add(msg.note);
        }
      }

      // Fallback: assign un-named tracks by index
      if (!instrument && trackName.startsWith('TRACK_') && rawPitches.size > 0) {
        const fallbacks = {
          1: 'Single',
          2: 'DoubleBass',
          3: 'DoubleRhythm',
          4: 'Drums'
        };
        instrument = fallbacks[idx] || `Unknown_${idx}`;
      }

      if (!instrument) return;

      const trackNotes = { Expert: [], Hard: [], Medium: [], Easy: [] };
      const fStrum = { Expert: [], Hard: [], Medium: [], Easy: [] };
      const fHopo = { Expert: [], Hard: [], Medium: [], Easy: [] };
      const fTap = { Expert: [], Hard: [], Medium: [], Easy: [] };
      const spZones = [];
      const active = new Map();

      for (const msg of track) {
        if (msg.type === 'note_on' && msg.velocity > 0) {
          active.set(msg.note, msg.time);
        } else if (msg.type === 'note_off' || (msg.type === 'note_on' && msg.velocity === 0)) {
          if (!active.has(msg.note)) continue;
          const start = active.get(msg.note);
          active.delete(msg.note);
          const length = msg.time - start;

          if (msg.note === 116) {
            spZones.push([start, start + length]);
            continue;
          }

          const [diff, lane] = this._getNoteLane(msg.note);
          if (diff) {
            trackNotes[diff].push([start, lane, length]);
            continue;
          }

          const [modDiff, modType] = this._getModifierZone(msg.note);
          if (modDiff) {
            const target = modType === 'STRUM' ? fStrum : modType === 'HOPO' ? fHopo : fTap;
            target[modDiff].push([start, start + length]);
          }
        }
      }

      // Rescue mode: if no notes mapped, map by pitch index -> Expert
      const totalNotes = Object.values(trackNotes).reduce((acc, curr) => acc + curr.length, 0);
      if (totalNotes === 0 && rawPitches.size > 0) {
        const sortedP = Array.from(rawPitches).filter(p => !this._isStructuralPitch(p)).sort((a, b) => a - b);
        if (sortedP.length > 0) {
          const active2 = new Map();
          for (const msg of track) {
            if (msg.type === 'note_on' && msg.velocity > 0) {
              active2.set(msg.note, msg.time);
            } else if (msg.type === 'note_off' || (msg.type === 'note_on' && msg.velocity === 0)) {
              if (!active2.has(msg.note)) continue;
              const start = active2.get(msg.note);
              active2.delete(msg.note);
              const length = msg.time - start;
              if (!this._isStructuralPitch(msg.note)) {
                const pIdx = sortedP.indexOf(msg.note);
                if (pIdx !== -1) {
                  const lane = Math.min(pIdx, 4);
                  trackNotes['Expert'].push([start, lane, length]);
                }
              }
            }
          }
        }
      }

      for (const [diff, notes] of Object.entries(trackNotes)) {
        if (notes.length === 0) continue;
        const sectionKey = `${diff}${instrument}`;
        if (!globalNotes.has(sectionKey)) {
          globalNotes.set(sectionKey, []);
        }

        const snapped = this._snapAndQuantize(notes);
        const noteStrings = this._calculate1to1Toggles(
          snapped,
          resolution,
          fStrum[diff],
          fHopo[diff],
          fTap[diff]
        );

        for (const strItem of noteStrings) {
          globalNotes.get(sectionKey).push(strItem);
        }

        for (const [zStart, zEnd] of spZones) {
          globalNotes.get(sectionKey).push({
            tick: zStart,
            text: `  ${zStart} = S 2 ${zEnd - zStart}`
          });
        }
      }
    });

    // Build the .chart string
    const songName = metadata.name || 'Converted MIDI';
    const artist = metadata.artist || 'Unknown';
    const charter = metadata.charter || 'Clone Hero Tools';
    const genre = metadata.genre || 'rock';
    const mediaType = metadata.mediaType || metadata.mediatype || 'cd';
    const album = metadata.album || '';
    const year = metadata.year || '';

    let chart = '[Song]\n{\n';
    chart += `  Name = "${songName.replace(/"/g, "'")}"\n`;
    chart += `  Artist = "${artist.replace(/"/g, "'")}"\n`;
    chart += `  Charter = "${charter.replace(/"/g, "'")}"\n`;
    if (album) {
      chart += `  Album = "${album.replace(/"/g, "'")}"\n`;
    }
    if (year) {
      chart += `  Year = "${year.replace(/"/g, "'")}"\n`;
    }
    chart += `  Resolution = ${resolution}\n  Offset = 0\n  Player2 = bass\n  Difficulty = 0\n  PreviewStart = 0\n  PreviewEnd = 0\n  Genre = "${genre.replace(/"/g, "'")}"\n  MediaType = "${mediaType.replace(/"/g, "'")}"\n}\n`;

    // SyncTrack
    chart += '[SyncTrack]\n{\n';
    if (syncTrack.length === 0) {
      chart += '  0 = TS 4\n  0 = B 120000\n';
    } else {
      // Deduplicate tick 0 defaults if missing
      syncTrack.sort((a, b) => a.tick - b.tick);
      if (!syncTrack.some(st => st.tick === 0 && st.text.includes('B '))) {
        chart += '  0 = B 120000\n';
      }
      if (!syncTrack.some(st => st.tick === 0 && st.text.includes('TS '))) {
        chart += '  0 = TS 4\n';
      }
      for (const st of syncTrack) {
        chart += `${st.text}\n`;
      }
    }
    chart += '}\n';

    // Events
    chart += '[Events]\n{\n';
    events.sort((a, b) => a.tick - b.tick);
    for (const ev of events) {
      chart += `${ev.text}\n`;
    }
    chart += '}\n';

    // Instrument sections
    for (const [sectionKey, items] of globalNotes.entries()) {
      chart += `[${sectionKey}]\n{\n`;
      // Deduplicate and sort
      const unique = Array.from(new Set(items.map(i => `${i.tick}::${i.text}`)))
        .map(raw => {
          const parts = raw.split('::');
          return { tick: parseInt(parts[0], 10), text: parts[1] };
        })
        .sort((a, b) => a.tick - b.tick);

      for (const it of unique) {
        chart += `${it.text}\n`;
      }
      chart += '}\n';
    }

    return chart;
  }

  // ─────────────────────────────────────────────────────────────────
  // MIDI Helpers & Note Lane Logic
  // ─────────────────────────────────────────────────────────────────
  static _getNoteLane(note) {
    if (note >= 96 && note <= 100) return ['Expert', note - 96];
    if (note === 95) return ['Expert', 7]; // Open note
    if (note >= 84 && note <= 88) return ['Hard', note - 84];
    if (note === 83) return ['Hard', 7];
    if (note >= 72 && note <= 76) return ['Medium', note - 72];
    if (note === 71) return ['Medium', 7];
    if (note >= 60 && note <= 64) return ['Easy', note - 60];
    if (note === 59) return ['Easy', 7];
    return [null, null];
  }

  static _getModifierZone(note) {
    if (note === 101) return ['Expert', 'HOPO'];
    if (note === 102) return ['Expert', 'STRUM'];
    if (note === 104) return ['Expert', 'TAP'];
    if (note === 89) return ['Hard', 'HOPO'];
    if (note === 90) return ['Hard', 'STRUM'];
    if (note === 92) return ['Hard', 'TAP'];
    if (note === 77) return ['Medium', 'HOPO'];
    if (note === 78) return ['Medium', 'STRUM'];
    if (note === 80) return ['Medium', 'TAP'];
    if (note === 65) return ['Easy', 'HOPO'];
    if (note === 66) return ['Easy', 'STRUM'];
    if (note === 68) return ['Easy', 'TAP'];
    return [null, null];
  }

  static _isStructuralPitch(note) {
    const structural = new Set([
      116, 101, 102, 103, 104, 105, 106,
      89, 90, 91, 92, 93, 94,
      77, 78, 79, 80, 81, 82,
      65, 66, 67, 68, 69, 70
    ]);
    return structural.has(note);
  }

  static _isInZone(noteStart, zStart, zEnd, fuzz = 2) {
    if (zStart === zEnd) {
      return Math.abs(noteStart - zStart) <= fuzz;
    }
    return (zStart - fuzz) <= noteStart && noteStart <= (zEnd + fuzz);
  }

  static _snapAndQuantize(notes, threshold = 6) {
    if (!notes || notes.length === 0) return [];
    notes.sort((a, b) => a[0] - b[0]);
    const snapped = [];
    let chordStart = notes[0][0];

    for (const [start, lane, length] of notes) {
      if (Math.abs(start - chordStart) <= threshold) {
        snapped.push([chordStart, lane, length]);
      } else {
        chordStart = start;
        snapped.push([chordStart, lane, length]);
      }
    }
    return snapped;
  }

  static _calculate1to1Toggles(notesList, resolution, fStrum, fHopo, fTap) {
    const ticks = new Map();
    const lengths = new Map();

    for (const [start, lane, length] of notesList) {
      if (!ticks.has(start)) ticks.set(start, []);
      ticks.get(start).push(lane);

      const key = `${start}_${lane}`;
      if (!lengths.has(key) || length > lengths.get(key)) {
        lengths.set(key, length);
      }
    }

    const sortedTicks = Array.from(ticks.keys()).sort((a, b) => a - b);
    const finalStrings = [];
    let prevTick = -99999;
    let prevLanes = [];
    const hopoThreshold = (resolution * 170) / 480.0;

    for (const tick of sortedTicks) {
      const currentLanes = ticks.get(tick);
      const isChord = currentLanes.length > 1;

      let naturalState = 'STRUM';
      if (isChord || prevLanes.length === 0 || (prevLanes.length === 1 && currentLanes[0] === prevLanes[0])) {
        naturalState = 'STRUM';
      } else if ((tick - prevTick) <= hopoThreshold) {
        naturalState = 'HOPO';
      } else {
        naturalState = 'STRUM';
      }

      const isTap = fTap.some(([zStart, zEnd]) => this._isInZone(tick, zStart, zEnd));
      let targetState = naturalState;
      let activeZoneStart = -1;

      if (!isTap) {
        for (const [zStart, zEnd] of fHopo) {
          if (this._isInZone(tick, zStart, zEnd) && zStart > activeZoneStart) {
            activeZoneStart = zStart;
            targetState = 'HOPO';
          }
        }
        for (const [zStart, zEnd] of fStrum) {
          if (this._isInZone(tick, zStart, zEnd) && zStart > activeZoneStart) {
            activeZoneStart = zStart;
            targetState = 'STRUM';
          }
        }
      }

      for (const lane of currentLanes) {
        let length = lengths.get(`${tick}_${lane}`) || 0;
        if (length <= (resolution / 3.0)) {
          length = 0;
        }

        finalStrings.push({
          tick,
          text: `  ${tick} = N ${lane} ${length}`
        });

        if (isTap) {
          finalStrings.push({ tick, text: `  ${tick} = N 6 0` });
        } else if (targetState !== naturalState) {
          finalStrings.push({ tick, text: `  ${tick} = N 5 0` });
        }
      }

      prevTick = tick;
      prevLanes = currentLanes;
    }

    return finalStrings;
  }
}
