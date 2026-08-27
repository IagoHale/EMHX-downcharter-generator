/**
 * Clone Hero Chart Fix — RB3CON / STFS Handler
 * 100% pure client-side parser, unpacker, and converter for Xbox 360 Rock Band 3 CON packages (.rb3con / CON / LIVE / PIRS).
 */

import { DtaParser } from './dta-parser.js';
import { MidiConverter } from './midi-converter.js';
import { DownchartEngine } from './downchart-engine.js';
import { ChartParser } from './chart-parser.js';

export class Rb3ConHandler {
  /**
   * Check if ArrayBuffer or Uint8Array begins with CON / LIVE / PIRS magic header.
   * 
   * @param {ArrayBuffer|Uint8Array} data 
   * @returns {boolean}
   */
  static isRb3Con(data) {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    if (bytes.length < 4) return false;
    const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    return magic === 'CON ' || magic === 'LIVE' || magic === 'PIRS';
  }

  /**
   * Calculate physical byte offset for STFS data block.
   * STFS Type 0 Packages feature Level 0 hash tables every 170 (0xAA) data blocks,
   * Level 1 tables every 28,900 blocks, and Level 2 tables every 4,913,000 blocks.
   * 
   * @param {number} dataBlock 
   * @returns {number}
   */
  static getPhysicalBlockOffset(dataBlock) {
    const lvl0 = Math.floor(dataBlock / 170);
    const lvl1 = Math.floor(dataBlock / 28900);
    const lvl2 = Math.floor(dataBlock / 4913000);
    const tables = 1 + lvl0 + lvl1 + lvl2;
    return 0xB000 + ((dataBlock + tables) * 0x1000);
  }

  /**
   * Parse an STFS container into a Map of extracted files.
   * 
   * @param {ArrayBuffer|Uint8Array} buffer 
   * @returns {{ files: Map<string, Uint8Array>, descriptor: Object }}
   */
  static parseStfs(buffer) {
    const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

    if (data.length < 0xC000) {
      throw new Error('Invalid STFS package: File is too small to contain valid headers');
    }

    const magic = String.fromCharCode(data[0], data[1], data[2], data[3]);
    if (magic !== 'CON ' && magic !== 'LIVE' && magic !== 'PIRS') {
      throw new Error(`Unsupported package magic: "${magic}" (expected CON, LIVE, or PIRS)`);
    }

    // Locate STFS Volume Descriptor (standard offset 0x0379 or scan for 0x24 descriptor size)
    let descOffset = 0x0379;
    if (data[descOffset] !== 0x24) {
      // Fallback search in header
      for (let i = 0x300; i < 0x1000; i++) {
        if (data[i] === 0x24 && data[i + 1] === 0x00) {
          descOffset = i;
          break;
        }
      }
    }

    const blockSep = data[descOffset + 2] || 1;
    const fileTableBlockCount = view.getUint16(descOffset + 3, true);
    const fileTableBlockNum = data[descOffset + 5] | (data[descOffset + 6] << 8) | (data[descOffset + 7] << 16);

    const descriptor = {
      magic,
      blockSep,
      fileTableBlockCount,
      fileTableBlockNum
    };

    const files = new Map();
    const decoder = new TextDecoder('utf-8');

    // Read directory table blocks
    const totalDirBlocks = Math.max(1, fileTableBlockCount);
    for (let db = 0; db < totalDirBlocks; db++) {
      const dirBlockNum = fileTableBlockNum + db;
      const dirOffset = this.getPhysicalBlockOffset(dirBlockNum);

      if (dirOffset + 0x1000 > data.length) break;

      // 64 directory entries per 4KB block
      for (let entryIdx = 0; entryIdx < 64; entryIdx++) {
        const entryOffset = dirOffset + (entryIdx * 64);
        const nameLenAndFlags = data[entryOffset + 40];
        const nameLen = nameLenAndFlags & 0x3F;
        const isDir = (nameLenAndFlags & 0x80) !== 0;

        if (nameLen === 0 || nameLen > 40) continue;

        let name = '';
        try {
          name = decoder.decode(data.subarray(entryOffset, entryOffset + nameLen));
        } catch {
          name = String.fromCharCode(...data.subarray(entryOffset, entryOffset + nameLen));
        }

        if (isDir) {
          continue; // Skip directories
        }

        const allocBlocks = data[entryOffset + 41] | (data[entryOffset + 42] << 8) | (data[entryOffset + 43] << 16);
        const startBlock = data[entryOffset + 47] | (data[entryOffset + 48] << 8) | (data[entryOffset + 49] << 16);
        
        // File size is 32-bit Big Endian uint
        const fileSize = (data[entryOffset + 52] * 16777216) + (data[entryOffset + 53] << 16) + (data[entryOffset + 54] << 8) + data[entryOffset + 55];

        if (fileSize <= 0 || allocBlocks <= 0) continue;

        // Extract data blocks
        const fileBuffer = new Uint8Array(fileSize);
        let bytesWritten = 0;

        for (let b = 0; b < allocBlocks && bytesWritten < fileSize; b++) {
          const currentBlock = startBlock + b;
          const blockOffset = this.getPhysicalBlockOffset(currentBlock);

          if (blockOffset >= data.length) break;

          const toRead = Math.min(0x1000, fileSize - bytesWritten, data.length - blockOffset);
          if (toRead <= 0) break;

          fileBuffer.set(data.subarray(blockOffset, blockOffset + toRead), bytesWritten);
          bytesWritten += toRead;
        }

        files.set(name, fileBuffer);
      }
    }

    return { files, descriptor };
  }

