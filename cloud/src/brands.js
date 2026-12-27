// Several brandings can be saved; the admin picks the active one from a drop-down. Everybody (players too) gets the active one.
// Built in: "White" (plain white, no logo: the default) and "Korani" (the original look from branding.json).
// Saved ones live in the "brands" table, the choice in "app_settings".
const db = require('./supabase');
const { settings, HttpError } = require('./util');
const { normalizeBranding, buildThemeCss, publicBranding } = require('../../server/branding');
const korani = require('../../branding.json');

const WHITE = {
  appName: 'Quiz',
  tagline: '',
  logo: null,
  favicon: null,
  defaultBackground: null,
  theme: 'light',
  radius: '12px',
  colors: {
    light: { bg: '#ffffff', card: '#ffffff', text: '#111827', muted: '#6b7280', border: '#e5e7eb', accent: '#2563eb', accentText: '#ffffff', gold: '#b45309', error: '#b3261e', success: '#2e7d32', overlay: 'rgba(17, 24, 39, 0.3)' },
  },
  answerColors: ['#2563eb', '#d97706', '#0d9488', '#be185d'],
};
const BUILT_IN = { White: WHITE, Korani: korani };
const DEFAULT_NAME = 'White';

const eq = (v) => `eq.${v}`;
const cleanName = (n) => (typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40) : '');

async function activeName() {
  const rows = await db.select('app_settings', { key: eq('active_brand'), select: 'value' });
  const name = rows[0] && rows[0].value;
  return typeof name === 'string' ? name : DEFAULT_NAME;
}

async function rawOf(name) {
  if (BUILT_IN[name]) return BUILT_IN[name];
  const rows = await db.select('brands', { name: eq(name), select: 'data' });
  return rows.length ? rows[0].data : null;
}

async function list() {
  const saved = await db.select('brands', { select: 'name', order: 'name.asc' });
  return { active: await activeName(), brands: [...Object.keys(BUILT_IN).map((name) => ({ name, builtIn: true })), ...saved.map((r) => ({ name: r.name, builtIn: false }))] };
}

async function get(name) {
  const raw = await rawOf(cleanName(name));
  if (!raw) throw new HttpError(404, 'Brand not found.', 'not_found');
  return { name: cleanName(name), builtIn: !!BUILT_IN[name], data: raw };
}

async function save(name, raw) {
  name = cleanName(name);
  if (!name) throw new HttpError(400, 'Give the brand a name.');
  if (BUILT_IN[name]) throw new HttpError(400, `"${name}" is built in. Save it under another name.`);
  const { branding, warnings } = normalizeBranding(raw);
  await db.upsert('brands', [{ name, data: raw, updated_at: new Date().toISOString() }], { onConflict: 'name' });
  return { name, warnings, branding };
}

async function remove(name) {
  name = cleanName(name);
  if (BUILT_IN[name]) throw new HttpError(400, 'Built-in brands cannot be deleted.');
  await db.remove('brands', { name: eq(name) });
  if ((await activeName()) === name) await setActive(DEFAULT_NAME);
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
    name = DEFAULT_NAME;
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

module.exports = { list, get, save, remove, setActive, publicData, themeCss, BUILT_IN, DEFAULT_NAME };
