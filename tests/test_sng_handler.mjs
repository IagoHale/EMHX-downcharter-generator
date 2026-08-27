import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

import { SngHandler } from '../web/js/sng-handler.js';

const MAGIC = Uint8Array.from([0x53, 0x4e, 0x47, 0x50, 0x4b, 0x47]);
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

async function loadBundledSngHandler() {
  const bundleUrl = new URL('../web/js/bundle.js', import.meta.url);
  const bundleSource = await readFile(bundleUrl, 'utf-8');
  const context = vm.createContext({
    Blob,
    DataView,
    Map,
    TextDecoder,
    TextEncoder,
    Uint8Array,
    console,
    crypto: globalThis.crypto,
    document: { addEventListener() {} },
    localStorage: {
      getItem() {
        return null;
      },
      setItem() {},
    },
    window: {},
  });

  vm.runInContext(bundleSource, context, { filename: bundleUrl.pathname });

  return context.CloneHeroTools.SngHandler;
}

function asBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return Uint8Array.from(value);
}

function concatBytes(...parts) {
  const normalized = parts.map(asBytes);
  const output = new Uint8Array(
    normalized.reduce((total, part) => total + part.length, 0),
  );

  let offset = 0;
  for (const part of normalized) {
    output.set(part, offset);
    offset += part.length;
  }

  return output;
}

/**
 * SNG reference masking from mdsitton/SngFileFormat.
 *
 * The byte index deliberately starts at zero for every file payload. This
 * helper is independent from SngHandler so parser/generator tests cannot pass
 * merely because both production methods share the same masking bug.
 */
function applyReferenceMask(payload, xorMask) {
  const source = asBytes(payload);
  const mask = asBytes(xorMask);
  assert.equal(mask.length, 16);

  const output = new Uint8Array(source.length);
  for (let i = 0; i < source.length; i++) {
    output[i] = source[i] ^ mask[i % 16] ^ (i & 0xff);
  }

  return output;
}

function encodeReferenceSng({ version = 1, xorMask, metadata = {}, files }) {
  const mask = asBytes(xorMask);
  assert.equal(mask.length, 16);
  assert.ok(files instanceof Map);

  const metadataEntries = Object.entries(metadata).map(([key, value]) => ({
    key: encoder.encode(key),
    value: encoder.encode(String(value)),
  }));
  const metadataBodyLength = metadataEntries.reduce(
    (length, entry) => length + 4 + entry.key.length + 4 + entry.value.length,
    8,
  );

  const fileEntries = [...files].map(([name, contents]) => {
    const encodedName = encoder.encode(name);
    assert.ok(encodedName.length <= 0xff);
    return {
      name,
      encodedName,
      contents: asBytes(contents),
    };
  });
  const fileIndexBodyLength = fileEntries.reduce(
    (length, entry) => length + 1 + entry.encodedName.length + 8 + 8,
    8,
  );
  const fileDataLength = fileEntries.reduce(
    (length, entry) => length + entry.contents.length,
    0,
  );

  const headerLength = 6 + 4 + 16;
  const metadataSectionLength = 8 + metadataBodyLength;
  const fileIndexSectionLength = 8 + fileIndexBodyLength;
  const fileDataStart =
    headerLength + metadataSectionLength + fileIndexSectionLength + 8;
  const output = new Uint8Array(fileDataStart + fileDataLength);
  const view = new DataView(output.buffer);

  let offset = 0;
  output.set(MAGIC, offset);
  offset += MAGIC.length;
  view.setUint32(offset, version, true);
  offset += 4;
  output.set(mask, offset);
  offset += mask.length;

  view.setBigUint64(offset, BigInt(metadataBodyLength), true);
  offset += 8;
  view.setBigUint64(offset, BigInt(metadataEntries.length), true);
  offset += 8;
  for (const entry of metadataEntries) {
    view.setInt32(offset, entry.key.length, true);
    offset += 4;
    output.set(entry.key, offset);
    offset += entry.key.length;
    view.setInt32(offset, entry.value.length, true);
    offset += 4;
    output.set(entry.value, offset);
    offset += entry.value.length;
  }

  view.setBigUint64(offset, BigInt(fileIndexBodyLength), true);
  offset += 8;
  view.setBigUint64(offset, BigInt(fileEntries.length), true);
  offset += 8;

  let contentsIndex = fileDataStart;
  for (const entry of fileEntries) {
    output[offset] = entry.encodedName.length;
    offset += 1;
    output.set(entry.encodedName, offset);
    offset += entry.encodedName.length;
    view.setBigUint64(offset, BigInt(entry.contents.length), true);
    offset += 8;
    view.setBigUint64(offset, BigInt(contentsIndex), true);
    offset += 8;

    output.set(applyReferenceMask(entry.contents, mask), contentsIndex);
    contentsIndex += entry.contents.length;
  }

  view.setBigUint64(offset, BigInt(fileDataLength), true);
  offset += 8;
  assert.equal(offset, fileDataStart);
  assert.equal(contentsIndex, output.length);

  return output;
}