  /**
   * Extract standard OGG Vorbis audio from Rock Band .mogg container.
   * Unencrypted C3 moggs have header 0x0A (or 0x01) with OggS offset at bytes 4..7.
   * 
   * @param {Uint8Array} moggData 
   * @returns {Uint8Array}
   */
  static extractOggFromMogg(moggData) {
    if (!moggData || moggData.length < 16) {
      throw new Error('Invalid MOGG file: data is empty or too short');
    }

    // Check version at bytes 0..3 (0x0A = 10, 0x01 = 1)
    const oggOffset = moggData[4] | (moggData[5] << 8) | (moggData[6] << 16) | (moggData[7] << 24);

    // Verify if OggS magic is present at indicated offset
    if (
      oggOffset > 0 &&
      oggOffset + 4 <= moggData.length &&
      moggData[oggOffset] === 0x4F &&      // 'O'
      moggData[oggOffset + 1] === 0x67 &&  // 'g'
      moggData[oggOffset + 2] === 0x67 &&  // 'g'
      moggData[oggOffset + 3] === 0x53     // 'S'
    ) {
      return moggData.subarray(oggOffset);
    }

    // Fallback: Scan for 'OggS' in the first 64KB
    const scanLimit = Math.min(moggData.length - 4, 65536);
    for (let i = 0; i < scanLimit; i++) {
      if (
        moggData[i] === 0x4F &&
        moggData[i + 1] === 0x67 &&
        moggData[i + 2] === 0x67 &&
        moggData[i + 3] === 0x53
      ) {
        return moggData.subarray(i);
      }
    }

    // If no OggS found, file might be raw OGG
    return moggData;
  }

  /**
   * Encode 1 or 2 channels of Float32 audio samples into standard 16-bit PCM Stereo WAV binary.
   * 
   * @param {Float32Array} leftChannel 
   * @param {Float32Array} [rightChannel] 
   * @param {number} [sampleRate=44100] 
   * @returns {Uint8Array}
   */
  static encodeWav(leftChannel, rightChannel, sampleRate = 44100) {
    const numSamples = leftChannel.length;
    const numChannels = rightChannel ? 2 : 1;
    const bytesPerSample = 2; // 16-bit PCM
    const blockAlign = numChannels * bytesPerSample;
    const byteRate = sampleRate * blockAlign;
    const dataSize = numSamples * blockAlign;
    const headerSize = 44;
    const totalSize = headerSize + dataSize;

    const buffer = new ArrayBuffer(totalSize);
    const view = new DataView(buffer);

    // RIFF Chunk
    view.setUint32(0, 0x52494646, false); // 'RIFF'
    view.setUint32(4, 36 + dataSize, true);
    view.setUint32(8, 0x57415645, false); // 'WAVE'

    // fmt Chunk
    view.setUint32(12, 0x666D7420, false); // 'fmt '
    view.setUint32(16, 16, true); // Subchunk1Size (16 for PCM)
    view.setUint16(20, 1, true); // AudioFormat (1 = PCM)
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true); // BitsPerSample (16)

