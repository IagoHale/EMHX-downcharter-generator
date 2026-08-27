/**
 * Clone Hero Chart Fix — SNG Container Handler (SNGPKG)
 * 100% pure client-side parser, unpacker, downcharter, and repacker for .sng song containers.
 * Specification based on mdsitton/SngFileFormat standard.
 */

import { DownchartEngine } from './downchart-engine.js';
import { MidiConverter } from './midi-converter.js';
import { ChartParser } from './chart-parser.js';

export class SngHandler {
  /**
   * SNG Magic Identifier: 'SNGPKG' (0x53, 0x4E, 0x47, 0x50, 0x4B, 0x47)
   */
  static IDENTIFIER = [0x53, 0x4E, 0x47, 0x50, 0x4B, 0x47];

  static SUPPORTED_VERSION = 1;

  static HEADER_LENGTH = 6 + 4 + 16;

  static UINT64_SIZE = 8;

  static failInvalid(message) {
    throw new Error(`Invalid .sng file: ${message}`);
  }

  static ensureReadable(offset, length, end, label) {
    if (
      !Number.isSafeInteger(offset) ||
      !Number.isSafeInteger(length) ||
      offset < 0 ||
      length < 0 ||
      offset > end ||
      length > end - offset
    ) {
      this.failInvalid(`${label} is truncated or exceeds its section boundary`);
    }
  }