function decodeReferenceSng(input) {
  const data = asBytes(input);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let offset = 0;

  assert.deepEqual(data.slice(offset, offset + MAGIC.length), MAGIC);
  offset += MAGIC.length;
  const version = view.getUint32(offset, true);
  offset += 4;
  const xorMask = data.slice(offset, offset + 16);
  offset += 16;

  const metadataLength = Number(view.getBigUint64(offset, true));
  offset += 8;
  const metadataEnd = offset + metadataLength;
  const metadataCount = Number(view.getBigUint64(offset, true));
  offset += 8;
  const metadata = {};
  for (let i = 0; i < metadataCount; i++) {
    const keyLength = view.getInt32(offset, true);
    offset += 4;
    const key = decoder.decode(data.slice(offset, offset + keyLength));
    offset += keyLength;
    const valueLength = view.getInt32(offset, true);
    offset += 4;
    const value = decoder.decode(data.slice(offset, offset + valueLength));
    offset += valueLength;
    metadata[key] = value;
  }
  assert.equal(offset, metadataEnd);

  const fileIndexLength = Number(view.getBigUint64(offset, true));
  offset += 8;
  const fileIndexEnd = offset + fileIndexLength;
  const fileCount = Number(view.getBigUint64(offset, true));
  offset += 8;
  const entries = [];
  for (let i = 0; i < fileCount; i++) {
    const nameLength = data[offset];
    offset += 1;
    const name = decoder.decode(data.slice(offset, offset + nameLength));
    offset += nameLength;
    const contentsLength = Number(view.getBigUint64(offset, true));
    offset += 8;
    const contentsIndex = Number(view.getBigUint64(offset, true));
    offset += 8;
    entries.push({ name, contentsLength, contentsIndex });
  }
  assert.equal(offset, fileIndexEnd);

  const fileDataLength = Number(view.getBigUint64(offset, true));
  offset += 8;
  const fileDataStart = offset;
  assert.equal(fileDataStart + fileDataLength, data.length);

  const files = new Map();
  for (const entry of entries) {
    assert.ok(entry.contentsIndex >= fileDataStart);
    assert.ok(entry.contentsIndex + entry.contentsLength <= data.length);
    const masked = data.slice(
      entry.contentsIndex,
      entry.contentsIndex + entry.contentsLength,
    );
    files.set(entry.name, applyReferenceMask(masked, xorMask));
  }

  return { version, xorMask, metadata, entries, files, fileDataStart };
}

function locateSections(input) {
  const data = asBytes(input);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  const metadataLengthOffset = 6 + 4 + 16;
  const metadataLength = Number(
    view.getBigUint64(metadataLengthOffset, true),
  );
  const metadataCountOffset = metadataLengthOffset + 8;
  const fileIndexLengthOffset = metadataCountOffset + metadataLength;
  const fileIndexLength = Number(
    view.getBigUint64(fileIndexLengthOffset, true),
  );
  const fileCountOffset = fileIndexLengthOffset + 8;

  let offset = fileCountOffset + 8;
  const fileCount = Number(view.getBigUint64(fileCountOffset, true));
  const entries = [];
  for (let i = 0; i < fileCount; i++) {
    const filenameLength = data[offset];
    offset += 1 + filenameLength;
    const contentsLengthOffset = offset;
    const contentsLength = Number(view.getBigUint64(offset, true));
    offset += 8;
    const contentsIndexOffset = offset;
    const contentsIndex = Number(view.getBigUint64(offset, true));
    offset += 8;
    entries.push({
      contentsLength,
      contentsLengthOffset,
      contentsIndex,
      contentsIndexOffset,
    });
  }

  const fileDataLengthOffset = fileCountOffset + fileIndexLength;
  const fileDataLength = Number(
    view.getBigUint64(fileDataLengthOffset, true),
  );
  const fileDataStart = fileDataLengthOffset + 8;

  return {
    entries,
    fileCountOffset,
    fileDataLength,
    fileDataLengthOffset,
    fileDataStart,
    fileIndexLength,
    fileIndexLengthOffset,
    metadataCountOffset,
    metadataLength,
    metadataLengthOffset,
  };
}

