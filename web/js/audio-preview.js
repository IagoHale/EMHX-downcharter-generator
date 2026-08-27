const AUDIO_MIME_TYPES = {
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg; codecs=opus',
  '.wav': 'audio/wav',
};

function getExtension(path) {
  const match = String(path).toLowerCase().match(/\.[a-z0-9]+$/);
  return match ? match[0] : '';
}

export function findPreviewAudioPath(paths) {
  const extensionPriority = ['.ogg', '.opus', '.mp3', '.wav'];
  const namePriority = ['song', 'music', 'audio', 'backing'];

  return paths
    .filter(path => AUDIO_MIME_TYPES[getExtension(path)])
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
    })[0] || null;
}

export function createAudioPreviewBlob(data, path) {
  if (!data || !path) return null;
  const mimeType = AUDIO_MIME_TYPES[getExtension(path)];
  return mimeType ? new Blob([data], { type: mimeType }) : null;
}
