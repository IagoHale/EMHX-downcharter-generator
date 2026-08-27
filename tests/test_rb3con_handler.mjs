import test from 'node:test';
import assert from 'node:assert/strict';

import { DtaParser } from '../web/js/dta-parser.js';
import { Rb3ConHandler } from '../web/js/rb3con-handler.js';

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

test('Rb3ConHandler rejects invalid STFS packages before reading their file table', () => {
  assert.throws(
    () => Rb3ConHandler.parseStfs(new Uint8Array(32)),
    /too small/i,
  );

  const invalidMagic = new Uint8Array(0xC000);
  invalidMagic.set(new TextEncoder().encode('NOPE'));
  assert.throws(
    () => Rb3ConHandler.parseStfs(invalidMagic),
    /Unsupported package magic/,
  );
});

test('Rb3ConHandler encodes stereo audio as a valid PCM WAV', () => {
  const sampleRate = 44100;
  const left = new Float32Array(sampleRate);
  const right = new Float32Array(sampleRate);
  const wavBytes = Rb3ConHandler.encodeWav(left, right, sampleRate);
  assert.equal(wavBytes.length, 44 + sampleRate * 4);
  assert.equal(String.fromCharCode(...wavBytes.subarray(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...wavBytes.subarray(8, 12)), 'WAVE');
});