function validationFixture() {
  return encodeReferenceSng({
    xorMask: XOR_MASK,
    metadata: { name: 'Strict validation fixture' },
    files: new Map([
      ['notes.chart', encoder.encode('[ExpertSingle]\n{\n  0 = N 0 0\n}\n')],
      ['song.opus', Uint8Array.of(0x4f, 0x67, 0x67, 0x53, 0x01)],
    ]),
  });
}

const XOR_MASK = Uint8Array.from([
  0x10, 0x32, 0x54, 0x76, 0x98, 0xba, 0xdc, 0xfe,
  0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef,
]);

test('maskBuffer matches the per-file SNG XOR vector', () => {
  const payload = Uint8Array.from([
    0x53, 0x4e, 0x47, 0x50, 0x4b, 0x47, 0x00, 0xff,
    0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88,
    0x99, 0xaa, 0xbb, 0xcc,
  ]);
  const expectedMasked = Uint8Array.from([
    0x43, 0x7d, 0x11, 0x25, 0xd7, 0xf8, 0xda, 0x06,
    0x18, 0x08, 0x7c, 0x28, 0xd0, 0xc0, 0xb4, 0x68,
    0x99, 0x89, 0xfd, 0xa9,
  ]);

  const masked = SngHandler.maskBuffer(payload, XOR_MASK);
  assert.deepEqual(masked, expectedMasked);
  assert.deepEqual(SngHandler.maskBuffer(masked, XOR_MASK), payload);

  // A new payload must start with xorMask[0], regardless of container offset.
  assert.deepEqual(
    SngHandler.maskBuffer(Uint8Array.of(0x00, 0x00), XOR_MASK),
    Uint8Array.of(0x10, 0x33),
  );
});

test('parse accepts an official version 1 container with zero files', () => {
  const input = encodeReferenceSng({
    xorMask: XOR_MASK,
    metadata: {},
    files: new Map(),
  });

  const parsed = SngHandler.parse(input);
  assert.equal(parsed.version, 1);
  assert.deepEqual(parsed.metadata, {});
  assert.equal(parsed.files.size, 0);

  const regenerated = SngHandler.generate(parsed);
  const independentlyDecoded = decodeReferenceSng(regenerated);
  assert.equal(independentlyDecoded.version, 1);
  assert.equal(independentlyDecoded.files.size, 0);
  assert.equal(independentlyDecoded.fileDataStart, regenerated.length);
});

test('parse rejects a truncated fixed header with a clear error', () => {
  const input = validationFixture();
  assert.throws(
    () => SngHandler.parse(input.slice(0, SngHandler.HEADER_LENGTH - 1)),
    /Invalid \.sng file: truncated header/,
  );
});

test('parse rejects unsupported SNG versions', () => {
  const input = validationFixture();
  const corrupted = Uint8Array.from(input);
  new DataView(corrupted.buffer).setUint32(MAGIC.length, 2, true);

  assert.throws(
    () => SngHandler.parse(corrupted),
    /unsupported SNG version 2/,
  );
});

test('parse rejects uint64 values outside JavaScript safe integer range', () => {
  const input = validationFixture();
  const corrupted = Uint8Array.from(input);
  const { metadataLengthOffset } = locateSections(corrupted);
  new DataView(corrupted.buffer).setBigUint64(
    metadataLengthOffset,
    BigInt(Number.MAX_SAFE_INTEGER) + 1n,
    true,
  );

  assert.throws(
    () => SngHandler.parse(corrupted),
    /metadataLen exceeds JavaScript's safe integer range/,
  );
});

test('parse rejects an adulterated metadata section length', () => {
  const input = validationFixture();
  const corrupted = Uint8Array.from(input);
  const { metadataLength, metadataLengthOffset } = locateSections(corrupted);
  new DataView(corrupted.buffer).setBigUint64(
    metadataLengthOffset,
    BigInt(metadataLength + 1),
    true,
  );

  assert.throws(
    () => SngHandler.parse(corrupted),
    /metadataLen .*does not exactly match/,
  );
});

