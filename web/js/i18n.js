/**
 * Clone Hero Chart Fix — Internationalization (i18n) Engine
 * Supports English (en - default) and Brazilian Portuguese (pt-br).
 */

export const translations = {
  en: {
    // Hero
    'hero.tagline': 'Turn <span>Expert-Only Charts</span> into Full EMHX',
    'hero.sub': 'Automatic Moonscraper-accurate downcharting from Expert to Hard, Medium, and Easy. Runs 100% locally in your browser with zero server uploads.',
    'pill.formats': '.chart, .sng, .mid, .rb3con & .zip Support',
    'pill.privacy': '100% Client-Side & Private',
    'pill.engine': 'Moonscraper Downchart Algorithm',

    // Dropzone
    'dropzone.title': 'Drag & Drop Songs Here',
    'dropzone.subtitle': 'Drop individual <code>.chart</code>, <code>.sng</code>, <code>.mid</code>, <code>.rb3con</code>, <code>.zip</code> song packages, or select a folder',
    'btn.selectFiles': 'Select Files (.zip, .sng, .rb3con, .chart, .mid)',
    'btn.selectFolder': 'Select Song Folder',

    // Queue Panel
    'queue.title': 'Songs Queue',
    'queue.songsCount': '{n} song',
    'queue.songsCountPlural': '{n} songs',
    'queue.empty': 'No songs added yet. Drag and drop songs above.',
    'btn.processAll': 'Process All',
    'btn.downloadAll': 'Download All (ZIP)',
    'tooltip.clearQueue': 'Clear Queue',
    'tooltip.inspect': 'Inspect & Preview in Highway',
    'tooltip.download': 'Download Fixed File',
    'tooltip.remove': 'Remove',

    // Status Badges
    'status.pending': 'Pending',
    'status.processing': 'Processing...',
    'status.done': '✓ Fixed (EMHX)',
    'status.error': 'Error: {msg}',

    // Inspector
    'inspector.title': 'Live Chart Inspector & Highway',
    'inspector.noChart': 'No chart selected',
    'inspector.instrument': 'Instrument:',
    'inspector.demoTitle': 'Through the Fire and Flames (Demo Sample)',
    'inspector.emptyHighway': 'Load or drop a .chart / .sng / .mid / .zip file to inspect',

    // Difficulties
    'diff.expert': 'Expert',
    'diff.hard': 'Hard',
    'diff.medium': 'Medium',
    'diff.easy': 'Easy',

    // Instruments
    'inst.Single': 'Lead Guitar',
    'inst.DoubleBass': 'Bass',
    'inst.DoubleRhythm': 'Rhythm',
    'inst.Drums': 'Drums',
    'inst.Keyboard': 'Keys',

    // Stats
    'stat.totalNotes': 'Total Notes',
    'stat.chords': 'Chords',
    'stat.bpm': 'BPM',
    'stat.res': 'Resolution',

    // Config Panel
    'config.title': 'Downchart Generation Rules',
    'config.desc': 'Calculated according to Moonscraper standards: Medium limits to 8th notes and 2-note chords (remaps Orange 4 → Blue 3); Easy limits to quarter notes and 1 note (remaps Blue/Orange ≥3 → Yellow 2).',
    'config.forceReplace': 'Overwrite existing lower difficulties (Force Replace)',

    // Footer
    'footer.credits': 'Thanks to <a href="https://github.com/TuckerWarlock/clone-hero-tools" target="_blank" rel="noopener">TuckerWarlock/clone-hero-tools</a> (original repository) and <a href="https://github.com/IagoHale/EMHX-downcharter-generator" target="_blank" rel="noopener">IagoHale/EMHX-downcharter-generator</a> (this project).'
  },

  'pt-br': {
    // Hero
    'hero.tagline': 'Converta <span>Charts Só-Expert</span> em EMHX Completo',
    'hero.sub': 'Downcharting automático idêntico ao Moonscraper de Expert para Hard, Medium e Easy. Executa 100% no seu navegador com zero uploads.',
    'pill.formats': 'Suporte a .chart, .sng, .mid, .rb3con e .zip',
    'pill.privacy': '100% No Navegador & Privado',
    'pill.engine': 'Algoritmo de Downchart Moonscraper',

    // Dropzone
    'dropzone.title': 'Arraste & Solte as Músicas Aqui',
    'dropzone.subtitle': 'Solte arquivos <code>.chart</code>, <code>.sng</code>, <code>.mid</code>, <code>.rb3con</code>, <code>.zip</code> ou selecione uma pasta',
    'btn.selectFiles': 'Selecionar Arquivos (.zip, .sng, .rb3con, .chart, .mid)',
    'btn.selectFolder': 'Selecionar Pasta de Músicas',

    // Queue Panel
    'queue.title': 'Fila de Músicas',
    'queue.songsCount': '{n} música',
    'queue.songsCountPlural': '{n} músicas',
    'queue.empty': 'Nenhuma música adicionada ainda. Arraste arquivos acima.',
    'btn.processAll': 'Processar Todas',
    'btn.downloadAll': 'Baixar Todas (ZIP)',
    'tooltip.clearQueue': 'Limpar Fila',
    'tooltip.inspect': 'Inspecionar & Visualizar na Highway',
    'tooltip.download': 'Baixar Arquivo Corrigido',
    'tooltip.remove': 'Remover',

    // Status Badges
    'status.pending': 'Pendente',
    'status.processing': 'Processando...',
    'status.done': '✓ Corrigido (EMHX)',
    'status.error': 'Erro: {msg}',

    // Inspector
    'inspector.title': 'Inspetor de Chart & Highway em Tempo Real',
    'inspector.noChart': 'Nenhum chart selecionado',
    'inspector.instrument': 'Instrumento:',
    'inspector.demoTitle': 'Through the Fire and Flames (Exemplo Demo)',
    'inspector.emptyHighway': 'Carregue ou arraste um arquivo .chart / .sng / .mid / .zip para inspecionar',

    // Difficulties
    'diff.expert': 'Expert',
    'diff.hard': 'Hard',
    'diff.medium': 'Médio',
    'diff.easy': 'Fácil',

    // Instruments
    'inst.Single': 'Guitarra Solo',
    'inst.DoubleBass': 'Baixo',
    'inst.DoubleRhythm': 'Guitarra Base',
    'inst.Drums': 'Bateria',
    'inst.Keyboard': 'Teclado',

    // Stats
    'stat.totalNotes': 'Total de Notas',
    'stat.chords': 'Acordes',
    'stat.bpm': 'BPM',
    'stat.res': 'Resolução',

    // Config Panel
    'config.title': 'Regras de Geração de Downchart',
    'config.desc': 'Calculado de acordo com o padrão do Moonscraper: Médio limita a colcheias e acordes de 2 notas (remapeia Laranja 4 → Azul 3); Fácil limita a semínimas e 1 nota (remapeia Azul/Laranja ≥3 → Amarelo 2).',
    'config.forceReplace': 'Sobrescrever dificuldades inferiores existentes (Substituição Forçada)',

    // Footer
    'footer.credits': 'Agradecimentos a <a href="https://github.com/TuckerWarlock/clone-hero-tools" target="_blank" rel="noopener">TuckerWarlock/clone-hero-tools</a> (repositório original) e <a href="https://github.com/IagoHale/EMHX-downcharter-generator" target="_blank" rel="noopener">IagoHale/EMHX-downcharter-generator</a> (este projeto).'
  }
};

