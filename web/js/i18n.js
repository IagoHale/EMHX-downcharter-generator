/**
 * EMHX Downcharter — Internationalization (i18n) Engine
 * Supports English (en - default) and Brazilian Portuguese (pt-br).
 */

export const translations = {
  en: {
    'header.local': 'Local processing · no uploads',
    'help.open': 'About EMHX',
    'help.close': 'Close',
    'help.title': 'What does EMHX mean?',
    'help.intro': 'EMHX represents the four Clone Hero difficulties, from easiest to hardest: Easy, Medium, Hard, and eXpert. The X avoids confusion with the E used by Easy.',
    'help.flow': 'The script keeps Expert as the source and generates the three lower difficulties:',
    'help.easy': 'Quarter-note spacing, single notes, Blue and Orange remapped to Yellow, and open notes remapped to Green.',
    'help.medium': 'Eighth-note spacing, chords limited to two notes, Orange remapped to Blue, and open notes remapped to Green.',
    'help.hard': 'Sixteenth-note spacing, up to three attacks per beat, and chords limited to two notes. All five frets and open notes remain available.',
    'help.expert': 'The original source track. The script does not alter its notes.',
    'hero.taglineLead': 'Turn <span>Expert-Only Charts</span> into Full',
    'hero.sub': 'Choose an Expert-only song file. The tool generates Hard, Medium, and Easy, then lets you review and download the result.',
    'hero.formats': 'Supports .chart, .sng, .mid, .rb3con, .con and .zip',

    'dropzone.title': 'Choose a song file',
    'dropzone.help': 'Drag one file here or select it from your computer.',
    'dropzone.action': 'Drop your file here',
    'dropzone.subtitle': '.chart, .sng, .mid, .rb3con, .con or .zip',
    'btn.selectFile': 'Select file',

    'file.title': 'New EMHX file',
    'file.help': 'Check the selected file and follow its status here.',
    'file.selected': 'Selected file',
    'file.noFile': 'No file',
    'file.oneFile': '1 file',
    'btn.generateFile': 'Generate file',
    'btn.changeFile': 'Choose another file',
    'btn.clearFile': 'Remove file',
    'btn.download': 'Download',
    'tooltip.clearFile': 'Remove file',

    'status.pending': 'Pending',
    'status.processing': 'Processing…',
    'status.converting': 'Generating the EMHX file. This may take a few minutes.',
    'status.done': 'Ready to download',
    'status.error': 'Error: {msg}',

    'inspector.title': 'Review the result',
    'inspector.help': 'Compare the original Expert chart with Hard, Medium, or Easy on synchronized highways.',
    'inspector.instrument': 'Instrument',
    'inspector.original': 'Original',
    'inspector.generated': 'Generated',
    'inspector.compareDifficulty': 'Difficulty to compare with Expert',
    'inspector.expertHighway': 'Expert source highway',
    'inspector.generatedHighway': 'Generated difficulty highway',
    'inspector.emptyHighway': 'Your processed chart will appear here',
    'inspector.playWithAudio': 'Play or pause synchronized audio',
    'inspector.playChartOnly': 'Play or pause chart preview (no audio in this file)',

    'diff.expert': 'Expert',
    'diff.hard': 'Hard',
    'diff.medium': 'Medium',
    'diff.easy': 'Easy',

    'inst.Single': 'Lead Guitar',
    'inst.DoubleBass': 'Bass',
    'inst.DoubleRhythm': 'Rhythm',
    'inst.Drums': 'Drums',
    'inst.Keyboard': 'Keys',

    'stat.totalNotes': 'Total notes',
    'stat.chords': 'Chords',
    'stat.bpm': 'BPM',
    'stat.res': 'Resolution',

    'config.forceReplace': 'Overwrite existing lower difficulties',
    'config.slowerMedium': 'Slower Medium for fast songs',

    'footer.repository': 'Repository',
  },

  'pt-br': {
    'header.local': 'Processamento local · sem uploads',
    'help.open': 'Sobre EMHX',
    'help.close': 'Fechar',
    'help.title': 'O que significa EMHX?',
    'help.intro': 'EMHX representa as quatro dificuldades do Clone Hero, da mais fácil para a mais difícil: Easy, Medium, Hard e eXpert. O X evita confusão com o E usado por Easy.',
    'help.flow': 'O script mantém o Expert como fonte e gera as três dificuldades inferiores:',
    'help.easy': 'Espaçamento de semínimas, somente notas únicas, Blue e Orange convertidos em Yellow e notas abertas convertidas em Green.',
    'help.medium': 'Espaçamento de colcheias, acordes limitados a duas notas, Orange convertido em Blue e notas abertas convertidas em Green.',
    'help.hard': 'Espaçamento de semicolcheias, até três ataques por batida e acordes limitados a duas notas. Os cinco botões e as notas abertas continuam disponíveis.',
    'help.expert': 'A faixa original usada como fonte. O script não altera suas notas.',
    'hero.taglineLead': 'Transforme Seu <span>Chart Expert</span> em',
    'hero.sub': 'Escolha um arquivo de música apenas com Expert. A ferramenta gera Hard, Medium e Easy para você revisar e baixar o resultado.',
    'hero.formats': 'Compatível com .chart, .sng, .mid, .rb3con, .con e .zip',

    'dropzone.title': 'Escolha um arquivo de música',
    'dropzone.help': 'Arraste um arquivo aqui ou selecione-o no computador.',
    'dropzone.action': 'Solte seu arquivo aqui',
    'dropzone.subtitle': '.chart, .sng, .mid, .rb3con, .con ou .zip',
    'btn.selectFile': 'Selecionar arquivo',

    'file.title': 'Novo arquivo EMHX',
    'file.help': 'Confira o arquivo selecionado e acompanhe o status aqui.',
    'file.selected': 'Arquivo selecionado',
    'file.noFile': 'Nenhum arquivo',
    'file.oneFile': '1 arquivo',
    'btn.generateFile': 'Gerar arquivo',
    'btn.changeFile': 'Escolher outro arquivo',
    'btn.clearFile': 'Remover arquivo',
    'btn.download': 'Baixar',
    'tooltip.clearFile': 'Remover arquivo',

    'status.pending': 'Pendente',
    'status.processing': 'Processando…',
    'status.converting': 'Gerando o arquivo EMHX. Isso pode levar alguns minutos.',
    'status.done': 'Pronto para baixar',
    'status.error': 'Erro: {msg}',

    'inspector.title': 'Revise o resultado',
    'inspector.help': 'Compare o Expert original com Hard, Medium ou Easy em highways sincronizadas.',
    'inspector.instrument': 'Instrumento',
    'inspector.original': 'Original',
    'inspector.generated': 'Gerada',
    'inspector.compareDifficulty': 'Dificuldade para comparar com Expert',
    'inspector.expertHighway': 'Highway Expert original',
    'inspector.generatedHighway': 'Highway da dificuldade gerada',
    'inspector.emptyHighway': 'Seu chart processado aparecerá aqui',
    'inspector.playWithAudio': 'Reproduzir ou pausar o áudio sincronizado',
    'inspector.playChartOnly': 'Reproduzir ou pausar o chart (este arquivo não contém áudio)',

    'diff.expert': 'Expert',
    'diff.hard': 'Hard',
    'diff.medium': 'Medium',
    'diff.easy': 'Easy',

    'inst.Single': 'Guitarra Solo',
    'inst.DoubleBass': 'Baixo',
    'inst.DoubleRhythm': 'Guitarra Base',
    'inst.Drums': 'Bateria',
    'inst.Keyboard': 'Teclado',

    'stat.totalNotes': 'Total de notas',
    'stat.chords': 'Acordes',
    'stat.bpm': 'BPM',
    'stat.res': 'Resolução',

    'config.forceReplace': 'Sobrescrever dificuldades inferiores existentes',
    'config.slowerMedium': 'Medium mais lento em músicas rápidas',

    'footer.repository': 'Repositório',
  },
};

export class I18n {
  static currentLang = localStorage.getItem('ch_chart_fix_lang') || 'en';

  static onLanguageChange = null;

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
      el.title = this.t(el.dataset.i18nTitle);
    });

    document.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
      el.setAttribute('aria-label', this.t(el.dataset.i18nAriaLabel));
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      el.placeholder = this.t(el.dataset.i18nPlaceholder);
    });

    document.querySelectorAll('.lang-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.lang === this.currentLang);
    });
  }
}