test('parse rejects an adulterated file-index section length', () => {
  const input = validationFixture();
  const corrupted = Uint8Array.from(input);
  const { fileIndexLength, fileIndexLengthOffset } = locateSections(corrupted);
  new DataView(corrupted.buffer).setBigUint64(
    fileIndexLengthOffset,
    BigInt(fileIndexLength + 1),
    true,
  );

  assert.throws(
    () => SngHandler.parse(corrupted),
    /fileMetaLen .*does not exactly match/,
  );
});

test('parse rejects an adulterated FileData section length', () => {
  const input = validationFixture();
  const corrupted = Uint8Array.from(input);
  const { fileDataLength, fileDataLengthOffset } = locateSections(corrupted);
  new DataView(corrupted.buffer).setBigUint64(
    fileDataLengthOffset,
    BigInt(fileDataLength - 1),
    true,
  );

  assert.throws(
    () => SngHandler.parse(corrupted),
    /fileDataLen .*trailing container byte/,
  );
});

test('parse rejects impossible entry counts before iterating them', () => {
  const input = validationFixture();
  const corruptedMetadata = Uint8Array.from(input);
  const metadataLayout = locateSections(corruptedMetadata);
  new DataView(corruptedMetadata.buffer).setBigUint64(
    metadataLayout.metadataCountOffset,
    100n,
    true,
  );
  assert.throws(
    () => SngHandler.parse(corruptedMetadata),
    /metadataCount 100 cannot fit/,
  );

  const corruptedFiles = Uint8Array.from(input);
  const fileLayout = locateSections(corruptedFiles);
  new DataView(corruptedFiles.buffer).setBigUint64(
    fileLayout.fileCountOffset,
    100n,
    true,
  );
  assert.throws(
    () => SngHandler.parse(corruptedFiles),
    /fileCount 100 cannot fit/,
  );
});

test('parse rejects negative metadata string lengths', () => {
  const input = validationFixture();
  const corrupted = Uint8Array.from(input);
  const { metadataCountOffset } = locateSections(corrupted);
  const firstKeyLengthOffset = metadataCountOffset + 8;
  new DataView(corrupted.buffer).setInt32(firstKeyLengthOffset, -1, true);

  assert.throws(
    () => SngHandler.parse(corrupted),
    /metadata key length #1 cannot be negative/,
  );
});

test('parse rejects invalid UTF-8 in container strings', () => {
  const input = validationFixture();
  const corrupted = Uint8Array.from(input);
  const { metadataCountOffset } = locateSections(corrupted);
  const firstKeyOffset = metadataCountOffset + 8 + 4;
  corrupted[firstKeyOffset] = 0xff;

  assert.throws(
    () => SngHandler.parse(corrupted),
    /metadata key #1 is not valid UTF-8/,
  );
});

test('parse rejects a payload index outside FileData', () => {
  const input = validationFixture();
  const corrupted = Uint8Array.from(input);
  const layout = locateSections(corrupted);
  new DataView(corrupted.buffer).setBigUint64(
    layout.entries[0].contentsIndexOffset,
    BigInt(layout.fileDataStart - 1),
    true,
  );

  assert.throws(
    () => SngHandler.parse(corrupted),
    /contentsIndex .* is outside the FileData section/,
  );
});

test('parse rejects a payload length outside FileData', () => {
  const input = validationFixture();
  const corrupted = Uint8Array.from(input);
  const layout = locateSections(corrupted);
  new DataView(corrupted.buffer).setBigUint64(
    layout.entries[0].contentsLengthOffset,
    BigInt(layout.fileDataLength + 1),
    true,
  );

  assert.throws(
    () => SngHandler.parse(corrupted),
    /contentsLen .* exceeds the FileData section/,
  );
});

test('parse rejects overlapping payloads', () => {
  const input = validationFixture();
  const corrupted = Uint8Array.from(input);
  const layout = locateSections(corrupted);
  const first = layout.entries[0];
  const second = layout.entries[1];
  new DataView(corrupted.buffer).setBigUint64(
    second.contentsIndexOffset,
    BigInt(first.contentsIndex + first.contentsLength - 1),
    true,
  );

  assert.throws(
    () => SngHandler.parse(corrupted),
    /payload .* overlaps or is out of order/,
  );
});

