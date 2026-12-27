// Several brandings are configured by hand; the admin picks the active one from a menu. Everybody (players too) gets the active one.
// Only the choice is stored (table app_settings).
const db = require('./supabase');
const { settings, HttpError } = require('./util');
const { normalizeBranding, buildThemeCss, publicBranding } = require('../../server/branding');
const korani = require('../../branding.json');
const extra = require('../brandings.json');

// The brandings are written by hand, never through the website:
//   Korani  = branding.json at the top of the repo (always the first one)
//   others  = cloud/brandings.json  { "Name": { ...same fields as branding.json... }, ... }
// Rebuild the Worker (npm run build:worker) after adding one. The site only chooses between them.
const BUILT_IN = { Korani: korani, ...extra };
const defaultName = () => (BUILT_IN[settings().DEFAULT_BRAND] ? settings().DEFAULT_BRAND : BUILT_IN.White ? 'White' : Object.keys(BUILT_IN)[0]);

const eq = (v) => `eq.${v}`;
const cleanName = (n) => (typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40) : '');

async function activeName() {
  const rows = await db.select('app_settings', { key: eq('active_brand'), select: 'value' });
  const name = rows[0] && rows[0].value;
  return typeof name === 'string' ? name : defaultName();
}

async function rawOf(name) {
  return BUILT_IN[name] || null;
}

async function list() {
  return { active: await activeName(), brands: Object.keys(BUILT_IN).map((name) => ({ name })) };
}

async function setActive(name) {
  name = cleanName(name);
  if (!(await rawOf(name))) throw new HttpError(404, 'Brand not found.', 'not_found');
  await db.upsert('app_settings', [{ key: 'active_brand', value: name }], { onConflict: 'key' });
  return name;
}

// Files of the site (/assets, /fonts) live on Pages, uploaded logos (/backgrounds) on the Worker.
function absolute(p) {
  if (!p) return p;
  const pages = String(settings().PAGES_URL).replace(/\/+$/, '');
  const worker = String(settings().WORKER_URL).replace(/\/+$/, '');
  return (p.startsWith('/backgrounds/') ? worker : pages) + p;
}

async function active() {
  let name = await activeName();
  let raw = await rawOf(name);
  if (!raw) {
    name = defaultName();
    raw = WHITE;
  }
  const { branding } = normalizeBranding(raw);
  const b = { ...branding, logo: absolute(branding.logo), favicon: absolute(branding.favicon), defaultBackground: absolute(branding.defaultBackground), fontFaces: branding.fontFaces.map((f) => ({ ...f, src: absolute(f.src) })) };
  return { name, raw, branding: b };
}

async function publicData() {
  const { name, branding } = await active();
  return { ...publicBranding(branding), name, accent: branding.colors.light.accent };
}

async function themeCss() {
  const { raw } = await active();
  // The CSS builder only accepts paths, so it gets the plain ones and the addresses are made absolute afterwards.
  return buildThemeCss(normalizeBranding(raw).branding).replace(/url\("(\/[^"]+)"\)/g, (m, p) => `url("${absolute(p)}")`);
}

module.exports = { list, setActive, publicData, themeCss };
