const AUDIO_MIME_TYPES = {
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
};

function getExtension(path) {
  const match = String(path).toLowerCase().match(/\.[a-z0-9]+$/);
  return match ? match[0] : '';
}

export function findPreviewAudioPaths(paths) {
  const extensionPriority = ['.ogg', '.opus', '.mp3', '.wav'];
  const namePriority = ['song', 'music', 'audio', 'backing'];
  const seenSources = new Set();

  return paths
    .filter(path => {
      const normalized = String(path).toLowerCase();
      const basename = normalized.split('/').pop();
      const extension = getExtension(basename);
      const stem = basename.slice(0, -extension.length);
      const isPreviewClip = stem === 'preview' || stem.startsWith('preview_') || stem.endsWith('_preview');
      return AUDIO_MIME_TYPES[extension] && !isPreviewClip;
    })
    .sort((left, right) => {
      const score = (path) => {
        const basename = String(path).toLowerCase().split('/').pop();
        const extension = getExtension(basename);
        const stem = basename.slice(0, -extension.length);
        const nameIndex = namePriority.indexOf(stem);
        const extensionIndex = extensionPriority.indexOf(extension);
        return (nameIndex === -1 ? namePriority.length : nameIndex) * 10 + extensionIndex;
      };
      return score(left) - score(right);
    })
    .filter(path => {
      const normalized = String(path).toLowerCase();
      const extension = getExtension(normalized);
      const sourceKey = normalized.slice(0, -extension.length);
      if (seenSources.has(sourceKey)) return false;
      seenSources.add(sourceKey);
      return true;
    });
}

export function findPreviewAudioPath(paths) {
  return findPreviewAudioPaths(paths)[0] || null;
}

export function createAudioPreviewBlob(data, path) {
  if (!data || !path) return null;
  const mimeType = AUDIO_MIME_TYPES[getExtension(path)];
  return mimeType ? new Blob([data], { type: mimeType }) : null;
}
