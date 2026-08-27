import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { DtaParser } from '../web/js/dta-parser.js';
import { Rb3ConHandler } from '../web/js/rb3con-handler.js';
import { MidiConverter } from '../web/js/midi-converter.js';
import { DownchartEngine } from '../web/js/downchart-engine.js';
import { ChartParser } from '../web/js/chart-parser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const sampleRb3ConPath = path.resolve(__dirname, '../Nova pasta/dingo_goldenhourv1.rb3con');

console.log('1. Testing DTA parser...');
const sampleDta = `
  (
    'my_test_song'
    ('name' "Test Song Name")
    ('artist' "Test Artist")
    ('album_name' "Test Album")
    ('year_released' 2024)
    ('author' "Test Charter")
    ('genre' 'rock')
    ('sub_genre' "subgenre_altrock")
    ('preview' 30000 60000)
    (
      'rank'
      ('guitar' 3)
      ('drum' 2)
      ('bass' 1)
      ('vocals' 4)
      ('keys' 5)
      ('band' 3)
    )
    (
      'song'
      (hopo_threshold 170)
      ('vocal_parts' 3)
    )
  )
`;

const meta = DtaParser.parse(sampleDta);
if (meta.name !== 'Test Song Name') throw new Error('DTA name failed');
if (meta.artist !== 'Test Artist') throw new Error('DTA artist failed');
if (meta.diff_guitar !== 3) throw new Error('DTA diff_guitar failed');

const ini = DtaParser.generateIni(meta);
if (!ini.includes('name = Test Song Name')) throw new Error('INI generation failed');
console.log('✓ DTA Parser & INI Generation passed.');

console.log('2. Testing RB3CON STFS parsing on real file...');
if (fs.existsSync(sampleRb3ConPath)) {
  const fileBytes = fs.readFileSync(sampleRb3ConPath);
  if (!Rb3ConHandler.isRb3Con(fileBytes)) throw new Error('isRb3Con failed');

  const { files, descriptor } = Rb3ConHandler.parseStfs(fileBytes);
  console.log(`✓ STFS parsed: ${files.size} files found.`);

  const dtaBuffer = files.get('songs.dta');
  const dtaText = new TextDecoder('utf-8').decode(dtaBuffer);
  const songMeta = DtaParser.parse(dtaText);
  console.log(`✓ Song metadata: "${songMeta.name}" by ${songMeta.artist} (Charter: ${songMeta.charter})`);
  if (songMeta.name !== 'golden hour') throw new Error('Golden hour song title mismatch');

  const midBuffer = files.get('dingo_goldenhourv1.mid');
  const midHeader = String.fromCharCode(...midBuffer.subarray(0, 4));
  if (midHeader !== 'MThd') throw new Error('MIDI header mismatch');
  console.log(`✓ MIDI track extracted (${midBuffer.length} bytes, header: ${midHeader})`);

  const moggBuffer = files.get('dingo_goldenhourv1.mogg');
  const oggBuffer = Rb3ConHandler.extractOggFromMogg(moggBuffer);
  const oggHeader = String.fromCharCode(...oggBuffer.subarray(0, 4));
  if (oggHeader !== 'OggS') throw new Error('OGG Vorbis header mismatch');
  console.log(`✓ MOGG converted to OGG Vorbis (${oggBuffer.length} bytes, header: ${oggHeader})`);

  console.log('3. Testing MIDI conversion & Downcharting...');
  const chartText = MidiConverter.convert(midBuffer, songMeta);
  console.log(`✓ Chart converted from MIDI (${chartText.length} chars)`);

  const downchartResult = DownchartEngine.processChart(chartText);
  console.log(`✓ Downchart engine processed chart (modified: ${downchartResult.modified})`);

  const parsedChart = ChartParser.parse(downchartResult.chartText || chartText);
  console.log(`✓ ChartParser parsed sections: ${Object.keys(parsedChart.sections).join(', ')}`);

  console.log('4. Testing WAV audio stem encoder...');
  const sampleRate = 44100;
  const left = new Float32Array(sampleRate);
  const right = new Float32Array(sampleRate);
  for (let i = 0; i < sampleRate; i++) {
    left[i] = Math.sin(2 * Math.PI * 440 * i / sampleRate);
    right[i] = Math.sin(2 * Math.PI * 880 * i / sampleRate);
  }
  const wavBytes = Rb3ConHandler.encodeWav(left, right, sampleRate);
  if (wavBytes.length !== 44 + sampleRate * 4) throw new Error('WAV length mismatch');
  console.log(`✓ WAV encoder generated valid 16-bit PCM RIFF audio (${wavBytes.length} bytes)`);
}

console.log('ALL TESTS PASSED SUCCESSFULLY!');
process.exit(0);
