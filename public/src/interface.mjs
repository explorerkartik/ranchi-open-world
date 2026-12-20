const $ = (id) => document.getElementById(id);

export function setupGarage({ colours, style, preview, quality }) {
  const names = ['Chilli', 'Lake', 'Pearl', 'Wine', 'Teal', 'Copper', 'Carbon', 'Steel'];
  let cache = {};
  try {
    cache = JSON.parse(localStorage.getItem('rw_garage') || '{}') || {};
  } catch {}
  const fields = ['garage', 'actor', 'outfit', 'quality'];
  for (const id of fields) {
    if ([...$(id).options].some((o) => o.value === cache[id])) $(id).value = cache[id];
  }
  let colour = Number.isInteger(cache.colour) && colours[cache.colour] ? cache.colour : 1;
  function update() {
    for (const [i, b] of [...$('paints').children].entries()) b.setAttribute('aria-pressed', String(i === colour));
    const config = Object.fromEntries(fields.map((k) => [k, $(k).value]));
    try {
      localStorage.setItem('rw_garage', JSON.stringify({ ...config, colour }));
    } catch {}
    style(+config.actor, +config.outfit);
    preview(+config.garage, colour);
  }
  colours.forEach((c, i) => {
    const b = document.createElement('button');
    b.title = names[i];
    b.setAttribute('aria-label', names[i]);
    b.style.setProperty('--paint', '#' + c.toString(16).padStart(6, '0'));
    b.onclick = () => {
      colour = i;
      update();
    };
    $('paints').appendChild(b);
  });
  fields.forEach(
    (id) =>
      ($(id).onchange = () => {
        if (id === 'quality') quality($(id).value);
        update();
      })
  );
  quality($('quality').value);
  update();
}

export function setupControls({ reset, playHorn, openMap }) {
  const controls = $('controls');
  const release = () => {
    reset();
    if (document.pointerLockElement) document.exitPointerLock();
  };
  const show = () => {
    release();
    if (!controls.open) controls.showModal();
  };
  $('help').onclick = $('guide').onclick = show;
  $('mapwrap').onclick = openMap;
  $('horn').onclick = playHorn;
  controls.addEventListener('close', reset);
  for (const id of ['places', 'bigmap']) {
    const node = $(id);
    new MutationObserver(() => {
      if (!node.hidden) release();
    }).observe(node, { attributes: true, attributeFilter: ['hidden'] });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) release();
  });
  window.addEventListener('blur', reset);
  return show;
}
