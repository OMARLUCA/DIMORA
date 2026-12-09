// Service worker dell'app Dimora: fa funzionare l'app anche senza connessione
const VERSIONE = 'dimora-v18';
const BASE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSIONE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSIONE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // i dati di Supabase non si mettono mai in cache
  if (url.hostname.endsWith('supabase.co') || url.hostname.endsWith('supabase.in') || url.hostname.includes('openfoodfacts')) return;
  // pagina: prima la rete, se manca la copia salvata
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { const c = r.clone(); caches.open(VERSIONE).then((ca) => ca.put('./index.html', c)); return r; }).catch(() => caches.match('./index.html')));
    return;
  }
  // librerie, font e icone: la copia salvata, aggiornata in background
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(VERSIONE).then((ca) => ca.put(req, c)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
