// Cloud version: create, edit and delete saved brandings (the drop-down in the header switches between them).
(function () {
  'use strict';
  const { api, el, renderHeader } = window.Admin;
  renderHeader('brands');

  const COLOR_FIELDS = [['bg', 'Page background'], ['card', 'Cards'], ['text', 'Text'], ['muted', 'Secondary text'], ['border', 'Borders'], ['accent', 'Main color'], ['accentText', 'Text on main color'], ['gold', 'Highlight']];
  const $ = (id) => document.getElementById(id);
  const message = $('message');
  let current = null; // the raw branding being edited
  let builtIn = false;

  const say = (text, ok) => { message.hidden = !text; message.textContent = text || ''; message.className = ok ? 'banner success' : 'banner'; };

  // <input type=color> only takes #rrggbb
  const toHex = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : /^#[0-9a-f]{3}$/i.test(c || '') ? `#${[...c.slice(1)].map((x) => x + x).join('')}` : '#000000');
  const light = (raw) => (raw.colors && raw.colors.light) || {};

  for (const [key, label] of COLOR_FIELDS) $('colors').append(el('label', { style: 'display:flex;gap:8px;align-items:center;margin:4px 0' }, el('input', { type: 'color', id: `c-${key}` }), label));

  function fill(name, raw, isBuiltIn) {
    current = JSON.parse(JSON.stringify(raw));
    builtIn = isBuiltIn;
    $('name').value = isBuiltIn ? '' : name;
    $('appName').value = raw.appName || '';
    $('tagline').value = raw.tagline || '';
    $('theme').value = raw.theme || 'light';
    for (const [key] of COLOR_FIELDS) $(`c-${key}`).value = toHex(light(raw)[key]);
    showLogo();
    $('delete').hidden = isBuiltIn || !name;
  }

  function logoUrl(path) {
    if (!path) return null;
    if (path.startsWith('/backgrounds/')) return `${window.QUIZ_WORKER}${path}`;
    return `${window.QUIZ_CLOUD.base}${path}`;
  }
  function showLogo() {
    const url = logoUrl(current.logo);
    $('logo-preview').hidden = !url;
    if (url) $('logo-preview').src = url;
  }

  async function loadList(select) {
    const data = await api('GET', '/api/admin/brands');
    $('base').replaceChildren(...data.brands.map((b) => el('option', { value: b.name }, b.builtIn ? `${b.name} (built in)` : b.name)));
    $('base').value = select || data.active;
    await choose();
  }
  async function choose() {
    const b = await api('GET', `/api/admin/brands/${encodeURIComponent($('base').value)}`);
    fill(b.name, b.data, b.builtIn);
  }

  function collect() {
    const raw = JSON.parse(JSON.stringify(current));
    raw.appName = $('appName').value.trim();
    raw.tagline = $('tagline').value.trim();
    raw.theme = $('theme').value;
    raw.colors = raw.colors || {};
    raw.colors.light = { ...(raw.colors.light || {}) };
    for (const [key] of COLOR_FIELDS) raw.colors.light[key] = $(`c-${key}`).value;
    raw.favicon = raw.logo || null;
    return raw;
  }

  async function save(use) {
    const name = $('name').value.trim();
    if (!name) return say('Give the branding a name.');
    try {
      const out = await api('PUT', `/api/admin/brands/${encodeURIComponent(name)}`, collect());
      if (use) {
        await api('PUT', '/api/admin/brands/active', { name });
        location.reload();
        return;
      }
      say(out.warnings && out.warnings.length ? `Saved, but: ${out.warnings.join('; ')}` : `Saved “${name}”.`, true);
      await loadList(name);
      renderHeader('brands');
    } catch (err) {
      say(err.message);
    }
  }

  $('base').addEventListener('change', () => choose().catch((e) => say(e.message)));
  $('form').addEventListener('submit', (e) => { e.preventDefault(); save(false); });
  $('save-use').addEventListener('click', () => save(true));
  $('delete').addEventListener('click', async () => {
    const name = $('base').value;
    if (!confirm(`Delete the branding “${name}”?`)) return;
    try {
      await api('DELETE', `/api/admin/brands/${encodeURIComponent(name)}`);
      await loadList();
      say(`Deleted “${name}”.`, true);
    } catch (err) {
      say(err.message);
    }
  });
  $('logo-remove').addEventListener('click', () => { current.logo = null; showLogo(); });
  $('logo-file').addEventListener('change', async () => {
    const file = $('logo-file').files[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      const out = await api('POST', '/api/admin/backgrounds', form);
      current.logo = `${window.QUIZ_WORKER}/backgrounds/${out.file}`;
      showLogo();
    } catch (err) {
      say(err.message);
    }
  });

  loadList().catch((e) => say(e.message));
})();
