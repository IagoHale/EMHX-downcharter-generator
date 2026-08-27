/**
 * Clone Hero Chart Fix — Zip Handler & File System Processor
 * Unpacks, converts, downcharts, and repacks Clone Hero song packages in-memory.
 */

import { DownchartEngine } from './downchart-engine.js';
import { MidiConverter } from './midi-converter.js';
import { ChartParser } from './chart-parser.js';

export class ZipHandler {
  /**
   * Process a single Zip file (Blob/File).
   * 
   * @param {File|Blob} zipFile 
   * @param {Object} options { forceReplace: boolean }
   * @param {Function} onProgress 
   * @returns {Promise<{ success: boolean, originalName: string, outputBlob: Blob, songInfo: Object, log: string[] }>}
   */
  static async processZipFile(zipFile, options = {}, onProgress = () => {}) {
    const logs = [];
    const log = (msg) => { logs.push(msg); onProgress(msg); };

    log(`Opening zip archive: ${zipFile.name}...`);
    
    // JSZip is loaded globally or passed
    const JSZip = window.JSZip;
    if (!JSZip) {
      throw new Error('JSZip library is not loaded');
    }

    const zip = await JSZip.loadAsync(zipFile);
    const files = Object.keys(zip.files);

    log(`Found ${files.length} items in archive`);

    // Detect structure (flat or wrapped folder)
    let chartPath = null;
    let midiPath = null;
    let iniPath = null;
    const midiPaths = [];
    for (const f of files) {
      const lower = f.toLowerCase();
      if (lower.includes('__macosx/') || lower.includes('/.') || lower.startsWith('.')) {
        continue;
      }
      if (lower.endsWith('.chart') && !chartPath) {
        chartPath = f;
      } else if (lower.endsWith('.mid') || lower.endsWith('.midi')) {
        midiPaths.push(f);
        if (!midiPath) midiPath = f;
      } else if (lower.endsWith('song.ini') && !iniPath) {
        iniPath = f;
      }
    }

    let chartContent = '';
    let targetChartPath = chartPath;

    // 1. If no .chart found, convert MIDI to .chart
    if (!chartPath && midiPath) {
      log(`Converting MIDI (${midiPath}) to notes.chart...`);
      const songMeta = {};
      if (iniPath) {
        try {
          const iniText = await zip.files[iniPath].async('text');
          this._mergeIniMetadata(iniText, songMeta);
        } catch (e) {
          console.warn('Failed to parse song.ini for MIDI metadata:', e);
        }
      }

      const midiData = await zip.files[midiPath].async('uint8array');
      chartContent = MidiConverter.convert(midiData, songMeta);

      // Determine where to save notes.chart
      const dir = midiPath.includes('/') ? midiPath.substring(0, midiPath.lastIndexOf('/') + 1) : '';
      targetChartPath = `${dir}notes.chart`;

      // Remove all MIDI files so Clone Hero loads notes.chart instead of the old MIDI
      for (const mp of midiPaths) {
        zip.remove(mp);
      }
      log(`Generated notes.chart from MIDI and removed ${midiPaths.length} original MIDI file(s)`);
    } else if (chartPath) {
      log(`Reading existing chart: ${chartPath}...`);
      chartContent = await zip.files[chartPath].async('text');
    } else {
      throw new Error('No .chart or .mid file found in zip archive');
    }

    // 2. Run Downchart Engine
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

    // 3. Write updated notes.chart into zip
    zip.file(targetChartPath, result.chartText);

    // 4. Extract song metadata for UI display
    const parsedChart = ChartParser.parse(result.chartText);

    // If song.ini exists, optionally read extra metadata
    if (iniPath) {
      try {
        const iniText = await zip.files[iniPath].async('text');
        this._mergeIniMetadata(iniText, parsedChart.song);
      } catch (e) {
        console.warn('Failed to parse song.ini:', e);
      }
    }

    // 5. Generate output ZIP blob
    log('Repacking zip archive...');
    const outputBlob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    });

    log(`✓ Successfully processed ${zipFile.name}`);

    return {
      success: true,
      originalName: zipFile.name,
      outputBlob,
      chartText: result.chartText,
      songInfo: parsedChart,
      logs
    };
  }

  /**
   * Process a standalone .chart or .mid file without zip wrapper.
   */
  static async processSingleFile(file, options = {}) {
    const fileName = file.name.toLowerCase();

    if (fileName.endsWith('.chart')) {
      const chartText = await file.text();
      const result = DownchartEngine.processChart(chartText, options);
      const parsedChart = ChartParser.parse(result.chartText);
      const outputBlob = new Blob([result.chartText], { type: 'text/plain;charset=utf-8' });

      return {
        success: true,
        originalName: file.name,
        outputBlob,
        chartText: result.chartText,
        songInfo: parsedChart,
        isChartOnly: true
      };
    } else if (fileName.endsWith('.mid') || fileName.endsWith('.midi')) {
      const midiBuffer = await file.arrayBuffer();
      const rawChart = MidiConverter.convert(midiBuffer);
      const result = DownchartEngine.processChart(rawChart, options);
      const parsedChart = ChartParser.parse(result.chartText);
      const outputBlob = new Blob([result.chartText], { type: 'text/plain;charset=utf-8' });

      return {
        success: true,
        originalName: file.name.replace(/\.(mid|midi)$/i, '.chart'),
        outputBlob,
        chartText: result.chartText,
        songInfo: parsedChart,
        isChartOnly: true
      };
    } else {
      throw new Error('Unsupported file format. Please provide .chart, .mid, or .zip');
    }
  }

  /**
   * Merge song.ini metadata into song object.
   */
  static _mergeIniMetadata(iniText, songObj) {
    const lines = iniText.split(/\r?\n/);
    for (const line of lines) {
      const m = line.trim().match(/^([A-Za-z0-9_]+)\s*=\s*(.*)$/);
      if (m) {
        const key = m[1].toLowerCase();
        const val = m[2].trim();
        if (key === 'name' && val) songObj.name = val;
        else if (key === 'artist' && val) songObj.artist = val;
        else if (key === 'charter' && val) songObj.charter = val;
        else if (key === 'album' && val) songObj.album = val;
        else if (key === 'year' && val) songObj.year = val;
        else if (key === 'genre' && val) songObj.genre = val;
      }
    }
  }
}
