/* A browser-friendly, local DVD menu descriptor. It does not read encrypted
 * discs or run the DVD virtual machine. Files never leave the visitor's tab. */
(() => {
  'use strict';

  const isVideo = file => file.type.startsWith('video/') ||
    /\.(mp4|webm|ogv|mov|m4v)$/i.test(file.name);
  const isImage = file => file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif)$/i.test(file.name);
  const titleFromFile = name => name.replace(/\.[^.]+$/, '');

  async function importDisc(files, makeUrl) {
    const list = Array.from(files);
    const videos = list.filter(isVideo);
    if (!videos.length) throw new Error('Select at least one browser-compatible video.');
    const manifestFile = list.find(file => file.name.toLowerCase() === 'disc.json');
    let manifest = {};
    if (manifestFile) {
      if (manifestFile.size > 128 * 1024) throw new Error('disc.json is too large.');
      try {
        manifest = JSON.parse(await manifestFile.text());
      } catch {
        throw new Error('disc.json is not valid JSON.');
      }
      if (!manifest || Array.isArray(manifest) || typeof manifest !== 'object') {
        throw new Error('disc.json must be a JSON object.');
      }
    }

    const main = manifest.film ? videos.find(file => file.name === manifest.film) : videos[0];
    if (!main) throw new Error('Select the exact main film named in disc.json.');
    const images = list.filter(isImage);
    const menuImage = manifest.menuImage ? images.find(file => file.name === manifest.menuImage) : images[0];
    const chapters = (Array.isArray(manifest.chapters) ? manifest.chapters : [])
      .filter(chapter => chapter && Number.isFinite(chapter.start) && chapter.start >= 0)
      .map(chapter => ({
        title: String(chapter.title || 'Chapter').slice(0, 100),
        start: chapter.start
      }))
      .sort((a, b) => a.start - b.start);

    const requestedExtras = Array.isArray(manifest.extras) ? manifest.extras : videos
      .filter(file => file !== main).map(file => ({file: file.name}));
    const extras = requestedExtras.filter(extra => extra && typeof extra.file === 'string')
      .map(extra => {
        const file = videos.find(candidate => candidate.name === extra.file && candidate !== main);
        return file ? {
          title: String(extra.title || titleFromFile(file.name)).slice(0, 120),
          url: makeUrl(file)
        } : null;
      }).filter(Boolean);

    return {
      title: String(manifest.title || titleFromFile(main.name)).slice(0, 180),
      type: 'Movie',
      url: makeUrl(main),
      local: true,
      case_style: 'dvd',
      disc: {
        chapters,
        extras,
        menuImage: menuImage ? makeUrl(menuImage) : null
      }
    };
  }

  globalThis.BootlegDiscMenu = {importDisc};
})();
