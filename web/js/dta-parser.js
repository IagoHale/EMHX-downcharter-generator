/**
 * Clone Hero Chart Fix — DTA Parser (Rock Band songs.dta)
 * Parses Rock Band S-expression metadata and generates standard Clone Hero song.ini files.
 */

export class DtaParser {
  /**
   * Tokenize DTA text into a stream of tokens.
   * Handles strings ('...', "..."), symbols, numbers, and parentheses.
   * Ignores comments (;, //, #).
   * 
   * @param {string} dtaText 
   * @returns {string[]}
   */
  static tokenize(dtaText) {
    const tokens = [];
    let i = 0;
    const len = dtaText.length;

    while (i < len) {
      const c = dtaText[i];

      // Whitespace
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
        i++;
        continue;
      }

      // Comments: ; or // or #
      if (c === ';' || c === '#' || (c === '/' && i + 1 < len && dtaText[i + 1] === '/')) {
        // Skip until newline
        while (i < len && dtaText[i] !== '\n' && dtaText[i] !== '\r') {
          i++;
        }
        continue;
      }

      // Block comments: /* ... */
      if (c === '/' && i + 1 < len && dtaText[i + 1] === '*') {
        i += 2;
        while (i + 1 < len && !(dtaText[i] === '*' && dtaText[i + 1] === '/')) {
          i++;
        }
        i += 2;
        continue;
      }

      // Parentheses
      if (c === '(' || c === ')') {
        tokens.push(c);
        i++;
        continue;
      }

      // Double-quoted string
      if (c === '"') {
        let str = '';
        i++; // skip opening quote
        while (i < len && dtaText[i] !== '"') {
          if (dtaText[i] === '\\' && i + 1 < len) {
            i++;
            if (dtaText[i] === 'n') str += '\n';
            else if (dtaText[i] === 't') str += '\t';
            else if (dtaText[i] === '"') str += '"';
            else if (dtaText[i] === '\\') str += '\\';
            else str += dtaText[i];
          } else {
            str += dtaText[i];
          }
          i++;
        }
        if (i < len && dtaText[i] === '"') i++; // skip closing quote
        tokens.push(`"${str}"`);
        continue;
      }

      // Single-quoted symbol/string
      if (c === "'") {
        let str = '';
        i++; // skip opening quote
        while (i < len && dtaText[i] !== "'") {
          if (dtaText[i] === '\\' && i + 1 < len) {
            i++;
            str += dtaText[i];
          } else {
            str += dtaText[i];
          }
          i++;
        }
        if (i < len && dtaText[i] === "'") i++; // skip closing quote
        tokens.push(str);
        continue;
      }

      // Identifiers / numbers / unquoted symbols
      let token = '';
      while (
        i < len &&
        dtaText[i] !== ' ' &&
        dtaText[i] !== '\t' &&
        dtaText[i] !== '\r' &&
        dtaText[i] !== '\n' &&
        dtaText[i] !== '(' &&
        dtaText[i] !== ')' &&
        dtaText[i] !== ';' &&
        dtaText[i] !== '#'
      ) {
        token += dtaText[i];
        i++;
      }
      if (token.length > 0) {
        tokens.push(token);
      }
    }

