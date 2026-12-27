// Shared by every admin page: the header with navigation, and a small wrapper around fetch.
(function () {
  'use strict';

  const NAV = [
    { id: 'quizzes', label: 'Quizzes', href: '/quiz-app/admin/' },
    { id: 'sessions', label: 'Sessions', href: '/quiz-app/admin/sessions.html' },
    { id: 'feedback', label: 'Feedback', href: '/quiz-app/admin/feedback.html' },
    { id: 'errors', label: 'Error log', href: '/quiz-app/admin/errors.html' },
  ];
  if (window.QUIZ_CLOUD) NAV.splice(2, 0, { id: 'brands', label: 'Brandings', href: '/quiz-app/admin/brands.html' });

  const LANGUAGE_NAMES = { en: 'English', de: 'Deutsch', ar: 'العربية' };

  class ApiError extends Error {
    constructor(status, message, details, code) {
      super(message);
      this.status = status;
      this.details = details || null;
      this.code = code || null;
    }
  }

  // Sends JSON (or a FormData upload) and returns the parsed answer. Throws ApiError with a readable message.
  async function api(method, url, body) {
    const init = { method, headers: { Accept: 'application/json' }, credentials: 'same-origin' };
    if (body instanceof FormData) {
      init.body = body;
    } else if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    let res;
    try {
      res = await fetch(url, init);
    } catch {
      throw new ApiError(0, 'Could not reach the server.');
    }
    if (res.status === 401) {
      location.href = '/quiz-app/admin/login.html';
      throw new ApiError(401, 'Please log in again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, data.error || `Request failed (${res.status}).`, data.details, data.code);
    return data;
  }

  // el('button', { class: 'btn', onclick: fn }, 'Text', childNode)  -- text is always inserted as text, never as HTML.
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
      else if (key === 'class') node.className = value;
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else node.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat()) {
      if (child === undefined || child === null || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  // dd/mm/yyyy - hh:mm everywhere (see shared/datetime.js)
  const formatDate = (iso) => window.DateTime.format(iso);

  function renderHeader(active) {
    const header = document.getElementById('app-header');
    if (!header) return;
    header.className = 'app-header';
    header.replaceChildren(
      brandMenu(
        el('img', { class: 'brand-logo small', 'data-brand-logo': true, alt: '', hidden: true }),
        el('strong', { class: 'app-title' }, el('span', { 'data-brand-name': true }, 'Quiz'), ' Admin')
      ),
      el(
        'nav',
        { 'aria-label': 'Admin' },
        NAV.map((item) => el('a', { href: item.href, class: item.id === active ? 'active' : null, 'aria-current': item.id === active ? 'page' : null }, item.label))
      ),
      el(
        'button',
        {
          class: 'btn secondary',
          type: 'button',
          onclick: async () => {
            await fetch('/api/admin/logout', { method: 'POST' });
            location.href = '/quiz-app/admin/login.html';
          },
        },
        'Log out'
      )
    );
  }

  // Cloud version only: clicking the logo (or the name) opens a menu to choose which saved branding the whole site uses.
  function brandMenu(logo, title) {
    if (!window.QUIZ_CLOUD) return el('span', { class: 'brand-block' }, logo, title);
    const menu = el('ul', { class: 'brand-menu', role: 'menu', hidden: true });
    const button = el('button', { class: 'brand-button', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: 'Change branding' }, logo, title);
    const wrap = el('span', { class: 'brand-block' }, button, menu);
    const close = () => { menu.hidden = true; button.setAttribute('aria-expanded', 'false'); };
    button.addEventListener('click', async (event) => {
      event.stopPropagation();
      if (!menu.hidden) return close();
      try {
        const data = await api('GET', '/api/admin/brands');
        menu.replaceChildren(
          ...data.brands.map((b) =>
            el('li', { role: 'none' }, el('button', { type: 'button', role: 'menuitemradio', 'aria-checked': b.name === data.active ? 'true' : 'false', class: b.name === data.active ? 'active' : null, onclick: async () => {
              if (b.name === data.active) return close();
              await api('PUT', '/api/admin/brands/active', { name: b.name });
              location.reload();
            } }, b.name))
          ),
          el('li', { role: 'none' }, el('a', { role: 'menuitem', href: '/quiz-app/admin/brands.html', class: 'manage' }, 'Manage brandings…'))
        );
        menu.hidden = false;
        button.setAttribute('aria-expanded', 'true');
      } catch {
        /* api() already explains a login problem */
      }
    });
    document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    return wrap;
  }

  window.Admin = { api, ApiError, el, formatDate, renderHeader, LANGUAGE_NAMES };
})();
