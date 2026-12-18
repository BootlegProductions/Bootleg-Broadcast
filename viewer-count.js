/* Only visible, playing top-level tabs participate. No cookies or ID reuse. */
(() => {
  const endpoint = globalThis.BOOTLEG_HOSTING?.presenceEndpoint;
  const badge = document.getElementById('viewer-count');
  let player = document.getElementById('player');
  if (!endpoint || !badge || !player || window.top !== window.self || !crypto.randomUUID) return;

  const session = crypto.randomUUID();
  const heartbeatMs = 60_000;
  let timer;
  let request;
  let playing = false;

  function active() {
    return playing && document.visibilityState === 'visible'
      && document.body.classList.contains('tv-powered-on') && !player.paused && !player.ended;
  }

  function stop() {
    clearTimeout(timer);
    request?.abort();
    badge.hidden = true;
  }

  async function update() {
    if (!active() || request) return;
    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), 8_000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        body: session,
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal: controller.signal
      });
      if (!response.ok) throw new Error('Viewer count unavailable');
      const { viewers } = await response.json();
      if (!Number.isSafeInteger(viewers) || viewers < 1) throw new Error('Invalid viewer count');
      if (active() && !controller.signal.aborted) {
        const label = viewers === 1 ? 'viewer' : 'viewers';
        badge.textContent = Number(viewers).toLocaleString('en-GB') + ' ' + label + ' now';
        badge.hidden = false;
      }
    } catch {
      badge.hidden = true;
    } finally {
      clearTimeout(timeout);
      request = null;
      // Retry slowly, especially if a channel change interrupted the request.
      if (active()) timer = setTimeout(update, controller.signal.aborted ? 5_000 : heartbeatMs);
    }
  }

  function resume() {
    if (!active() || request) return;
    clearTimeout(timer);
    void update();
  }

  function bindPlayer(node) {
    node.addEventListener('playing', () => {
      if (node !== player) return;
      playing = true;
      if (badge.hidden) resume();
    });
    for (const event of ['pause', 'ended', 'emptied', 'error']) {
      node.addEventListener(event, () => {
        if (node === player) { playing = false; stop(); }
      });
    }
  }
  const boundPlayers = new WeakSet([player]);
  bindPlayer(player);
  document.addEventListener('bootleg-active-player-change', () => {
    player = document.getElementById('player');
    playing = false;
    stop();
    if (!boundPlayers.has(player)) {
      boundPlayers.add(player);
      bindPlayer(player);
    }
  });
  document.addEventListener('visibilitychange', () => { if (active()) resume(); else stop(); });
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', resume);
})();