    return tokens;
  }

  /**
   * Parse token stream into S-expression AST (nested arrays).
   * 
   * @param {string[]} tokens 
   * @returns {Array}
   */
  static parseAst(tokens) {
    let cursor = 0;

    function parseNode() {
      if (cursor >= tokens.length) return null;
      const tok = tokens[cursor++];

      if (tok === '(') {
        const list = [];
        while (cursor < tokens.length && tokens[cursor] !== ')') {
          const item = parseNode();
          if (item !== null) list.push(item);
        }
        if (cursor < tokens.length && tokens[cursor] === ')') {
          cursor++; // consume ')'
        }
        return list;
      }

      if (tok.startsWith('"') && tok.endsWith('"')) {
        return tok.slice(1, -1);
      }

      return tok;
    }

    const root = [];
    while (cursor < tokens.length) {
      const node = parseNode();
      if (node !== null) root.push(node);
    }

    return root;
  }

  /**
   * Parse a Rock Band songs.dta text into a structured metadata object.
   * 
   * @param {string} dtaText 
   * @returns {Object}
   */
  static parse(dtaText) {
    const tokens = this.tokenize(dtaText);
    const ast = this.parseAst(tokens);

    // Find song node (often root[0] or nested inside root)
    let songNode = null;
    if (Array.isArray(ast) && ast.length > 0) {
      if (Array.isArray(ast[0])) {
        songNode = ast[0];
      } else {
        songNode = ast;
      }
    }

    const meta = {
      shortname: '',
      name: 'Unknown Title',
      artist: 'Unknown Artist',
      album: '',
      year: '',
      charter: '',
      genre: '',
      sub_genre: '',
      album_track: '',
      track_count: '',
      song_length: 0,
      preview_start_time: 0,
      preview_end_time: 0,
      hopo_frequency: 170,
      diff_band: -1,
      diff_guitar: -1,
      diff_bass: -1,
      diff_drums: -1,
      diff_keys: -1,
      diff_vocals: -1,
      diff_guitar_real: -1,
      diff_bass_real: -1,
      diff_drums_real: -1,
      diff_keys_real: -1,
      diff_vocals_harm: -1,
      loading_phrase: '',
      raw: {}
    };

    if (!songNode || !Array.isArray(songNode)) {
      return meta;
    }

    // First item in songNode is often the shortname symbol (e.g. 'dingo_goldenhourv1')
    if (typeof songNode[0] === 'string' && songNode[0] !== '(') {
      meta.shortname = songNode[0];
    }

    // Helper to walk DTA property pairs
    function extractProperties(nodes) {
      if (!Array.isArray(nodes)) return;

      for (const item of nodes) {
        if (!Array.isArray(item) || item.length < 2) continue;
        const key = String(item[0]).toLowerCase();
        const val = item[1];

        meta.raw[key] = val;

        switch (key) {
          case 'name':
            meta.name = String(val);
            break;
          case 'artist':
            meta.artist = String(val);
            break;
          case 'album_name':
            meta.album = String(val);
            break;
          case 'album_track_number':
          case 'track_number':
            meta.album_track = String(val);
            break;
          case 'year_released':
          case 'year_recorded':
            meta.year = String(val);
            break;
          case 'author':
          case 'charter':
          case 'author_name':
            meta.charter = String(val);
            break;
          case 'genre':
            meta.genre = String(val);
            break;
          case 'sub_genre':
            meta.sub_genre = String(val).replace(/^subgenre_/, '');
            break;
          case 'song_length':
            meta.song_length = parseInt(val, 10) || 0;
            break;
          case 'loading_phrase':
            meta.loading_phrase = String(val);
            break;
          case 'preview':
            if (Array.isArray(item) && item.length >= 3) {
              meta.preview_start_time = parseInt(item[1], 10) || 0;
              meta.preview_end_time = parseInt(item[2], 10) || 0;
            } else if (parseInt(val, 10)) {
              meta.preview_start_time = parseInt(val, 10);
            }
            break;
          case 'song':
            if (Array.isArray(val)) {
              extractSongBlock(item);
            }
            break;
          case 'rank':
            if (Array.isArray(item)) {
              extractRankBlock(item);
            }
            break;
          default:
            break;
        }
      }
    }

    function extractSongBlock(songBlock) {
      for (const prop of songBlock) {
        if (!Array.isArray(prop) || prop.length < 2) continue;
        const subKey = String(prop[0]).toLowerCase();
        const subVal = prop[1];
        if (subKey === 'hopo_threshold') {
          meta.hopo_frequency = parseInt(subVal, 10) || 170;
        }
        if (subKey === 'vocal_parts') {
          meta.diff_vocals_harm = parseInt(subVal, 10) || 1;
        }
        if (subKey === 'pans' && Array.isArray(subVal)) {
          meta.pans = subVal.map(p => parseFloat(p) || 0);
        }
        if (subKey === 'vols' && Array.isArray(subVal)) {
          meta.vols = subVal.map(v => parseFloat(v) || 0);
        }
        if (subKey === 'crowd_channels' && Array.isArray(subVal)) {
          meta.crowd_channels = subVal.map(c => parseInt(c, 10));
        }
        if (subKey === 'tracks') {
          meta.tracks = {};
          const trackList = Array.isArray(subVal) ? subVal : prop.slice(1);
          for (const tItem of trackList) {
            if (!Array.isArray(tItem) || tItem.length < 2) continue;
            const trackName = String(tItem[0]).toLowerCase();
            const chList = Array.isArray(tItem[1])
              ? tItem[1].map(c => parseInt(c, 10))
              : [parseInt(tItem[1], 10)];
            meta.tracks[trackName] = chList;
          }
        }
      }
    }

    function extractRankBlock(rankBlock) {
      for (const rankProp of rankBlock) {
        if (!Array.isArray(rankProp) || rankProp.length < 2) continue;
        const inst = String(rankProp[0]).toLowerCase();
        const rVal = parseInt(rankProp[1], 10) || 0;

        switch (inst) {
          case 'band': meta.diff_band = rVal; break;
          case 'guitar': meta.diff_guitar = rVal; break;
          case 'bass': meta.diff_bass = rVal; break;
          case 'drum':
          case 'drums': meta.diff_drums = rVal; break;
          case 'keys': meta.diff_keys = rVal; break;
          case 'vocals': meta.diff_vocals = rVal; break;
          case 'real_guitar': meta.diff_guitar_real = rVal; break;
          case 'real_bass': meta.diff_bass_real = rVal; break;
          case 'real_keys': meta.diff_keys_real = rVal; break;
          case 'real_drum':
          case 'real_drums': meta.diff_drums_real = rVal; break;
        }
      }
    }

    extractProperties(songNode);

    // If charter not specified, check if author tag exists or default
    if (!meta.charter && meta.raw.ugc_author) {
      meta.charter = String(meta.raw.ugc_author);
    }

    return meta;
  }

  /**
   * Generate a standard Clone Hero song.ini string from parsed DTA metadata.
   * 
   * @param {Object} meta 
   * @returns {string}
   */
  static generateIni(meta) {
    const lines = [
      '[Song]',
      `name = ${meta.name || 'Unknown Title'}`,
      `artist = ${meta.artist || 'Unknown Artist'}`
    ];

    if (meta.album) lines.push(`album = ${meta.album}`);
    if (meta.genre) lines.push(`genre = ${meta.genre}`);
    if (meta.sub_genre) lines.push(`sub_genre = ${meta.sub_genre}`);
    if (meta.year) lines.push(`year = ${meta.year}`);
    if (meta.charter) lines.push(`charter = ${meta.charter}`);
    if (meta.album_track) lines.push(`album_track = ${meta.album_track}`);
    if (meta.song_length) lines.push(`song_length = ${meta.song_length}`);
    if (meta.preview_start_time) lines.push(`preview_start_time = ${meta.preview_start_time}`);
    if (meta.loading_phrase) lines.push(`loading_phrase = ${meta.loading_phrase}`);
    if (meta.hopo_frequency) lines.push(`hopo_frequency = ${meta.hopo_frequency}`);

    // Diff ratings
    if (meta.diff_band >= 0) lines.push(`diff_band = ${meta.diff_band}`);
    if (meta.diff_guitar >= 0) lines.push(`diff_guitar = ${meta.diff_guitar}`);
    if (meta.diff_bass >= 0) lines.push(`diff_bass = ${meta.diff_bass}`);
    if (meta.diff_drums >= 0) lines.push(`diff_drums = ${meta.diff_drums}`);
    if (meta.diff_keys >= 0) lines.push(`diff_keys = ${meta.diff_keys}`);
    if (meta.diff_vocals >= 0) lines.push(`diff_vocals = ${meta.diff_vocals}`);
    if (meta.diff_guitar_real >= 0) lines.push(`diff_guitar_real = ${meta.diff_guitar_real}`);
    if (meta.diff_bass_real >= 0) lines.push(`diff_bass_real = ${meta.diff_bass_real}`);
    if (meta.diff_drums_real >= 0) lines.push(`diff_drums_real = ${meta.diff_drums_real}`);
    if (meta.diff_keys_real >= 0) lines.push(`diff_keys_real = ${meta.diff_keys_real}`);
    if (meta.diff_vocals_harm >= 0) lines.push(`diff_vocals_harm = ${meta.diff_vocals_harm}`);

    return lines.join('\n') + '\n';
  }
}
