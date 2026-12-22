/* Optional, silent room lighting from Oliver's original animated backgrounds.
 * The static artwork is always available, including on mobile and data saver.
 */
(() => {
  'use strict';

  const room = document.getElementById('room-bg');
  if (!room || window.self !== window.top || new URLSearchParams(location.search).has('embed')) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  const video = document.createElement('video');
  video.className = 'room-motion';
  video.muted = true;
  video.defaultMuted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'none';
  video.setAttribute('aria-hidden', 'true');
  room.prepend(video);

  const sources = {
    regular: 'assets/background/desktop-room-flicker.mp4',
    december: 'assets/background/december-room-lights.mp4'
  };
  let currentSource = '';

  function syncMotion() {
    const season = document.body.dataset.season;
    const source = sources[season];
    const eligible = source && !document.body.classList.contains('mobile-scene') &&
      !reducedMotion.matches && !connection?.saveData;
    const visible = eligible && !document.hidden &&
      (season === 'december' || document.body.classList.contains('tv-powered-on'));

    if (currentSource && (!eligible || currentSource !== source)) {
      video.pause();
      video.classList.remove('room-motion-active');
      video.removeAttribute('src');
      video.load();
      currentSource = '';
    }

    if (!visible) {
      video.pause();
      video.classList.remove('room-motion-active');
      return;
    }

    if (currentSource !== source) {
      currentSource = source;
      video.src = source;
    }

    if (video.paused) {
      video.play().catch(() => video.classList.remove('room-motion-active'));
    }
  }

  video.addEventListener('playing', () => video.classList.add('room-motion-active'));
  video.addEventListener('error', () => video.classList.remove('room-motion-active'));
  video.addEventListener('waiting', () => video.classList.remove('room-motion-active'));

  // Wait until the room and the primary television player can initialise.
  function initialise() {
    new MutationObserver(syncMotion).observe(document.body, {
      attributes: true,
      attributeFilter: ['class', 'data-season']
    });
    document.addEventListener('visibilitychange', syncMotion);
    reducedMotion.addEventListener?.('change', syncMotion);
    connection?.addEventListener?.('change', syncMotion);
    syncMotion();
  }

  if ('requestIdleCallback' in window) {
    requestIdleCallback(initialise, { timeout: 3500 });
  } else {
    setTimeout(initialise, 1200);
  }
})();