test('parse rejects unindexed trailing bytes inside FileData', () => {
  const input = validationFixture();
  const layout = locateSections(input);
  const corrupted = new Uint8Array(input.length + 1);
  corrupted.set(input);
  new DataView(corrupted.buffer).setBigUint64(
    layout.fileDataLengthOffset,
    BigInt(layout.fileDataLength + 1),
    true,
  );

  assert.throws(
    () => SngHandler.parse(corrupted),
    /file payloads leave 1 unindexed trailing FileData byte/,
  );
});

test('generate rejects filenames longer than 255 UTF-8 bytes', () => {
  const oversizedFilename = `${'é'.repeat(126)}.chart`;
  assert.ok(oversizedFilename.length <= 255);
  assert.ok(encoder.encode(oversizedFilename).length > 255);

  assert.throws(
    () => SngHandler.generate({
      version: 1,
      xorMask: XOR_MASK,
      metadata: {},
      files: new Map([[oversizedFilename, Uint8Array.of(1)]]),
    }),
    /the SNG limit is 255/,
  );
});

test('generate rejects metadata strings containing NULL characters', () => {
  assert.throws(
    () => SngHandler.generate({
      version: 1,
      xorMask: XOR_MASK,
      metadata: { name: 'invalid\0metadata' },
      files: new Map(),
    }),
    /metadata value .* contains a forbidden NULL character/,
  );
});

test('generate requires non-empty string metadata values', () => {
  assert.throws(
    () => SngHandler.generate({
      version: 1,
      xorMask: XOR_MASK,
      metadata: { '': 'value' },
      files: new Map(),
    }),
    /metadata keys cannot be empty/,
  );

  assert.throws(
    () => SngHandler.generate({
      version: 1,
      xorMask: XOR_MASK,
      metadata: { name: 42 },
      files: new Map(),
    }),
    /metadata value for "name" must be a string/,
  );

  assert.throws(
    () => SngHandler.generate({
      version: 1,
      xorMask: XOR_MASK,
      metadata: { name: '' },
      files: new Map(),
    }),
    /metadata value for "name" cannot be empty/,
  );
});

test('generate rejects unsupported SNG versions instead of defaulting them', () => {
  assert.throws(
    () => SngHandler.generate({
      version: 0,
      xorMask: XOR_MASK,
      metadata: {},
      files: new Map(),
    }),
    /unsupported SNG version 0/,
  );
});

test('parse reads an independently encoded multi-file SNG', () => {
  const chart = encoder.encode(
    '[Song]\n{\n  Name = "Synthetic"\n  Resolution = 192\n}\n' +
      '[ExpertSingle]\n{\n  0 = N 0 0\n}\n',
  );
  const audio = Uint8Array.from([
    0x4f, 0x67, 0x67, 0x53, 0x00, 0x02, 0x00, 0xff, 0x81, 0x42,
  ]);
  const input = encodeReferenceSng({
    xorMask: XOR_MASK,
    metadata: { name: 'Canção sintética', artist: 'Test Artist' },
    files: new Map([
      ['notes.chart', chart],
      ['song.opus', audio],
    ]),
  });

  const parsed = SngHandler.parse(input);

  assert.equal(parsed.version, 1);
  assert.deepEqual(parsed.xorMask, XOR_MASK);
  assert.deepEqual(parsed.metadata, {
    name: 'Canção sintética',
    artist: 'Test Artist',
  });
  assert.deepEqual([...parsed.files.keys()], ['notes.chart', 'song.opus']);
  assert.deepEqual(parsed.files.get('notes.chart'), chart);
  assert.deepEqual(parsed.files.get('song.opus'), audio);
});