  static readSafeUint64(view, offset, end, label) {
    this.ensureReadable(offset, this.UINT64_SIZE, end, label);
    const value = view.getBigUint64(offset, true);
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
      this.failInvalid(`${label} exceeds JavaScript's safe integer range`);
    }
    return Number(value);
  }

  static getSectionEnd(start, length, containerEnd, label) {
    if (length > containerEnd - start) {
      this.failInvalid(`${label} exceeds the container boundary`);
    }
    return start + length;
  }

  static decodeString(data, offset, length, decoder, sectionEnd, label) {
    this.ensureReadable(offset, length, sectionEnd, label);

    let value;
    try {
      value = decoder.decode(data.subarray(offset, offset + length));
    } catch {
      this.failInvalid(`${label} is not valid UTF-8`);
    }

    if (value.includes('\0')) {
      this.failInvalid(`${label} contains a forbidden NULL character`);
    }
    return value;
  }

  /**
   * Check if ArrayBuffer or Uint8Array begins with SNGPKG magic header.
   */
  static isSng(data) {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    if (bytes.length < 6) return false;
    for (let i = 0; i < 6; i++) {
      if (bytes[i] !== this.IDENTIFIER[i]) return false;
    }
    return true;
  }

  /**
   * Parse a complete .sng binary file into metadata, file list, and unmasked file buffers.
   * 
   * @param {ArrayBuffer|Uint8Array} buffer 
   * @returns {{ version: number, xorMask: Uint8Array, metadata: Object, files: Map<string, Uint8Array> }}
   */
  static parse(buffer) {
    const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

    // 1. Verify the complete fixed-size header before reading from it.
    if (data.length < this.HEADER_LENGTH) {
      this.failInvalid(
        `truncated header (expected at least ${this.HEADER_LENGTH} bytes, got ${data.length})`
      );
    }

    if (!this.isSng(data)) {
      this.failInvalid('missing SNGPKG magic identifier');
    }

    let offset = 6;

    // 2. Header: Version (uint32) + xorMask (16 bytes)
    const version = view.getUint32(offset, true);
    offset += 4;

    if (version !== this.SUPPORTED_VERSION) {
      this.failInvalid(
        `unsupported SNG version ${version}; only version ${this.SUPPORTED_VERSION} is supported`
      );
    }

    const xorMask = data.slice(offset, offset + 16);
    offset += 16;

    // 3. Metadata Section: metadataLen (uint64) + metadataCount (uint64)
    const metadataLen = this.readSafeUint64(
      view,
      offset,
      data.length,
      'metadataLen'
    );
    offset += 8;

    if (metadataLen < 8) {
      this.failInvalid('metadataLen must include the 8-byte metadataCount');
    }
    const metadataEnd = this.getSectionEnd(
      offset,
      metadataLen,
      data.length,
      'metadataLen'
    );

    const metadataCount = this.readSafeUint64(
      view,
      offset,
      metadataEnd,
      'metadataCount'
    );
    offset += 8;

    // Every metadata pair needs at least two int32 length fields.
    const maxMetadataCount = Math.floor((metadataEnd - offset) / 8);
    if (metadataCount > maxMetadataCount) {
      this.failInvalid(
        `metadataCount ${metadataCount} cannot fit inside metadataLen ${metadataLen}`
      );
    }

    const metadata = {};
    const textDecoder = new TextDecoder('utf-8', { fatal: true });

    for (let i = 0; i < metadataCount; i++) {
      this.ensureReadable(offset, 4, metadataEnd, `metadata key length #${i + 1}`);
      const keyLen = view.getInt32(offset, true);
      offset += 4;
      if (keyLen < 0) {
        this.failInvalid(`metadata key length #${i + 1} cannot be negative`);
      }
      const key = this.decodeString(
        data,
        offset,
        keyLen,
        textDecoder,
        metadataEnd,
        `metadata key #${i + 1}`
      );
      offset += keyLen;

      this.ensureReadable(offset, 4, metadataEnd, `metadata value length #${i + 1}`);
      const valLen = view.getInt32(offset, true);
      offset += 4;
      if (valLen < 0) {
        this.failInvalid(`metadata value length #${i + 1} cannot be negative`);
      }
      const val = this.decodeString(
        data,
        offset,
        valLen,
        textDecoder,
        metadataEnd,
        `metadata value #${i + 1}`
      );
      offset += valLen;

      if (Object.hasOwn(metadata, key)) {
        this.failInvalid(`duplicate metadata key "${key}"`);
      }
      Object.defineProperty(metadata, key, {
        value: val,
        enumerable: true,
        configurable: true,
        writable: true
      });
    }

    if (offset !== metadataEnd) {
      this.failInvalid(
        `metadataLen ${metadataLen} does not exactly match the encoded metadata entries`
      );
    }

    // 4. FileIndex Section: fileMetaLen (uint64) + fileCount (uint64)
    const fileMetaLen = this.readSafeUint64(
      view,
      offset,
      data.length,
      'fileMetaLen'
    );
    offset += 8;

    if (fileMetaLen < 8) {
      this.failInvalid('fileMetaLen must include the 8-byte fileCount');
    }
    const fileMetaEnd = this.getSectionEnd(
      offset,
      fileMetaLen,
      data.length,
      'fileMetaLen'
    );

    const fileCount = this.readSafeUint64(
      view,
      offset,
      fileMetaEnd,
      'fileCount'
    );
    offset += 8;

    // A FileMeta needs one filename length byte and two uint64 fields.
    const maxFileCount = Math.floor((fileMetaEnd - offset) / 17);
    if (fileCount > maxFileCount) {
      this.failInvalid(
        `fileCount ${fileCount} cannot fit inside fileMetaLen ${fileMetaLen}`
      );
    }

    const fileMetaList = [];
    for (let i = 0; i < fileCount; i++) {
      this.ensureReadable(offset, 1, fileMetaEnd, `filename length #${i + 1}`);
      const filenameLen = data[offset++];
      if (filenameLen === 0) {
        this.failInvalid(`filename #${i + 1} cannot be empty`);
      }
      const filename = this.decodeString(
        data,
        offset,
        filenameLen,
        textDecoder,
        fileMetaEnd,
        `filename #${i + 1}`
      );
      offset += filenameLen;

      const contentsLen = this.readSafeUint64(
        view,
        offset,
        fileMetaEnd,
        `contentsLen for "${filename}"`
      );
      offset += 8;

      const contentsIndex = this.readSafeUint64(
        view,
        offset,
        fileMetaEnd,
        `contentsIndex for "${filename}"`
      );
      offset += 8;

      fileMetaList.push({
        filename,
        contentsLen,
        contentsIndex
      });
    }

    if (offset !== fileMetaEnd) {
      this.failInvalid(
        `fileMetaLen ${fileMetaLen} does not exactly match the encoded file entries`
      );
    }

    // 5. FileData Section: fileDataLen (uint64)
    const fileDataLen = this.readSafeUint64(
      view,
      offset,
      data.length,
      'fileDataLen'
    );
    offset += 8;

    const fileDataStart = offset;
    const fileDataEnd = this.getSectionEnd(
      fileDataStart,
      fileDataLen,
      data.length,
      'fileDataLen'
    );
    if (fileDataEnd !== data.length) {
      this.failInvalid(
        `fileDataLen ${fileDataLen} leaves ${data.length - fileDataEnd} trailing container byte(s)`
      );
    }

    let expectedContentsIndex = fileDataStart;
    const filenames = new Set();
    for (const meta of fileMetaList) {
      if (filenames.has(meta.filename)) {
        this.failInvalid(`duplicate filename "${meta.filename}"`);
      }
      filenames.add(meta.filename);

      if (
        meta.contentsIndex < fileDataStart ||
        meta.contentsIndex > fileDataEnd
      ) {
        this.failInvalid(
          `contentsIndex for "${meta.filename}" is outside the FileData section`
        );
      }
      if (meta.contentsLen > fileDataEnd - meta.contentsIndex) {
        this.failInvalid(
          `contentsLen for "${meta.filename}" exceeds the FileData section`
        );
      }
      if (meta.contentsIndex < expectedContentsIndex) {
        this.failInvalid(
          `payload for "${meta.filename}" overlaps or is out of order in FileData`
        );
      }
      if (meta.contentsIndex > expectedContentsIndex) {
        this.failInvalid(
          `payload for "${meta.filename}" leaves an unindexed gap in FileData`
        );
      }
      expectedContentsIndex = meta.contentsIndex + meta.contentsLen;
    }

    if (expectedContentsIndex !== fileDataEnd) {
      this.failInvalid(
        `file payloads leave ${fileDataEnd - expectedContentsIndex} unindexed trailing FileData byte(s)`
      );
    }

    // Unmask files
    const files = new Map();
    for (const meta of fileMetaList) {
      const rawSlice = data.slice(meta.contentsIndex, meta.contentsIndex + meta.contentsLen);
      const unmasked = this.maskBuffer(rawSlice, xorMask);
      files.set(meta.filename, unmasked);
    }

    return {
      version,
      xorMask,
      metadata,
      files
    };
  }

  /**
   * Mask or Unmask buffer using SngFileFormat XOR algorithm.
   * The byte position resets to zero for every file payload.
   * xorKey = xorMask[i % 16] ^ (i & 0xFF)
   */
  static maskBuffer(srcBytes, xorMask) {
    const out = new Uint8Array(srcBytes.length);
    for (let i = 0; i < srcBytes.length; i++) {
      const xorKey = xorMask[i % 16] ^ (i & 0xff);
      out[i] = srcBytes[i] ^ xorKey;
    }
    return out;
  }

  /**
   * Repack metadata and files into an SNGPKG binary buffer.
   * 
   * @param {Object} pkg { version?: number, xorMask?: Uint8Array, metadata: Object, files: Map<string, Uint8Array> }
   * @returns {Uint8Array}
   */
  static generate(pkg) {
    const fail = message => {
      throw new Error(`Cannot generate .sng: ${message}`);
    };
    const checkedAdd = (total, amount, label) => {
      if (
        !Number.isSafeInteger(amount) ||
        amount < 0 ||
        total > Number.MAX_SAFE_INTEGER - amount
      ) {
        fail(`${label} exceeds JavaScript's safe integer range`);
      }
      return total + amount;
    };
    const validateString = (value, label) => {
      if (value.includes('\0')) {
        fail(`${label} contains a forbidden NULL character`);
      }
    };

    if (pkg === null || typeof pkg !== 'object') {
      fail('package must be an object');
    }

    const version = pkg.version === undefined
      ? this.SUPPORTED_VERSION
      : pkg.version;
    if (!Number.isInteger(version) || version < 0 || version > 0xffffffff) {
      fail('version must be a uint32 integer');
    }
    if (version !== this.SUPPORTED_VERSION) {
      fail(
        `unsupported SNG version ${version}; only version ${this.SUPPORTED_VERSION} is supported`
      );
    }

    const xorMask = pkg.xorMask === undefined
      ? new Uint8Array(16)
      : pkg.xorMask;
    if (!(xorMask instanceof Uint8Array) || xorMask.length !== 16) {
      fail('xorMask must be exactly 16 bytes');
    }
    if (pkg.xorMask === undefined) {
      // Generate random 16-byte mask if not present
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        crypto.getRandomValues(xorMask);
      } else {
        for (let i = 0; i < 16; i++) xorMask[i] = Math.floor(Math.random() * 256);
      }
    }

    const textEncoder = new TextEncoder();
    const metadata = pkg.metadata === undefined ? {} : pkg.metadata;
    const filesMap = pkg.files === undefined ? new Map() : pkg.files;

    if (
      metadata === null ||
      typeof metadata !== 'object' ||
      Array.isArray(metadata) ||
      metadata instanceof Map
    ) {
      fail('metadata must be an object with string keys');
    }
    if (!(filesMap instanceof Map)) {
      fail('files must be a Map of filenames to Uint8Array payloads');
    }

    // 1. Serialize Metadata entries
    const metaEntries = Object.entries(metadata);
    let metadataBodyBytes = 8; // metadataCount (uint64)
    const encodedMeta = [];

    for (const [k, v] of metaEntries) {
      if (k.length === 0) {
        fail('metadata keys cannot be empty');
      }
      if (typeof v !== 'string') {
        fail(`metadata value for "${k}" must be a string`);
      }
      if (v.length === 0) {
        fail(`metadata value for "${k}" cannot be empty`);
      }
      validateString(k, `metadata key "${k}"`);
      validateString(v, `metadata value for "${k}"`);
      const kBytes = textEncoder.encode(k);
      const vBytes = textEncoder.encode(v);
      if (kBytes.length > 0x7fffffff) {
        fail(`metadata key "${k}" exceeds the int32 length limit`);
      }
      if (vBytes.length > 0x7fffffff) {
        fail(`metadata value for "${k}" exceeds the int32 length limit`);
      }
      encodedMeta.push({ kBytes, vBytes });
      metadataBodyBytes = checkedAdd(
        metadataBodyBytes,
        4 + kBytes.length + 4 + vBytes.length,
        'metadata section'
      );
    }

    // 2. Serialize FileMeta entries
    let fileMetaBodyBytes = 8; // fileCount (uint64)
    const encodedFiles = [];
    let totalFileDataLen = 0;

    for (const [filename, fileBytes] of filesMap.entries()) {
      if (typeof filename !== 'string') {
        fail('every filename must be a string');
      }
      validateString(filename, `filename "${filename}"`);
      if (!(fileBytes instanceof Uint8Array)) {
        fail(`payload for "${filename}" must be a Uint8Array`);
      }

      const nameBytes = textEncoder.encode(filename);
      if (nameBytes.length === 0) {
        fail('filenames cannot be empty');
      }
      if (nameBytes.length > 0xff) {
        fail(
          `filename "${filename}" is ${nameBytes.length} UTF-8 bytes; the SNG limit is 255`
        );
      }
      encodedFiles.push({ filename, nameBytes, fileBytes });
      fileMetaBodyBytes = checkedAdd(
        fileMetaBodyBytes,
        1 + nameBytes.length + 8 + 8,
        'file index section'
      );
      totalFileDataLen = checkedAdd(
        totalFileDataLen,
        fileBytes.length,
        'file data section'
      );
    }

    // Compute Section Offsets
    // Header = 6 (magic) + 4 (version) + 16 (mask) = 26 bytes
    const headerLen = this.HEADER_LENGTH;
    const metadataSectionLen = checkedAdd(8, metadataBodyBytes, 'metadata section');
    const fileMetaSectionLen = checkedAdd(8, fileMetaBodyBytes, 'file index section');
    const fileDataHeaderLen = 8; // fileDataLen (8)

    let fileDataStartOffset = checkedAdd(
      headerLen,
      metadataSectionLen,
      'container header and metadata'
    );
    fileDataStartOffset = checkedAdd(
      fileDataStartOffset,
      fileMetaSectionLen,
      'container file index'
    );
    fileDataStartOffset = checkedAdd(
      fileDataStartOffset,
      fileDataHeaderLen,
      'container FileData header'
    );
    const totalSngSize = checkedAdd(
      fileDataStartOffset,
      totalFileDataLen,
      'container size'
    );

    let outBuffer;
    try {
      outBuffer = new Uint8Array(totalSngSize);
    } catch {
      fail(`container size ${totalSngSize} cannot be allocated`);
    }
    const view = new DataView(outBuffer.buffer, outBuffer.byteOffset, outBuffer.byteLength);

    let offset = 0;

    // Write Magic
    for (let i = 0; i < 6; i++) {
      outBuffer[offset++] = this.IDENTIFIER[i];
    }

    // Write Version
    view.setUint32(offset, version, true);
    offset += 4;

    // Write xorMask
    outBuffer.set(xorMask, offset);
    offset += 16;

    // Write Metadata Section
    view.setBigUint64(offset, BigInt(metadataBodyBytes), true);
    offset += 8;

    view.setBigUint64(offset, BigInt(encodedMeta.length), true);
    offset += 8;

    for (const item of encodedMeta) {
      view.setInt32(offset, item.kBytes.length, true);
      offset += 4;
      outBuffer.set(item.kBytes, offset);
      offset += item.kBytes.length;

      view.setInt32(offset, item.vBytes.length, true);
      offset += 4;
      outBuffer.set(item.vBytes, offset);
      offset += item.vBytes.length;
    }

    // Write FileIndex Section
    view.setBigUint64(offset, BigInt(fileMetaBodyBytes), true);
    offset += 8;

    view.setBigUint64(offset, BigInt(encodedFiles.length), true);
    offset += 8;

    let currentFileOffset = fileDataStartOffset;
    for (const f of encodedFiles) {
      outBuffer[offset++] = f.nameBytes.length;
      outBuffer.set(f.nameBytes, offset);
      offset += f.nameBytes.length;

      view.setBigUint64(offset, BigInt(f.fileBytes.length), true);
      offset += 8;

      view.setBigUint64(offset, BigInt(currentFileOffset), true);
      offset += 8;

      // Mask and write file bytes into FileData section
      const masked = this.maskBuffer(f.fileBytes, xorMask);
      outBuffer.set(masked, currentFileOffset);
      currentFileOffset += f.fileBytes.length;
    }

    // Write FileData Section Header
    view.setBigUint64(offset, BigInt(totalFileDataLen), true);
    offset += 8;

    if (offset !== fileDataStartOffset || currentFileOffset !== totalSngSize) {
      fail('internal section size calculation mismatch');
    }

    return outBuffer;
  }

  /**
   * Process a single .sng File/Blob, downchart, and return repackaged .sng Blob.
   * 
   * @param {File|Blob} sngFile 
   * @param {Object} options { forceReplace: boolean }
   * @param {Function} onProgress 
   */
  static async processSngFile(sngFile, options = {}, onProgress = () => {}) {
    const logs = [];
    const log = (msg) => { logs.push(msg); onProgress(msg); };

    log(`Opening SNG container: ${sngFile.name}...`);
    const arrayBuffer = await sngFile.arrayBuffer();
    const parsedSng = this.parse(arrayBuffer);

    log(`Parsed .sng container with ${parsedSng.files.size} files`);

    // Locate notes.chart or notes.mid
    let chartKey = null;
    let midiKey = null;
    const midiKeys = [];

    for (const filename of parsedSng.files.keys()) {
      const lower = filename.toLowerCase();
      if (lower.endsWith('.chart') && !chartKey) {
        chartKey = filename;
      } else if (lower.endsWith('.mid') || lower.endsWith('.midi')) {
        midiKeys.push(filename);
        if (!midiKey) midiKey = filename;
      }
    }

    let chartContent = '';
    const textDecoder = new TextDecoder('utf-8', { fatal: true });
    const textEncoder = new TextEncoder();

    if (!chartKey && midiKey) {
      log(`Converting MIDI (${midiKey}) to notes.chart...`);
      const midiData = parsedSng.files.get(midiKey);
      chartContent = MidiConverter.convert(midiData, parsedSng.metadata || {});
      chartKey = 'notes.chart';

      // Remove original MIDI files so game engine loads notes.chart
      for (const mk of midiKeys) {
        parsedSng.files.delete(mk);
      }
      log(`Generated notes.chart from MIDI and removed ${midiKeys.length} original MIDI file(s)`);
    } else if (chartKey) {
      log(`Reading chart: ${chartKey}...`);
      try {
        chartContent = textDecoder.decode(parsedSng.files.get(chartKey));
      } catch {
        throw new Error('Invalid UTF-8 in .chart file inside .sng package');
      }
    } else {
      throw new Error('No .chart or .mid found inside .sng package');
    }

    // Downchart
    log('Generating Hard, Medium, and Easy difficulties...');
    const result = DownchartEngine.processChart(chartContent, options);

    if (!result.modified) {
      log('ℹ Chart already has all difficulties or has no Expert track.');
    } else {
      const genSummary = result.stats.instruments
        .map(i => `${i.instrument}: +[${i.generated.join(', ')}]`)
        .join('; ');
      log(`✓ Generated difficulties: ${genSummary}`);
    }

    // Update chart file in files map
    parsedSng.files.set(chartKey, textEncoder.encode(result.chartText));

    // Parse chart for UI display
    const parsedChart = ChartParser.parse(result.chartText);

    // Merge metadata
    if (parsedSng.metadata) {
      if (parsedSng.metadata.name) parsedChart.song.name = parsedSng.metadata.name;
      if (parsedSng.metadata.artist) parsedChart.song.artist = parsedSng.metadata.artist;
      if (parsedSng.metadata.charter) parsedChart.song.charter = parsedSng.metadata.charter;
      if (parsedSng.metadata.album) parsedChart.song.album = parsedSng.metadata.album;
      if (parsedSng.metadata.year) parsedChart.song.year = parsedSng.metadata.year;
      if (parsedSng.metadata.genre) parsedChart.song.genre = parsedSng.metadata.genre;
    }

    // Generate output .sng
    log('Repacking .sng package...');
    const outputBuffer = this.generate(parsedSng);
    const outputBlob = new Blob([outputBuffer], { type: 'application/octet-stream' });

    log(`✓ Successfully processed ${sngFile.name}`);

    return {
      success: true,
      originalName: sngFile.name,
      outputBlob,
      chartText: result.chartText,
      songInfo: parsedChart,
      isSng: true,
      logs
    };
  }
}
