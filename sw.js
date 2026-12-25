// Opens the sealed files for a visitor who has given the password, so pages work as if nothing were locked.
/* global self, shelf */
importScripts('common.js');
const PUBLIC = new Set(['sw.js', 'common.js', 'lock.js', 'lock.css', 'lock.json', 'list.bin', 'archivo.woff2']);
let list = null, key = null;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function ready(fresh) {
  if (list && key && !fresh) return true;
  const k = await shelf.savedKey();
  if (!k) { key = list = null; return false; }
  let l;
  try { l = await shelf.list(k); } catch (error) { if (list) return true; throw error; }
  if (!l) { await shelf.forget(); key = list = null; return false; } // the password has changed
  key = k; list = l;
  return true;
}

async function answer(request, path) {
  if (!await ready(request.mode === 'navigate')) return fetch(request);
  if (path === '' || path.endsWith('/')) path += 'index.html';
  else if (!list[path] && list[`${path}/index.html`]) return Response.redirect(`${shelf.base}${path}/`, 302);
  let entry = list[path];
  if (!entry) return new Response('There is nothing at this address.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  let r = await fetch(`${shelf.base}sealed/${entry.f}`);
  if (!r.ok) { // the site was updated since the list was read
    if (!await ready(true)) return fetch(request); // locked again, so show the lock page
    entry = list?.[path];
    if (entry) r = await fetch(`${shelf.base}sealed/${entry.f}`);
    if (!entry || !r.ok) return new Response('This file did not load. Try again.', { status: 502 });
  }
  return new Response(await shelf.open(key, await r.arrayBuffer()), { headers: { 'Content-Type': entry.t, 'Cache-Control': 'no-store' } });
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(shelf.base)) return;
  const path = decodeURIComponent(url.pathname.slice(shelf.base.length));
  if (PUBLIC.has(path) || path.startsWith('sealed/')) return;
  e.respondWith(answer(e.request, path));
});