test('generate remains spec-compatible when the first payload grows', () => {
  const originalChart = encoder.encode(
    '[Song]\n{\n  Resolution = 192\n}\n' +
      '[ExpertSingle]\n{\n  0 = N 0 0\n}\n',
  );
  const generatedDifficulties = encoder.encode(
    '[HardSingle]\n{\n  0 = N 0 0\n}\n' +
      '[MediumSingle]\n{\n  0 = N 0 0\n}\n' +
      '[EasySingle]\n{\n  0 = N 0 0\n}\n',
  );
  const expandedChart = concatBytes(originalChart, generatedDifficulties);
  const unchangedAudio = Uint8Array.from(
    { length: 513 },
    (_, index) => (index * 37 + 11) & 0xff,
  );

  const initialSng = encodeReferenceSng({
    xorMask: XOR_MASK,
    metadata: { name: 'Offset regression fixture' },
    files: new Map([
      ['notes.chart', originalChart],
      ['song.opus', unchangedAudio],
    ]),
  });
  const initialReference = decodeReferenceSng(initialSng);
  const packageToRegenerate = SngHandler.parse(initialSng);
  packageToRegenerate.files.set('notes.chart', expandedChart);

  const generatedSng = SngHandler.generate(packageToRegenerate);
  const generatedReference = decodeReferenceSng(generatedSng);

  const initialAudioEntry = initialReference.entries.find(
    (entry) => entry.name === 'song.opus',
  );
  const generatedAudioEntry = generatedReference.entries.find(
    (entry) => entry.name === 'song.opus',
  );
  assert.ok(initialAudioEntry);
  assert.ok(generatedAudioEntry);
  assert.equal(
    generatedAudioEntry.contentsIndex - initialAudioEntry.contentsIndex,
    expandedChart.length - originalChart.length,
  );
  assert.notEqual(
    generatedAudioEntry.contentsIndex % 16,
    initialAudioEntry.contentsIndex % 16,
  );

  assert.deepEqual(generatedReference.files.get('notes.chart'), expandedChart);
  assert.deepEqual(generatedReference.files.get('song.opus'), unchangedAudio);
  assert.deepEqual(generatedReference.metadata, packageToRegenerate.metadata);
});

test('the served bundle keeps the spec-compatible SNG implementation', async () => {
  const BundledSngHandler = await loadBundledSngHandler();
  const originalChart = encoder.encode('[ExpertSingle]\n{\n  0 = N 0 0\n}\n');
  const expandedChart = concatBytes(
    originalChart,
    encoder.encode('[HardSingle]\n{\n  0 = N 0 0\n}\nextra'),
  );
  const unchangedAudio = Uint8Array.from(
    { length: 67 },
    (_, index) => (index * 19 + 3) & 0xff,
  );
  const input = encodeReferenceSng({
    xorMask: XOR_MASK,
    metadata: { name: 'Served bundle fixture' },
    files: new Map([
      ['notes.chart', originalChart],
      ['song.opus', unchangedAudio],
    ]),
  });

  assert.deepEqual(
    BundledSngHandler.maskBuffer(
      Uint8Array.of(0x53, 0x4e, 0x47, 0x50),
      XOR_MASK,
    ),
    Uint8Array.of(0x43, 0x7d, 0x11, 0x25),
  );

  const parsed = BundledSngHandler.parse(input);
  assert.deepEqual(parsed.files.get('notes.chart'), originalChart);
  assert.deepEqual(parsed.files.get('song.opus'), unchangedAudio);
  parsed.files.set('notes.chart', expandedChart);

  const regenerated = BundledSngHandler.generate(parsed);
  const independentlyDecoded = decodeReferenceSng(regenerated);
  assert.deepEqual(
    independentlyDecoded.files.get('notes.chart'),
    expandedChart,
  );
  assert.deepEqual(
    independentlyDecoded.files.get('song.opus'),
    unchangedAudio,
  );
});

