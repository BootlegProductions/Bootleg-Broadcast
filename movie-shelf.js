/* Bootleg Broadcast • a separate, opt-in film cabinet.
 * This never changes the shared live schedule. Media is either explicitly
 * cleared in movie-shelf-catalogue.js or selected from the visitor's device.
 */
(() => {
  'use strict';
  if (window.self !== window.top || new URLSearchParams(location.search).has('embed')) return;

  const frame = document.getElementById('tv-container');
  const stage = document.getElementById('stage');
  if (!frame || !stage || typeof Broadcast === 'undefined') return;

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const button = (className, label, action) => {
    const node = element('button', className, label);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  };
  const clock = seconds => {
    if (!Number.isFinite(seconds)) return '--:--';
    const n = Math.max(0, Math.floor(seconds));
    return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
      .map(part => String(part).padStart(2, '0')).join(':');
  };

  const catalogue = (globalThis.BOOTLEG_SHELF_MOVIES || []).filter(movie =>
    movie.type === 'Movie' && movie.rights && movie.source_page && movie.url &&
    movie.duration_seconds > 0
  );
  const localMovies = [];
  const localUrls = new Set();
  let activeMovie = null;
  let lastOpener = null;

  // Invisible click targets follow the controls already visible on each TV photo.
  const controls = element('div', 'bezel-controls');
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Controls on the television');
  const bezelPower = button('bezel-power', '', () => togglePower());
  bezelPower.setAttribute('aria-label', 'TV power');
  bezelPower.title = 'Power';
  const inputButton = button('bezel-input', '', () => activeMovie ? ejectMovie() : openShelf());
  inputButton.setAttribute('aria-label', 'TV / video input');
  inputButton.title = 'TV / video';
  const controlButtons = [
    ['bezel-volume-down', 'Volume down', () => volumeDown()],
    ['bezel-volume-up', 'Volume up', () => volumeUp()],
    ['bezel-channel-down', 'Channel down', () => prevChannel()],
    ['bezel-channel-up', 'Channel up', () => nextChannel()]
  ];
  controls.append(bezelPower, inputButton);
  for (const [className, label, action] of controlButtons) {
    const key = button(className, '', action);
    key.setAttribute('aria-label', label);
    key.title = label;
    controls.append(key);
  }
  frame.append(controls);

  // These hotspots sit on the shelf and VCR already photographed in the room.
  const cabinet = element('section', 'video-cabinet');
  cabinet.setAttribute('aria-label', 'Video collection');
  const display = element('div', 'vcr-display', 'TV · LIVE');
  display.setAttribute('role', 'status');
  const slot = element('div', 'vcr-slot');
  slot.setAttribute('aria-hidden', 'true');
  const tape = element('span', 'vcr-tape', 'VHS');
  slot.append(tape);
  const cabinetButtons = element('div', 'vcr-buttons');
  const eject = button('vcr-eject', 'EJECT', ejectMovie);
  eject.disabled = true;
  eject.setAttribute('aria-label', 'Eject tape and return to broadcast');
  const open = button('vcr-open', 'VIDEO LIBRARY', openShelf);
  open.setAttribute('aria-label', 'Browse the video shelf');
  open.title = 'Browse the video shelf';
  cabinetButtons.append(open, eject);
  cabinet.append(display, slot, cabinetButtons);
  stage.append(cabinet);

  // Match normalized coordinates to the cover-cropped original room photograph.
  function positionCabinet() {
    const {width, height} = stage.getBoundingClientRect();
    if (!width || !height) return;
    const portrait = document.body.classList.contains('scene-portrait');
    const seasonal = document.body.dataset.season === 'december';
    const phone = portrait && width <= 700;
    const art = portrait
      ? (phone ? (seasonal ? [941, 1672] : [1080, 1920]) : (seasonal ? [1086, 1448] : [1536, 2048]))
      : [1920, 1080];
    const scale = Math.max(width / art[0], height / art[1]);
    const drawnWidth = art[0] * scale;
    const drawnHeight = art[1] * scale;
    const startX = (width - drawnWidth) / 2;
    const startY = (height - drawnHeight) / 2;
    const bounds = (name, box) => {
      const [x, y, w, h] = box;
      const left = Math.max(0, startX + x * drawnWidth);
      const rawTop = Math.max(0, startY + y * drawnHeight);
      const top = name === 'shelf' ? rawTop : Math.min(rawTop, height - 32);
      const right = Math.min(width, startX + (x + w) * drawnWidth);
      const bottom = Math.min(height, Math.max(name === 'shelf' ? top : top + 24, startY + (y + h) * drawnHeight));
      cabinet.style.setProperty('--' + name + '-left', left + 'px');
      cabinet.style.setProperty('--' + name + '-top', top + 'px');
      cabinet.style.setProperty('--' + name + '-width', Math.max(0, right - left) + 'px');
      cabinet.style.setProperty('--' + name + '-height', Math.max(0, bottom - top) + 'px');
    };
    // The Christmas desktop has no upright shelf. Reuse the original
    // tablet cabinet's wood-and-DVD crop, mounted beside the TV.
    const hasPhotoShelf = !portrait && seasonal;
    open.classList.toggle('photo-shelf', hasPhotoShelf);
    if (hasPhotoShelf) {
      const tvLeft = frame.getBoundingClientRect().left - stage.getBoundingClientRect().left;
      // The foreground tape pile occupies the left edge. Keep the new
      // upright cabinet between that pile and the TV, with its right edge
      // disappearing behind the CRT and its base on the room's tabletop.
      const tapePileRight = Math.max(0, startX + drawnWidth * .285);
      const shelfWidth = Math.min(244, width * .19, Math.max(100, tvLeft - tapePileRight + 18));
      const shelfLeft = Math.max(10, tvLeft - shelfWidth + 18);
      const shelfHeight = shelfWidth * 505 / 490;
      const tableTop = Math.min(height - 42, Math.max(height * .62, startY + drawnHeight * .805));
      const shelfTop = Math.max(12, tableTop - shelfHeight);
      cabinet.style.setProperty('--shelf-left', shelfLeft + 'px');
      cabinet.style.setProperty('--shelf-top', shelfTop + 'px');
      cabinet.style.setProperty('--shelf-width', shelfWidth + 'px');
      cabinet.style.setProperty('--shelf-height', shelfHeight + 'px');
    } else {
      bounds('shelf', portrait ? [0.07, 0.51, 0.86, 0.22] : [0.015, 0.22, 0.48, 0.57]);
    }
    bounds('deck', portrait ? [0.53, 0.67, 0.29, 0.05] : [0.18, 0.81, 0.16, 0.045]);
    bounds('eject', portrait ? [0.72, 0.73, 0.20, 0.05] : [0.23, 0.88, 0.11, 0.05]);
  }
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(positionCabinet).observe(stage);
    new MutationObserver(positionCabinet).observe(document.body, {
      attributes: true, attributeFilter: ['class', 'data-season']
    });
    positionCabinet();
  }

  const info = element('div', 'vcr-screen-info');
  info.hidden = true;
  const screenTime = element('span', 'vcr-screen-time');
  const tapeLabel = element('span', 'vcr-label', 'VHS');
  info.append(tapeLabel, screenTime);
  document.getElementById('screen').append(info);

  const dialog = element('dialog', 'movie-shelf');
  dialog.setAttribute('aria-labelledby', 'movie-shelf-title');
  const header = element('div', 'movie-shelf-header');
  const heading = element('h2', '', 'BOOTLEG VIDEO');
  heading.id = 'movie-shelf-title';
  const close = button('shelf-close', '×', () => dialog.close());
  close.setAttribute('aria-label', 'Close video shelf');
  header.append(heading, close);
  const subheading = element('p', 'shelf-subheading', 'Slide along the spines · Select a film to play');
  const toolbar = element('div', 'shelf-toolbar');
  const search = element('input', 'shelf-search');
  search.type = 'search';
  search.placeholder = 'Find a film…';
  search.setAttribute('aria-label', 'Find a film');
  const localInput = element('input', '');
  localInput.type = 'file';
  localInput.accept = 'video/*,.mp4,.webm,.ogv,.mov,.m4v';
  localInput.multiple = true;
  localInput.hidden = true;
  const addLocal = button('shelf-local', '+ MY OWN FILMS', () => localInput.click());
  toolbar.append(search, addLocal, localInput);
  const privacy = element('p', 'shelf-caption', 'Your own tapes remain on this device.');
  const rail = element('div', 'shelf-rail');
  rail.setAttribute('aria-label', 'Movie cases');
  const previous = button('shelf-step', '‹', () => rail.scrollBy({left: -rail.clientWidth * .8, behavior: motion()}));
  previous.setAttribute('aria-label', 'Browse previous movie cases');
  const next = button('shelf-step', '›', () => rail.scrollBy({left: rail.clientWidth * .8, behavior: motion()}));
  next.setAttribute('aria-label', 'Browse next movie cases');
  const nav = element('div', 'shelf-nav');
  const count = element('span', 'shelf-count');
  count.setAttribute('role', 'status');
  nav.append(previous, count, next);
  const message = element('p', 'shelf-message');
  message.setAttribute('role', 'status');
  const credits = element('details', 'shelf-credits');
  credits.append(element('summary', '', 'Film and artwork credits'));
  const creditList = element('div', 'shelf-credit-list');
  credits.append(creditList);
  dialog.append(header, subheading, toolbar, privacy, rail, nav, message, credits);
  document.body.append(dialog);

  function motion() {
    return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }
  function openShelf() {
    lastOpener = document.activeElement;
    message.textContent = '';
    render();
    if (!dialog.open) {
      const area = open.getBoundingClientRect?.();
      if (area) {
        dialog.style.setProperty('--zoom-x', (area.left + area.width / 2) + 'px');
        dialog.style.setProperty('--zoom-y', (area.top + area.height / 2) + 'px');
      }
      dialog.showModal();
    }
    close.focus?.();
  }
  function ejectMovie() {
    if (!activeMovie) return;
    activeMovie = null;
    updateDisplay();
    Broadcast.returnLive();
    showStatus('TAPE EJECTED · RETURNING TO LIVE', 1200);
  }
  function insertMovie(movie) {
    if (!schedule) {
      message.textContent = 'The live schedule is still loading. Try again in a moment.';
      return;
    }
    // The single existing player and on-demand engine handle recovery, power,
    // seek, pause and completion. Omit channel so the old channel stays tuned.
    const selection = {
      ...movie,
      type: 'Movie',
      show: movie.title,
      channel: undefined,
      shelfId: movie.id,
      loop: false,
      // Treat the selected file as a single complete segment. This avoids
      // applying live catalogue title-based alternate-source substitutions.
      mediaStart: 0,
      mediaEnd: Infinity
    };
    Broadcast.chooseItem(selection);
    if (Broadcast.item()?.shelfId !== movie.id) {
      message.textContent = 'That video is unavailable. Try another tape.';
      return;
    }
    activeMovie = movie;
    dialog.close();
    slot.classList.remove('inserting');
    // Replay slot animation even on a consecutive insertion.
    void slot.offsetWidth;
    slot.classList.add('inserting');
    showStatus('VHS · ' + movie.title, 1300);
    updateDisplay();
  }

  function render() {
    const query = search.value.trim().toLowerCase();
    const rows = [...catalogue, ...localMovies]
      .filter(movie => movie.title.toLowerCase().includes(query));
    rail.replaceChildren();
    creditList.replaceChildren();
    for (const movie of rows) {
      const item = element('article', 'shelf-item');
      const cover = button('shelf-case ' + (movie.case_style || 'copy'), '', () => insertMovie(movie));
      cover.setAttribute('aria-label', 'Insert ' + movie.title);
      cover.append(element('span', 'case-top', movie.case_style === 'rental' ? 'BOOTLEG RENTAL' : 'VHS · VIDEO'));
      if (movie.cover) {
        const image = element('img', 'case-photo');
        image.src = movie.cover;
        image.alt = '';
        image.loading = 'lazy';
        image.referrerPolicy = 'no-referrer';
        image.addEventListener('error', () => {
          image.remove();
          cover.classList.add('copy');
        });
        cover.append(image);
      }
      cover.append(
        element('strong', 'case-title', movie.title),
        element('span', 'case-sticker', movie.local ? 'YOUR COPY' : 'REWIND ME'),
        element('span', 'case-duration', movie.duration_seconds ? Math.round(movie.duration_seconds / 60) + ' MIN' : 'LOCAL VIDEO')
      );
      item.append(cover);
      const creditRow = element('p', 'credit-row');
      if (movie.source_page) {
        const credit = element('a', 'case-credit', movie.rights + ' · film source');
        credit.href = movie.source_page;
        credit.target = '_blank';
        credit.rel = 'noopener noreferrer';
        creditRow.append(credit);
      }
      if (movie.cover_source) {
        const credit = element('a', 'case-credit', 'Artwork: archive still · public domain');
        credit.href = movie.cover_source;
        credit.target = '_blank';
        credit.rel = 'noopener noreferrer';
        creditRow.append(credit);
      }
      rail.append(item);
      if (movie.source_page) creditList.append(creditRow);
    }
    // Keep five spine positions visible; an empty slot is not a fake movie.
    if (!query && rows.length < 5) {
      for (let i = rows.length; i < 5; i++) {
        const empty = element('article', 'shelf-item empty-slot');
        if (i === rows.length) {
          const add = button('shelf-case copy shelf-add-tape', '', () => localInput.click());
          add.setAttribute('aria-label', 'Add your own film');
          add.append(element('span', 'case-top', 'VHS'), element('strong', 'case-title', '+ Your own tape'), element('span', 'case-sticker', 'ADD FILM'));
          empty.append(add);
        }
        rail.append(empty);
      }
    }
    count.textContent = rows.length + (rows.length === 1 ? ' film' : ' films');
    if (!rows.length) rail.append(element('p', 'shelf-empty', 'No matching films. Try another title or add your own video.'));
    rail.scrollLeft = 0;
  }

  function addFiles() {
    let added = 0;
    for (const file of localInput.files || []) {
      if (!file.type.startsWith('video/') && !/\.(mp4|webm|ogv|mov|m4v)$/i.test(file.name)) continue;
      const url = URL.createObjectURL(file);
      localUrls.add(url);
      localMovies.push({
        id: 'local-' + localMovies.length,
        title: file.name.replace(/\.[^.]+$/, ''),
        type: 'Movie',
        url,
        local: true,
        case_style: localMovies.length % 3 === 1 ? 'rental' : 'copy'
      });
      added++;
    }
    localInput.value = '';
    search.value = '';
    render();
    message.textContent = added ? added + ' personal film(s) added for this visit.' : 'Choose a browser-compatible video file.';
  }

  function updateDisplay() {
    if (activeMovie && (Broadcast.mode() === 'live' || Broadcast.item()?.shelfId !== activeMovie.id)) {
      activeMovie = null;
    }
    const active = Boolean(activeMovie);
    document.body.classList.toggle('movie-tape-loaded', active);
    bezelPower.setAttribute('aria-pressed', String(poweredOn));
    eject.disabled = !active;
    eject.hidden = !active;
    info.hidden = !active || !poweredOn;
    if (!active) {
      display.textContent = 'TV · LIVE';
      return;
    }
    const time = clock(player.currentTime);
    const loading = poweredOn && player.readyState === 0;
    const duration = clock(Number.isFinite(player.duration) ? player.duration : activeMovie.duration_seconds);
    display.textContent = loading ? 'LOADING TAPE… / ' + duration : (player.paused ? 'Ⅱ ' : '▶ ') + time + ' / ' + duration;
    screenTime.textContent = loading ? 'LOADING…' : time + ' / ' + duration;
  }

  search.addEventListener('input', render);
  localInput.addEventListener('change', addFiles);
  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.addEventListener('close', () => lastOpener?.focus());
  slot.addEventListener('animationend', () => slot.classList.remove('inserting'));
  for (const event of ['loadedmetadata', 'timeupdate', 'playing', 'pause', 'ended', 'emptied', 'volumechange']) {
    player.addEventListener(event, updateDisplay);
  }
  setInterval(updateDisplay, 500);
  window.addEventListener('pagehide', event => {
    if (!event.persisted) localUrls.forEach(url => URL.revokeObjectURL(url));
  });
  updateDisplay();
})();
