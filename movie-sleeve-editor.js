/* Fit a scanned VHS wrap to the narrow spine of a case. The visitor's image
 * is decoded and cropped locally; neither the scan nor its crop is uploaded. */
(() => {
  'use strict';

  function create({element, button, refresh}) {
    const crops = new Map();
    let selectedFileUrl = null;
    let image = null;
    let generation = 0;
    const details = element('details', 'shelf-sleeve-editor');
    details.append(element('summary', '', 'Fit a scanned VHS sleeve'));
    details.append(element('p', '', 'Choose a film and a local full-cover scan, then adjust the spine crop. Your artwork stays in this tab.'));
    const films = element('select', 'shelf-search');
    films.setAttribute('aria-label', 'Film to receive the sleeve');
    const file = element('input', '');
    file.type = 'file';
    file.accept = 'image/png,image/jpeg,image/webp,image/gif';
    file.setAttribute('aria-label', 'Choose sleeve scan');
    const controls = element('div', 'sleeve-crop-controls');
    const canvas = element('canvas', 'sleeve-preview');
    canvas.width = 150;
    canvas.height = 880;
    canvas.setAttribute('aria-label', 'Spine crop preview');
    const slider = (label, min, max, value) => {
      const row = element('label', '', label);
      const input = element('input', '');
      input.type = 'range';
      input.min = min;
      input.max = max;
      input.value = value;
      row.append(input);
      controls.append(row);
      return input;
    };
    const centre = slider('Spine centre', 0, 100, 50);
    const width = slider('Spine width', 3, 100, 14);
    const top = slider('Trim top', 0, 25, 0);
    const bottom = slider('Trim bottom', 0, 25, 0);
    const presets = element('div', 'sleeve-actions');
    const preset = (label, x, w) => button('shelf-local', label, () => {
      centre.value = x;
      width.value = w;
      top.value = 0;
      bottom.value = 0;
      paint();
    });
    presets.append(preset('WRAP ONLY', 50, 14), preset('WRAP + TAPE', 35, 10), preset('SPINE ONLY', 50, 100));
    const status = element('p', 'shelf-message');
    status.setAttribute('role', 'status');
    const apply = button('shelf-local', 'APPLY SPINE', () => activateCrop());
    const download = button('shelf-local', 'SAVE CROP', () => {
      if (!image) return;
      const link = element('a', '');
      link.href = canvas.toDataURL('image/png');
      link.download = 'VHS-spine-' + (films.selectedOptions[0]?.textContent || 'crop').replace(/[^a-z0-9-]/gi, '-') + '.png';
      link.click();
    });
    apply.disabled = true;
    download.disabled = true;
    const actions = element('div', 'sleeve-actions');
    actions.append(apply, download);
    details.append(films, file, presets, canvas, controls, actions, status);

    function paint() {
      if (!image) return;
      const w = Math.max(1, image.naturalWidth * Number(width.value) / 100);
      const x = Math.max(0, Math.min(image.naturalWidth - w, image.naturalWidth * Number(centre.value) / 100 - w / 2));
      const y = image.naturalHeight * Number(top.value) / 100;
      const h = Math.max(1, image.naturalHeight - y - image.naturalHeight * Number(bottom.value) / 100);
      canvas.getContext('2d').drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
    }
    function activateCrop() {
      if (!image || !films.value) return;
      crops.set(films.value, canvas.toDataURL('image/png'));
      refresh();
      status.textContent = 'Spine fitted for this visit.';
    }
    file.addEventListener('change', () => {
      const selected = file.files?.[0];
      if (!selected) return;
      if (selected.size > 20 * 1024 * 1024) {
        status.textContent = 'Choose a scan under 20 MB.';
        return;
      }
      const current = ++generation;
      if (selectedFileUrl) URL.revokeObjectURL(selectedFileUrl);
      selectedFileUrl = URL.createObjectURL(selected);
      image = null;
      apply.disabled = true;
      download.disabled = true;
      const loading = new Image();
      loading.onload = () => {
        if (generation !== current) return;
        image = loading;
        paint();
        apply.disabled = false;
        download.disabled = false;
        status.textContent = 'Adjust the crop until only the spine is visible.';
      };
      loading.onerror = () => {
        if (generation === current) status.textContent = 'This image could not be opened.';
      };
      loading.src = selectedFileUrl;
    });
    for (const input of [centre, width, top, bottom]) input.addEventListener('input', paint);
    window.addEventListener('pagehide', event => {
      if (!event.persisted && selectedFileUrl) URL.revokeObjectURL(selectedFileUrl);
    });

    function updateRows(rows) {
      const old = films.value;
      films.replaceChildren();
      for (const movie of rows) {
        const option = element('option', '', movie.title);
        option.value = movie.id;
        films.append(option);
      }
      if (rows.some(movie => movie.id === old)) films.value = old;
      films.disabled = !rows.length;
      apply.disabled = !image || !rows.length;
    }
    function applyToCase(movie, cover) {
      const url = crops.get(movie.id);
      if (!url) return;
      cover.classList.add('custom-spine');
      const art = element('img', 'custom-spine-image');
      art.src = url;
      art.alt = '';
      cover.append(art);
    }
    return {details, updateRows, applyToCase};
  }
  globalThis.BootlegSleeveEditor = {create};
})();