test('processSngFile converts MIDI to notes.chart, removes notes.mid, and propagates metadata', async () => {
  const header = [
    0x4d, 0x54, 0x68, 0x64,
    0x00, 0x00, 0x00, 0x06,
    0x00, 0x01,
    0x00, 0x02,
    0x01, 0xe0,
  ];
  const track1Body = [
    0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20,
    0x00, 0xff, 0x2f, 0x00,
  ];
  const track1 = [
    0x4d, 0x54, 0x72, 0x6b,
    0x00, 0x00, 0x00, track1Body.length,
    ...track1Body,
  ];
  const track2Name = encoder.encode('PART GUITAR');
  const track2Body = [
    0x00, 0xff, 0x03, track2Name.length, ...track2Name,
    0x00, 0x90, 0x60, 0x64,
    0x83, 0x60, 0x80, 0x60, 0x00,
    0x00, 0xff, 0x2f, 0x00,
  ];
  const track2 = [
    0x4d, 0x54, 0x72, 0x6b,
    0x00, 0x00, 0x00, track2Body.length,
    ...track2Body,
  ];
  const midiBytes = Uint8Array.from([...header, ...track1, ...track2]);
  const audioBytes = Uint8Array.of(1, 2, 3, 4);
  const vocalsBytes = Uint8Array.of(5, 6, 7, 8);

  const inputSng = encodeReferenceSng({
    xorMask: XOR_MASK,
    metadata: {
      name: 'MIDI SNG Test',
      artist: 'Rock Star',
      charter: 'Clone Charter',
    },
    files: new Map([
      ['notes.mid', midiBytes],
      ['song.opus', audioBytes],
      ['vocals.opus', vocalsBytes],
    ]),
  });

  const blob = new Blob([inputSng]);
  const result = await SngHandler.processSngFile(blob);

  assert.ok(result.audioBlob instanceof Blob);
  assert.match(result.audioBlob.type, /^audio\/ogg/);
  assert.deepEqual(new Uint8Array(await result.audioBlob.arrayBuffer()), audioBytes);
  assert.equal(result.audioBlobs.length, 2);
  assert.deepEqual(new Uint8Array(await result.audioBlobs[1].arrayBuffer()), vocalsBytes);

  const outputBuffer = await result.outputBlob.arrayBuffer();
  const parsedOut = decodeReferenceSng(outputBuffer);

  assert.equal(parsedOut.files.has('notes.mid'), false);
  assert.equal(parsedOut.files.has('notes.chart'), true);
  assert.deepEqual(parsedOut.files.get('song.opus'), audioBytes);
  assert.deepEqual(parsedOut.files.get('vocals.opus'), vocalsBytes);

  const chartText = decoder.decode(parsedOut.files.get('notes.chart'));
  assert.ok(chartText.includes('[ExpertSingle]'));
  assert.ok(chartText.includes('[HardSingle]'));
  assert.ok(chartText.includes('[MediumSingle]'));
  assert.ok(chartText.includes('[EasySingle]'));
  assert.ok(chartText.includes('Name = "MIDI SNG Test"'));
  assert.ok(chartText.includes('Artist = "Rock Star"'));
  assert.ok(chartText.includes('Charter = "Clone Charter"'));
});

test('DownchartEngine remaps open notes (lane 7) to Green (lane 0) on Medium and Easy', async () => {
  const { DownchartEngine } = await import('../web/js/downchart-engine.js');
  const chartInput = `[Song]
{
  Resolution = 192
}
[ExpertSingle]
{
  0 = N 7 0
  192 = N 4 0
  384 = N 7 96
}
`;

  const result = DownchartEngine.processChart(chartInput);
  const medNotes = DownchartEngine.downchartNotes('  0 = N 7 0\n  192 = N 4 0\n  384 = N 7 96', 'Medium', 192);
  assert.ok(medNotes.includes('0 = N 0 0'));
  assert.ok(medNotes.includes('192 = N 3 0'));
  assert.ok(medNotes.includes('384 = N 0 96'));
  assert.ok(!medNotes.includes('N 7'));

  const easyNotes = DownchartEngine.downchartNotes('  0 = N 7 0\n  192 = N 4 0\n  384 = N 7 96', 'Easy', 192);
  assert.ok(easyNotes.includes('0 = N 0 0'));
  assert.ok(easyNotes.includes('192 = N 2 0'));
  assert.ok(easyNotes.includes('384 = N 0 96'));
  assert.ok(!easyNotes.includes('N 7'));
});

test('DownchartEngine optionally gives Medium quarter-note spacing without changing its chord rules', async () => {
  const { DownchartEngine } = await import('../web/js/downchart-engine.js');
  const expertNotes = [
    '  0 = N 0 0',
    '  0 = N 1 0',
    '  96 = N 2 0',
    '  192 = N 3 0',
    '  192 = N 4 0',
    '  288 = N 1 0',
    '  384 = N 0 0',
  ].join('\n');

  const standard = DownchartEngine.downchartNotes(expertNotes, 'Medium', 192);
  const slower = DownchartEngine.downchartNotes(expertNotes, 'Medium', 192, { slowerMedium: true });

  assert.match(standard, /96 = N 2 0/);
  assert.doesNotMatch(slower, /96 = N|288 = N/);
  assert.match(slower, /0 = N 0 0/);
  assert.match(slower, /0 = N 1 0/);
  assert.match(slower, /192 = N 3 0/);
  assert.doesNotMatch(slower, /192 = N 4 0/);
});