export class I18n {
  static currentLang = localStorage.getItem('ch_chart_fix_lang') || 'en';

  static onLanguageChange = null;

  static getLanguage() {
    return this.currentLang;
  }

  static setLanguage(lang) {
    if (translations[lang]) {
      this.currentLang = lang;
      localStorage.setItem('ch_chart_fix_lang', lang);
      this.applyTranslations();
      if (this.onLanguageChange) {
        this.onLanguageChange(lang);
      }
    }
  }

  static t(key, params = {}) {
    const dict = translations[this.currentLang] || translations.en;
    let text = dict[key] || translations.en[key] || key;
    for (const [k, v] of Object.entries(params)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
    }
    return text;
  }

  static applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.dataset.i18n;
      const translated = this.t(key);
      if (el.tagName === 'INPUT' && el.type === 'button') {
        el.value = translated;
      } else {
        el.innerHTML = translated;
      }
    });

    document.querySelectorAll('[data-i18n-title]').forEach(el => {
      const key = el.dataset.i18nTitle;
      el.title = this.t(key);
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.dataset.i18nPlaceholder;
      el.placeholder = this.t(key);
    });

    // Update active state in language selector buttons
    document.querySelectorAll('.lang-btn').forEach(btn => {
      if (btn.dataset.lang === this.currentLang) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }
}
