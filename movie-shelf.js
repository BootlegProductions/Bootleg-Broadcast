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

  const playableCatalogue = (globalThis.BOOTLEG_SHELF_MOVIES || []).filter(movie =>
    movie.type === 'Movie' && movie.rights && movie.source_page && movie.url &&
    movie.duration_seconds > 0
  );
  const normalizeTitle = text => String(text || '').normalize('NFKD').toLowerCase()
    .replace(/\p{Mark}/gu, '').replace(/[^\p{Letter}\p{Number}]+/gu, '');
  const clearedTitles = new Set(playableCatalogue.map(movie => normalizeTitle(movie.title)));
  const caseStyles = ['copy', 'copy kraft', 'copy grey', 'copy white', 'copy black'];
  const catalogue = [
    ...playableCatalogue,
    ...(globalThis.BOOTLEG_SHELF_INDEX || [])
      .filter(movie => movie.type === 'Movie' && movie.title && !clearedTitles.has(normalizeTitle(movie.title)))
      .map((movie, index) => ({
        ...movie,
        catalogueOnly: true,
        case_style: index % 13 === 0 ? 'rental' : caseStyles[index % caseStyles.length]
      }))
  ];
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
  const inputButton = button('bezel-input', '', switchInput);
  inputButton.setAttribute('aria-label', 'TV / video input');
  inputButton.title = 'TV / video';
  const remoteInput = button('remote-btn', 'TV / AV', switchInput);
  remoteInput.id = 'video-input-button';
  remoteInput.title = 'Switch between broadcast and the video shelf';
  document.getElementById('broadcast-button')?.after(remoteInput);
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
    // The new landscape art keeps the entire left-hand shelf and VCR in view.
    // Match the exact CSS sizing; other seasons and portrait retain cover.
    const hasFloatingShelf = !portrait && document.body.dataset.season !== 'october';
    const scale = Math.max(width / art[0], height / art[1]);
    const drawnWidth = hasFloatingShelf ? Math.max(width, height * 16 / 9) : art[0] * scale;
    const drawnHeight = hasFloatingShelf ? height : art[1] * scale;
    const startX = hasFloatingShelf ? 0 : (width - drawnWidth) / 2;
    const startY = hasFloatingShelf ? 0 : (height - drawnHeight) / 2;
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
    cabinet.classList.toggle('floating-shelf-room', hasFloatingShelf);
    if (hasFloatingShelf) {
      // Source pixels in both of Oliver's 1920 × 1080 room images.
      const artworkBox = (x, y, w, h) => [x / 1920, y / 1080, w / 1920, h / 1080];
      bounds('shelf', artworkBox(54, 36, 638, 358));
      bounds('deck', artworkBox(180, 800, 302, 130));
      bounds('eject', artworkBox(140, 875, 36, 32));
    } else {
      bounds('shelf', portrait ? [0.07, 0.51, 0.86, 0.22] : [0.015, 0.22, 0.48, 0.57]);
      bounds('deck', portrait ? [0.53, 0.67, 0.29, 0.05] : [0.18, 0.81, 0.16, 0.045]);
      bounds('eject', portrait ? [0.72, 0.73, 0.20, 0.05] : [0.23, 0.88, 0.11, 0.05]);
    }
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
  const subheading = element('p', 'shelf-subheading', 'Slide the spines · Insert a playable tape or inspect a film');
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
  const discInput = element('input', '');
  discInput.type = 'file';
  discInput.multiple = true;
  discInput.accept = 'video/*,image/*,.mp4,.webm,.ogv,.mov,.m4v,.json';
  discInput.hidden = true;
  const addDisc = button('shelf-local', '+ MY DVD', () => discInput.click());
  toolbar.append(search, addLocal, addDisc, localInput, discInput);
  const privacy = element('p', 'shelf-caption', 'Catalogue cases link to programme details. Your own tapes stay on this device.');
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
  const discMenu = element('section', 'disc-menu');
  discMenu.hidden = true;
  discMenu.setAttribute('aria-label', 'DVD menu');
  const sleeveEditor = BootlegSleeveEditor.create({element, button, refresh: render});
  dialog.append(header, subheading, toolbar, privacy, rail, nav, message, credits, discMenu, sleeveEditor.details);
  document.body.append(dialog);

  function motion() {
    return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }
  function openShelf() {
    lastOpener = document.activeElement;
    hideDiscMenu();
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
  function switchInput() {
    if (activeMovie) ejectMovie();
    else if (Broadcast.mode() !== 'live') Broadcast.returnLive();
    else openShelf();
  }

  function hideDiscMenu() {
    dialog.classList.remove('show-disc-menu');
    discMenu.hidden = true;
    discMenu.replaceChildren();
    heading.textContent = 'BOOTLEG VIDEO';
  }

  function selectMovie(movie) {
    if (movie.disc) showDiscMenu(movie);
    else insertMovie(movie);
  }

  function showDiscMenu(movie) {
    dialog.classList.add('show-disc-menu');
    discMenu.hidden = false;
    discMenu.replaceChildren();
    heading.textContent = 'DVD VIDEO';
    const art = movie.disc.menuImage;
    if (art) {
      const image = element('img', 'disc-menu-art');
      image.src = art;
      image.alt = '';
      discMenu.append(image);
    }
    const content = element('div', 'disc-menu-content');
    content.append(element('h3', 'disc-title', movie.title));
    content.append(element('p', 'disc-menu-note', 'DVD MENU · Browser-compatible disc files'));
    const nav = element('div', 'disc-menu-options');
    const play = button('disc-menu-button', 'PLAY FILM', () => insertMovie(movie));
    nav.append(play);
    const makeOptions = (label, choices, text, action) => {
      if (!choices.length) {
        const unavailable = button('disc-menu-button', label, () => {});
        unavailable.disabled = true;
        unavailable.title = 'This disc has no compatible ' + label.toLowerCase();
        nav.append(unavailable);
        return;
      }
      const details = element('details', 'disc-menu-details');
      details.append(element('summary', '', label));
      for (const choice of choices) details.append(button('disc-menu-button', text(choice), () => action(choice)));
      nav.append(details);
    };
    makeOptions('SCENE SELECTION', movie.disc.chapters || [], chapter => clock(chapter.start) + '  ' + chapter.title,
      chapter => insertMovie(movie, {start: chapter.start}));
    makeOptions('SPECIAL FEATURES', movie.disc.extras || [], extra => extra.title,
      extra => insertMovie(movie, {url: extra.url, title: movie.title + ' · ' + extra.title}));
    const setup = button('disc-menu-button', 'AUDIO / SUBTITLES', () => {});
    setup.disabled = true;
    setup.title = 'DVD audio and subtitle menus are not available in this player.';
    nav.append(setup);
    nav.append(button('disc-menu-button', 'BACK TO SHELF', () => { hideDiscMenu(); search.focus(); }));
    content.append(nav);
    discMenu.append(content);
    play.focus();
  }

  function ejectMovie() {
    if (!activeMovie) return;
    activeMovie = null;
    updateDisplay();
    Broadcast.returnLive();
    showStatus('TAPE EJECTED · RETURNING TO LIVE', 1200);
  }
  function insertMovie(movie, selectionOptions = {}) {
    if (!schedule) {
      message.textContent = 'The live schedule is still loading. Try again in a moment.';
      return;
    }
    // The single existing player and on-demand engine handle recovery, power,
    // seek, pause and completion. Omit channel so the old channel stays tuned.
    const selection = {
      ...movie,
      url: selectionOptions.url || movie.url,
      title: selectionOptions.title || movie.title,
      type: 'Movie',
      show: movie.title,
      channel: undefined,
      shelfId: movie.id,
      loop: false,
      // Treat the selected file as a single complete segment. This avoids
      // applying live catalogue title-based alternate-source substitutions.
      mediaStart: selectionOptions.start || 0,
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
    showStatus((movie.disc ? 'DVD · ' : 'VHS · ') + selection.title, 1300);
    updateDisplay();
  }

  function showCatalogueDetails(movie) {
    const parts = [movie.title];
    const minutes = [...new Set((movie.durations_seconds || []).map(seconds => Math.round(seconds / 60)))];
    if (minutes.length > 1) parts.push(minutes[0] + '–' + minutes.at(-1) + ' min · versions vary');
    else if (minutes.length === 1) parts.push(minutes[0] + ' min');
    else parts.push('Runtime not recorded');
    if (movie.channels?.length) parts.push(movie.channels.join(' / '));
    parts.push((movie.source_count || 1) + ' catalogue source(s)');
    message.replaceChildren(element('strong', 'catalogue-detail', parts.join(' · ')));
    message.append(element('span', 'catalogue-detail', 'Browse the existing source record or insert your own compatible film.'));
    const lookupLink = (label, href) => {
      const link = element('a', 'case-credit', label);
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      message.append(link);
    };
    for (const title of movie.lookup_titles || []) {
      lookupLink('SOURCE LIBRARY — ' + title, 'sources.html?query=' + encodeURIComponent(title));
    }
    if (movie.origins?.includes('december')) {
      lookupLink('DECEMBER FILM SCHEDULE', 'https://github.com/BootlegProductions/Bootleg-Broadcast/blob/main/DECEMBER-LINEUP.md#feature-films-added-9-december');
    }
    if (!movie.lookup_titles?.length && movie.origins?.includes('holiday')) {
      lookupLink('HOLIDAY SCHEDULE', 'schedule-audit.html');
    }
    const local = button('shelf-local', 'INSERT MY OWN COPY', () => localInput.click());
    message.append(local);
    message.scrollIntoView?.({block: 'nearest', behavior: motion()});
  }

  function render() {
    const query = search.value.trim().toLowerCase();
    const normalizedQuery = normalizeTitle(query);
    message.replaceChildren();
    const rows = [...playableCatalogue, ...localMovies, ...catalogue.slice(playableCatalogue.length)]
      .filter(movie => !normalizedQuery || normalizeTitle([
        movie.title, ...(movie.lookup_titles || []), ...(movie.channels || [])
      ].join(' ')).includes(normalizedQuery));
    rail.replaceChildren();
    creditList.replaceChildren();
    sleeveEditor.updateRows(rows);
    for (const movie of rows) {
      const item = element('article', 'shelf-item');
      const cover = button('shelf-case ' + (movie.case_style || 'copy'), '', () => movie.catalogueOnly ? showCatalogueDetails(movie) : selectMovie(movie));
      cover.setAttribute('aria-label', (movie.catalogueOnly ? 'Inspect ' : 'Insert ') + movie.title);
      cover.append(element('span', 'case-top', movie.disc ? 'DVD · VIDEO' : movie.case_style === 'rental' ? 'BOOTLEG RENTAL' : 'VHS · VIDEO'));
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
        element('span', 'case-sticker', movie.catalogueOnly ? 'CATALOGUE' : movie.local ? 'YOUR COPY' : 'PLAYABLE'),
        element('span', 'case-duration', movie.duration_seconds ? Math.round(movie.duration_seconds / 60) + ' MIN' : movie.catalogueOnly ? 'RUNTIME ?' : 'LOCAL VIDEO')
      );
      sleeveEditor.applyToCase(movie, cover);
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
        const credit = element('a', 'case-credit', movie.cover_credit || 'Artwork: archive still · public domain');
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
    const playableCount = rows.filter(movie => !movie.catalogueOnly).length;
    count.textContent = rows.length + (rows.length === 1 ? ' film' : ' films') + ' · ' + playableCount + ' playable';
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

  async function addDiscFiles() {
    try {
      const movie = await BootlegDiscMenu.importDisc(discInput.files, file => {
        const url = URL.createObjectURL(file);
        localUrls.add(url);
        return url;
      });
      movie.id = 'local-disc-' + localMovies.length;
      localMovies.push(movie);
      search.value = '';
      render();
      showDiscMenu(movie);
    } catch (error) {
      message.textContent = error.message || 'Unable to open that disc.';
    } finally {
      discInput.value = '';
    }
  }

  function updateDisplay() {
    if (activeMovie && (Broadcast.mode() === 'live' || Broadcast.item()?.shelfId !== activeMovie.id)) {
      activeMovie = null;
    }
    const active = Boolean(activeMovie);
    remoteInput.textContent = active || Broadcast.mode() !== 'live' ? 'TV / AV · LIVE' : 'TV / AV';
    remoteInput.setAttribute('aria-pressed', String(active));
    tapeLabel.textContent = activeMovie?.disc ? 'DVD' : 'VHS';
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
  discInput.addEventListener('change', addDiscFiles);
  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.addEventListener('close', () => {
    hideDiscMenu();
    lastOpener?.focus();
  });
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
