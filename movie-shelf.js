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

  const controls = element('div', 'bezel-controls');
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Controls on the television');
  const bezelPower = button('bezel-power', '⏻', () => togglePower());
  bezelPower.setAttribute('aria-label', 'TV power');
  const bezelMute = button('bezel-mute', 'M', () => toggleMute());
  bezelMute.setAttribute('aria-label', 'Mute television');
  controls.append(bezelPower, bezelMute);
  const makePair = (label, minus, plus) => {
    const pair = element('div', 'bezel-pair');
    pair.append(element('span', 'bezel-label', label));
    const buttons = element('div', 'bezel-pair-buttons');
    const decrement = button('', '−', minus);
    decrement.setAttribute('aria-label', label + ' down');
    const increment = button('', '+', plus);
    increment.setAttribute('aria-label', label + ' up');
    buttons.append(decrement, increment);
    pair.append(buttons);
    return pair;
  };
  controls.append(
    makePair('CH', () => prevChannel(), () => nextChannel()),
    makePair('VOL', () => volumeDown(), () => volumeUp())
  );
  frame.append(controls);

  const cabinet = element('section', 'video-cabinet');
  cabinet.setAttribute('aria-label', 'VHS and DVD player');
  const display = element('div', 'vcr-display', 'TV · LIVE');
  const slot = element('div', 'vcr-slot');
  slot.setAttribute('aria-hidden', 'true');
  const tape = element('span', 'vcr-tape', 'VHS');
  slot.append(tape);
  const cabinetButtons = element('div', 'vcr-buttons');
  const eject = button('vcr-eject', '⏏ EJECT', ejectMovie);
  eject.disabled = true;
  const open = button('vcr-open', 'OPEN VIDEO SHELF', openShelf);
  cabinetButtons.append(open, eject);
  cabinet.append(display, slot, cabinetButtons);
  stage.append(cabinet);

  const info = element('div', 'vcr-screen-info');
  info.hidden = true;
  const screenTime = element('span', 'vcr-screen-time');
  info.append(element('span', '', '▶ TAPE'), screenTime);
  document.getElementById('screen').append(info);

  const dialog = element('dialog', 'movie-shelf');
  dialog.setAttribute('aria-labelledby', 'movie-shelf-title');
  const header = element('div', 'movie-shelf-header');
  const heading = element('h2', '', 'BOOTLEG VIDEO');
  heading.id = 'movie-shelf-title';
  const close = button('shelf-close', '×', () => dialog.close());
  close.setAttribute('aria-label', 'Close video shelf');
  header.append(heading, close);
  const subheading = element('p', 'shelf-subheading', 'Pick a case · Insert a tape · Eject back to live TV');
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
  const privacy = element('p', 'shelf-caption', 'Personal files stay on this device and are never uploaded. Starter films are sourced from documented releases.');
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
  dialog.append(header, subheading, toolbar, privacy, rail, nav, message);
  document.body.append(dialog);

  function motion() {
    return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }
  function openShelf() {
    lastOpener = document.activeElement;
    message.textContent = '';
    render();
    if (!dialog.open) dialog.showModal();
    search.focus();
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
      if (movie.source_page) {
        const credit = element('a', 'case-credit', movie.rights + ' · film source');
        credit.href = movie.source_page;
        credit.target = '_blank';
        credit.rel = 'noopener noreferrer';
        item.append(credit);
      }
      if (movie.cover_source) {
        const credit = element('a', 'case-credit', 'Artwork: archive still · public domain');
        credit.href = movie.cover_source;
        credit.target = '_blank';
        credit.rel = 'noopener noreferrer';
        item.append(credit);
      }
      rail.append(item);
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
    bezelMute.setAttribute('aria-pressed', String(player.muted));
    eject.disabled = !active;
    info.hidden = !active || !poweredOn;
    if (!active) {
      display.textContent = 'TV · LIVE';
      return;
    }
    const time = clock(player.currentTime);
    const loading = poweredOn && player.readyState === 0;
    const duration = clock(Number.isFinite(player.duration) ? player.duration : activeMovie.duration_seconds);
    display.textContent = loading ? 'LOADING TAPE… / ' + duration : (player.paused ? 'Ⅱ ' : '▶ ') + time + ' / ' + duration;
    screenTime.textContent = loading ? 'LOADING…' : time;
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