    // data Chunk
    view.setUint32(36, 0x64617461, false); // 'data'
    view.setUint32(40, dataSize, true);

    // Write Interleaved 16-bit PCM Samples
    let offset = 44;
    if (numChannels === 2) {
      for (let i = 0; i < numSamples; i++) {
        const l = Math.max(-1, Math.min(1, leftChannel[i]));
        const r = Math.max(-1, Math.min(1, rightChannel[i]));
        view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7FFF, true);
        view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7FFF, true);
        offset += 4;
      }
    } else {
      for (let i = 0; i < numSamples; i++) {
        const s = Math.max(-1, Math.min(1, leftChannel[i]));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
        offset += 2;
      }
    }

    return new Uint8Array(buffer);
  }

  /**
   * Decode multi-channel MOGG Vorbis audio and demux into individual stem WAV files.
   * Uses Web Audio API when available in browser.
   * 
   * @param {Uint8Array} oggData 
   * @param {Object} metadata 
   * @param {Function} log 
   * @returns {Promise<Map<string, Uint8Array>>} Map of stem filename -> Uint8Array buffer
   */
  static async demuxMoggAudio(oggData, metadata = {}, log = () => {}) {
    const stems = new Map();
    const isBrowser = typeof window !== 'undefined';
    const AudioCtx = isBrowser && (window.AudioContext || window.webkitAudioContext);

    if (!AudioCtx) {
      // Non-browser or Web Audio disabled: return raw ogg as fallback
      stems.set('song.ogg', oggData);
      return stems;
    }

    let audioBuffer = null;
    let ctx = null;
    try {
      ctx = new AudioCtx();
      const rawBuffer = oggData.buffer.slice(oggData.byteOffset, oggData.byteOffset + oggData.byteLength);
      audioBuffer = await ctx.decodeAudioData(rawBuffer);
    } catch (err) {
      log(`⚠ Notice: Web Audio decode fallback (${err.message})`);
      stems.set('song.ogg', oggData);
      return stems;
    } finally {
      if (ctx && ctx.close) {
        ctx.close().catch(() => {});
      }
    }

    if (!audioBuffer) {
      stems.set('song.ogg', oggData);
      return stems;
    }

    const totalChannels = audioBuffer.numberOfChannels;
    const sampleRate = audioBuffer.sampleRate;
    const numSamples = audioBuffer.length;
    log(`Decoded ${totalChannels} channel(s) at ${sampleRate} Hz (${(audioBuffer.duration).toFixed(1)}s)`);

    // Helper to mix specified channels into a stereo WAV
    function mixToStereoWav(channelIndices) {
      const left = new Float32Array(numSamples);
      const right = new Float32Array(numSamples);

      if (channelIndices.length === 1) {
        const ch = audioBuffer.getChannelData(channelIndices[0]);
        left.set(ch);
        right.set(ch);
      } else if (channelIndices.length >= 2) {
        for (let c = 0; c < channelIndices.length; c += 2) {
          const lData = audioBuffer.getChannelData(channelIndices[c]);
          const rData = (c + 1 < channelIndices.length)
            ? audioBuffer.getChannelData(channelIndices[c + 1])
            : lData;

          for (let i = 0; i < numSamples; i++) {
            left[i] += lData[i];
            right[i] += rData[i];
          }
        }
      }

      return Rb3ConHandler.encodeWav(left, right, sampleRate);
    }

    // Check stem track mappings from songs.dta
    const tracks = metadata.tracks || {};
    const assignedChannels = new Set();
    const instrumentNames = ['drum', 'drums', 'bass', 'guitar', 'keys', 'vocals', 'crowd'];

    // Export instrument stems
    for (const [rawInst, chList] of Object.entries(tracks)) {
      const inst = rawInst.toLowerCase();
      if (!Array.isArray(chList) || chList.length === 0) continue;

      const validChannels = chList.filter(c => c >= 0 && c < totalChannels);
      if (validChannels.length === 0) continue;

      validChannels.forEach(c => assignedChannels.add(c));

      let stemFilename = 'song.wav';
      if (inst.includes('drum')) stemFilename = 'drums.wav';
      else if (inst.includes('bass')) stemFilename = 'bass.wav';
      else if (inst.includes('guitar')) stemFilename = 'guitar.wav';
      else if (inst.includes('keys')) stemFilename = 'keys.wav';
      else if (inst.includes('vocal')) stemFilename = 'vocals.wav';
      else if (inst.includes('crowd')) stemFilename = 'crowd.wav';

      const wavData = mixToStereoWav(validChannels);
      stems.set(stemFilename, wavData);
      log(`✓ Exported ${stemFilename} (${(wavData.length / (1024 * 1024)).toFixed(2)} MB)`);
    }

    // Find unassigned channels for backing track (song.wav)
    const unassignedChannels = [];
    for (let ch = 0; ch < totalChannels; ch++) {
      if (!assignedChannels.has(ch)) {
        unassignedChannels.push(ch);
      }
    }

    if (unassignedChannels.length > 0) {
      const songWav = mixToStereoWav(unassignedChannels);
      stems.set('song.wav', songWav);
      log(`✓ Exported song.wav backing track (${(songWav.length / (1024 * 1024)).toFixed(2)} MB)`);
    } else if (!stems.has('song.wav')) {
      // If all channels were assigned or no tracks defined, create master stereo mix
      const allChannels = Array.from({ length: totalChannels }, (_, i) => i);
      const masterWav = mixToStereoWav(allChannels);
      stems.set('song.wav', masterWav);
      log(`✓ Exported master song.wav (${(masterWav.length / (1024 * 1024)).toFixed(2)} MB)`);
    }

    return stems;
  }

  /**
   * Process a single .rb3con / CON file.
   * Unpacks STFS, parses songs.dta, extracts and demuxes audio to stereo WAV stems, converts chart/MIDI, and builds a Clone Hero ZIP package.
   * 
   * @param {File|Blob} file 
   * @param {Object} options { forceReplace: boolean }
   * @param {Function} onProgress 
   * @returns {Promise<{ success: boolean, originalName: string, outputBlob: Blob, songInfo: Object, chartText: string, logs: string[] }>}
   */
  static async processRb3ConFile(file, options = {}, onProgress = () => {}) {
    const logs = [];
    const log = (msg) => { logs.push(msg); onProgress(msg); };

    log(`Opening Rock Band CON package: ${file.name}...`);

    const arrayBuffer = await file.arrayBuffer();
    const data = new Uint8Array(arrayBuffer);

    // 1. Unpack STFS container
    log('Unpacking STFS filesystem container...');
    const { files } = this.parseStfs(data);
    log(`Extracted ${files.size} file(s) from package`);

    // 2. Locate songs.dta, MIDI, MOGG
    let dtaBuffer = null;
    let midiBuffer = null;
    let moggBuffer = null;
    let albumArtBuffer = null;

    for (const [name, buf] of files.entries()) {
      const lower = name.toLowerCase();
      if (lower.endsWith('songs.dta')) {
        dtaBuffer = buf;
      } else if (lower.endsWith('.mid') || lower.endsWith('.midi')) {
        midiBuffer = buf;
      } else if (lower.endsWith('.mogg')) {
        moggBuffer = buf;
      } else if (lower.endsWith('.png') && !albumArtBuffer) {
        albumArtBuffer = buf;
      }
    }

    if (!dtaBuffer) {
      log('⚠ Warning: songs.dta not found in package. Using default metadata.');
    }

    // 3. Parse DTA metadata & generate song.ini
    let metadata = {};
    let iniContent = '';
    if (dtaBuffer) {
      try {
        const dtaText = new TextDecoder('utf-8').decode(dtaBuffer);
        metadata = DtaParser.parse(dtaText);
        iniContent = DtaParser.generateIni(metadata);
        log(`Metadata: "${metadata.name}" by "${metadata.artist}" (Charter: ${metadata.charter || 'N/A'})`);
      } catch (e) {
        log(`⚠ Error parsing songs.dta: ${e.message}`);
      }
    }

    if (!iniContent) {
      const fallbackMeta = {
        name: file.name.replace(/\.(rb3con|con|live|pirs)$/i, ''),
        artist: 'Unknown Artist'
      };
      iniContent = DtaParser.generateIni(fallbackMeta);
      metadata = fallbackMeta;
    }

    // 4. Process MIDI & Downcharting
    let chartContent = '';
    let parsedChart = null;

    if (midiBuffer) {
      log('Converting Rock Band MIDI tracks to notes.chart...');
      const songMeta = {
        name: metadata.name,
        artist: metadata.artist,
        charter: metadata.charter,
        album: metadata.album,
        year: metadata.year
      };

      try {
        chartContent = MidiConverter.convert(midiBuffer, songMeta);
        log('Running Downchart Engine for missing difficulties...');
        const downchartResult = DownchartEngine.processChart(chartContent, options);
        chartContent = downchartResult.chartText || chartContent;

        if (downchartResult.modified) {
          const genSummary = (downchartResult.stats?.instruments || [])
            .map(i => `${i.instrument}: +[${i.generated.join(', ')}]`)
            .join('; ');
          log(`✓ Generated difficulties: ${genSummary}`);
        } else {
          log('ℹ Chart already has full difficulties or unmodified tracks.');
        }

        parsedChart = ChartParser.parse(chartContent);
      } catch (e) {
        log(`⚠ Error converting MIDI to chart: ${e.message}`);
      }
    } else {
      log('⚠ Warning: No MIDI note chart found inside package.');
    }

    if (!parsedChart) {
      // Fallback empty chart structure for visualizer
      parsedChart = {
        song: { name: metadata.name, artist: metadata.artist, resolution: 192 },
        syncTrack: [{ pos: 0, type: 'B', value: 120 }],
        events: [],
        sections: {},
        stats: { instrumentsFound: ['Single'], totalNotes: {}, chords: {} }
      };
    }

    // 5. Extract & Demux Audio (.mogg -> stereo stems / song.wav)
    let audioStems = new Map();
    if (moggBuffer) {
      log('Extracting and demuxing MOGG multi-channel audio to Clone Hero stems...');
      try {
        const rawOgg = this.extractOggFromMogg(moggBuffer);
        audioStems = await this.demuxMoggAudio(rawOgg, metadata, log);
      } catch (e) {
        log(`⚠ Error extracting audio: ${e.message}`);
      }
    }

    // 6. Build Clone Hero ZIP package
    log('Building Clone Hero song package (ZIP)...');
    const JSZip = window.JSZip;
    if (!JSZip) {
      throw new Error('JSZip library is not loaded');
    }

    const zip = new JSZip();
    const sanitizeFolder = (str) => (str || 'Unknown Song').replace(/[<>:"/\\|?*]/g, '_').trim();
    const folderName = sanitizeFolder(`${metadata.artist || 'Unknown Artist'} - ${metadata.name || 'Unknown Song'}`);
    const folder = zip.folder(folderName);

    // Write song.ini
    folder.file('song.ini', iniContent);

    // Write notes.chart
    if (chartContent) {
      folder.file('notes.chart', chartContent);
    }

    // Write all audio stems (song.wav, drums.wav, bass.wav, keys.wav, vocals.wav, etc.)
    for (const [stemName, stemBuffer] of audioStems.entries()) {
      folder.file(stemName, stemBuffer);
    }

    // Write album art if present
    if (albumArtBuffer) {
      folder.file('album.png', albumArtBuffer);
    }

    const outputBlob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    });

    const safeBaseName = sanitizeFolder(file.name.replace(/\.(rb3con|con|live|pirs)$/i, ''));
    const outputName = `${safeBaseName}_CloneHero.zip`;

    log(`✓ Successfully converted ${file.name} -> ${outputName}`);

    return {
      success: true,
      originalName: file.name,
      outputName,
      outputBlob,
      chartText: chartContent,
      songInfo: parsedChart,
      logs
    };
  }
}
