/* Optional, aggregate traffic analytics. Never include a Cloudflare API key. */
(() => {
    'use strict';

    // Use the public "token" from the dashboard's Web Analytics snippet.
    // An empty token leaves collection disabled.
    const token = 'ecb8111f6787488cbb2a22aca005db62';
    const preferenceKey = 'bootleg-broadcast-analytics-opt-out';
    const basePath = '/Bootleg-Broadcast/';
    const siteOrigin = 'https://bootlegproductions.github.io';

    if (window.top !== window.self || location.origin !== siteOrigin
        || !location.pathname.startsWith(basePath)) return;

    const controls = document.getElementById('traffic-privacy-controls');
    const checkbox = document.getElementById('traffic-opt-out');
    const status = document.getElementById('traffic-privacy-status');
    const browserOptOut = navigator.globalPrivacyControl === true
        || [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack]
            .some(value => value === '1' || value === 'yes');

    let optedOut = false;
    let storageAvailable = true;
    try {
        optedOut = localStorage.getItem(preferenceKey) === 'yes';
    } catch {
        storageAvailable = false;
    }

    if (controls && checkbox && status) {
        controls.hidden = false;
        checkbox.checked = optedOut || browserOptOut || !storageAvailable;
        checkbox.disabled = browserOptOut || !storageAvailable;

        function showStatus() {
            if (browserOptOut) {
                status.textContent = "Your browser's privacy signal opts you out.";
            } else if (!storageAvailable) {
                status.textContent = "Your browser doesn't allow preferences to be saved, so visits aren't counted.";
            } else if (!token) {
                status.textContent = "Visitor statistics aren't enabled yet. Your preference will still be saved.";
            } else {
                status.textContent = optedOut
                    ? "You're opted out on this browser. If you already have another Bootleg Broadcast tab open, reload it to apply the change there."
                    : "Your preference applies to this browser. This settings page isn't measured.";
            }
        }

        showStatus();
        checkbox.addEventListener('change', () => {
            try {
                if (checkbox.checked) localStorage.setItem(preferenceKey, 'yes');
                else localStorage.removeItem(preferenceKey);
                optedOut = checkbox.checked;
            } catch {
                checkbox.checked = true;
                checkbox.disabled = true;
                storageAvailable = false;
            }
            showStatus();
        });
    }

    // Never load a third-party script on the settings page.
    if (optedOut || browserOptOut || !storageAvailable || !/^[a-f0-9]{32}$/i.test(token)
        || location.pathname === basePath + 'traffic-privacy.html') return;

    const beacon = document.createElement('script');
    beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    beacon.async = true;
    beacon.referrerPolicy = 'no-referrer';
    beacon.dataset.cfBeacon = JSON.stringify({ token, spa: false });
    document.head.append(beacon);
})();
