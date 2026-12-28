/**
 * Lets the game open without internet. The newest page always comes first; the kept one is only for when there is no
 * connection, or none that answers in time. A tune is kept once it has been heard. version.txt never comes from here,
 * because the game asks it whether something newer is there.
 */
const KEPT = 'realm-1', PATIENCE = 8000;
const FIRST = ['./', './manifest.webmanifest', './icon-192.png', './apple-touch-icon.png', './privacy.html'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(KEPT).then((c) => c.addAll(FIRST)));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith('realm-') && n !== KEPT).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});

/** From the internet, and kept for later. */
async function fresh(address, name) {
  const answer = await fetch(address, { cache: 'no-cache' });
  if (answer.ok && !answer.redirected) {
    const copy = answer.clone();
    // A full phone keeps nothing, and the game goes on all the same.
    await caches.open(KEPT).then((c) => c.put(name, copy)).catch(() => {});
  }
  return answer;
}

/** The newest page, or the kept one when nothing comes. A slow answer is still kept for the next time. */
async function page(e, name) {
  const coming = fresh(e.request.url, name), kept = await caches.match(name);
  e.waitUntil(coming.catch(() => {}));
  if (!kept) return coming;
  const late = new Promise((done) => setTimeout(() => done(kept), PATIENCE));
  return Promise.race([coming.then((a) => (a.ok ? a : kept), () => kept), late]);
}

/** A sound never changes under the same address, so the kept one is as good as any. An older one of the same name goes. */
async function sound(request) {
  const store = await caches.open(KEPT), kept = await store.match(request.url);
  if (kept) return kept;
  const answer = await fetch(request);
  if (answer.status === 200) {
    const copy = answer.clone();
    await store.delete(request.url, { ignoreSearch: true }).then(() => store.put(request.url, copy)).catch(() => {});
  }
  return answer;
}

self.addEventListener('fetch', (e) => {
  const { request } = e, { origin, pathname } = new URL(request.url), home = new URL('./', self.registration.scope).pathname;
  if (request.method !== 'GET' || origin !== self.location.origin || !pathname.startsWith(home)) return;
  const name = pathname.slice(home.length);
  if (name.startsWith('sound/')) e.respondWith(sound(request));
  else if (name === '' || name === 'index.html') e.respondWith(page(e, './'));
  else if (FIRST.includes(`./${name}`)) e.respondWith(page(e, `./${name}`));
});
