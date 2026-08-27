import test from 'node:test';
import assert from 'node:assert/strict';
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

test('DtaParser parses S-expressions correctly', () => {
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
  assert.equal(meta.name, 'Test Song Name');
  assert.equal(meta.artist, 'Test Artist');
  assert.equal(meta.album, 'Test Album');
  assert.equal(meta.year, '2024');
  assert.equal(meta.charter, 'Test Charter');
  assert.equal(meta.genre, 'rock');
  assert.equal(meta.sub_genre, 'altrock');
  assert.equal(meta.preview_start_time, 30000);
  assert.equal(meta.diff_guitar, 3);
  assert.equal(meta.diff_drums, 2);
  assert.equal(meta.diff_bass, 1);
  assert.equal(meta.diff_vocals, 4);
  assert.equal(meta.diff_keys, 5);
  assert.equal(meta.diff_band, 3);
  assert.equal(meta.diff_vocals_harm, 3);
  assert.equal(meta.hopo_frequency, 170);

  const ini = DtaParser.generateIni(meta);
  assert.match(ini, /\[Song\]/);
  assert.match(ini, /name = Test Song Name/);
  assert.match(ini, /artist = Test Artist/);
  assert.match(ini, /charter = Test Charter/);
  assert.match(ini, /diff_guitar = 3/);
  assert.match(ini, /diff_drums = 2/);
  assert.match(ini, /diff_keys = 5/);
});

test('Rb3ConHandler parses STFS container from golden hour .rb3con', (t) => {
  if (!fs.existsSync(sampleRb3ConPath)) {
    t.skip('Sample .rb3con file not found');
    return;
  }

  const fileBytes = fs.readFileSync(sampleRb3ConPath);
  assert.equal(Rb3ConHandler.isRb3Con(fileBytes), true);

  const { files, descriptor } = Rb3ConHandler.parseStfs(fileBytes);
  assert.equal(descriptor.magic, 'CON ');
  assert.ok(files.size >= 3, 'Should extract at least songs.dta, .mid, and .mogg');

  // Verify songs.dta
  assert.ok(files.has('songs.dta'));
  const dtaBuffer = files.get('songs.dta');
  const dtaText = new TextDecoder('utf-8').decode(dtaBuffer);
  const meta = DtaParser.parse(dtaText);
  assert.equal(meta.name, 'golden hour');
  assert.equal(meta.artist, 'JVKE');
  assert.equal(meta.charter, 'dingo');

  // Verify MIDI file
  assert.ok(files.has('dingo_goldenhourv1.mid'));
  const midBuffer = files.get('dingo_goldenhourv1.mid');
  const midHeader = String.fromCharCode(...midBuffer.subarray(0, 4));
  assert.equal(midHeader, 'MThd');

  // Verify MOGG audio extraction to OGG
  assert.ok(files.has('dingo_goldenhourv1.mogg'));
  const moggBuffer = files.get('dingo_goldenhourv1.mogg');
  const oggBuffer = Rb3ConHandler.extractOggFromMogg(moggBuffer);
  const oggHeader = String.fromCharCode(...oggBuffer.subarray(0, 4));
  assert.equal(oggHeader, 'OggS');
  assert.ok(oggBuffer.length > 1000000, 'OGG audio should be over 1MB');

  // Verify MIDI-to-Chart and Downcharter
  const chartText = MidiConverter.convert(midBuffer, meta);
  assert.ok(chartText.includes('[Song]'));
  assert.ok(chartText.includes('[SyncTrack]'));

  const downchartResult = DownchartEngine.processChart(chartText);
  assert.ok(downchartResult.chartText.length > 0);

  const parsedChart = ChartParser.parse(downchartResult.chartText);
  assert.ok(parsedChart.sections);
  assert.ok(parsedChart.syncTrack.length > 0);

  // Verify WAV stem encoder
  const sampleRate = 44100;
  const left = new Float32Array(sampleRate);
  const right = new Float32Array(sampleRate);
  const wavBytes = Rb3ConHandler.encodeWav(left, right, sampleRate);
  assert.equal(wavBytes.length, 44 + sampleRate * 4);
  assert.equal(String.fromCharCode(...wavBytes.subarray(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...wavBytes.subarray(8, 12)), 'WAVE');
});