test('audio preview keeps the main mix first and includes every stem', async () => {
  const { findPreviewAudioPath, findPreviewAudioPaths } = await import('../web/js/audio-preview.js');
  const paths = [
    'Artist - Song/guitar.ogg',
    'Artist - Song/song.mp3',
    'Artist - Song/song.ogg',
    'Artist - Song/vocals.ogg',
    'Artist - Song/preview.ogg',
    'Artist - Song/notes.chart',
  ];
  const selected = findPreviewAudioPath(paths);
  const selectedPaths = findPreviewAudioPaths(paths);

  assert.equal(selected, 'Artist - Song/song.ogg');
  assert.deepEqual(selectedPaths, [
    'Artist - Song/song.ogg',
    'Artist - Song/guitar.ogg',
    'Artist - Song/vocals.ogg',
  ]);
});

test('DownchartEngine makes Hard lighter while preserving five-fret and open-note play', async () => {
  const { DownchartEngine } = await import('../web/js/downchart-engine.js');
  const expertNotes = [
    '  0 = N 0 0',
    '  0 = N 2 0',
    '  0 = N 4 0',
    '  0 = N 5 0',
    '  48 = N 1 0',
    '  96 = N 2 0',
    '  144 = N 3 0',
    '  192 = N 7 0',
    '  216 = N 0 0',
    '  240 = N 4 0',
    '  288 = N 1 0',
    '  336 = N 2 0',
  ].join('\n');

  const hardLines = DownchartEngine.downchartNotes(expertNotes, 'Hard', 192).split('\n');

  assert.ok(hardLines.includes('  0 = N 0 0'));
  assert.ok(hardLines.includes('  0 = N 4 0'));
  assert.ok(hardLines.includes('  0 = N 5 0'));
  assert.ok(!hardLines.includes('  0 = N 2 0'));
  assert.ok(!hardLines.some(line => line.startsWith('  144 = N ')));
  assert.ok(!hardLines.some(line => line.startsWith('  216 = N ')));
  assert.ok(!hardLines.some(line => line.startsWith('  336 = N ')));
  assert.ok(hardLines.includes('  192 = N 7 0'));
  assert.ok(hardLines.includes('  240 = N 4 0'));
});

test('ZipHandler.processZipFile processes zip archives containing song.ini without ReferenceError', async () => {
  const { ZipHandler } = await import('../web/js/zip-handler.js');

  const filesMap = {
    'Pitty - Na Sua Estante/notes.chart': {
      async: async (type) => `[Song]\n{\n  Resolution = 192\n}\n[ExpertSingle]\n{\n  0 = N 0 0\n}\n`
    },
    'Pitty - Na Sua Estante/song.ini': {
      async: async (type) => `[song]\nname = Na Sua Estante\nartist = Pitty\n`
    },
    'Pitty - Na Sua Estante/song.ogg': {
      async: async (type) => type === 'uint8array' ? Uint8Array.of(9, 8, 7) : null
    },
    'Pitty - Na Sua Estante/vocals.ogg': {
      async: async (type) => type === 'uint8array' ? Uint8Array.of(6, 5, 4) : null
    }
  };

  const writtenFiles = {};
  const mockZip = {
    files: filesMap,
    file: (name, content) => { writtenFiles[name] = content; },
    remove: (name) => { delete filesMap[name]; },
    generateAsync: async () => new Blob(['mock-zip-binary'])
  };

  globalThis.window = globalThis.window || {};
  globalThis.window.JSZip = {
    loadAsync: async () => mockZip
  };

  const mockFile = { name: 'Pitty - Na Sua Estante (RanthFox).zip' };
  const result = await ZipHandler.processZipFile(mockFile);

  assert.equal(result.songInfo.song.name, 'Na Sua Estante');
  assert.equal(result.songInfo.song.artist, 'Pitty');
  assert.equal(result.audioBlob.type, 'audio/ogg');
  assert.deepEqual(new Uint8Array(await result.audioBlob.arrayBuffer()), Uint8Array.of(9, 8, 7));
  assert.equal(result.audioBlobs.length, 2);
  assert.deepEqual(new Uint8Array(await result.audioBlobs[1].arrayBuffer()), Uint8Array.of(6, 5, 4));
  assert.ok(writtenFiles['Pitty - Na Sua Estante/notes.chart'].includes('[HardSingle]'));
  assert.ok(writtenFiles['Pitty - Na Sua Estante/notes.chart'].includes('[MediumSingle]'));
  assert.ok(writtenFiles['Pitty - Na Sua Estante/notes.chart'].includes('[EasySingle]'));
});
