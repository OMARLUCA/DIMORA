// Dimora - Copyright (c) 2026 Omar Cazzaniga. Tutti i diritti riservati.
// Service worker dell'app Dimora: fa funzionare l'app anche senza connessione
const VERSIONE = 'dimora-v28';
const BASE = ['./', './index.html', './dimora.css', './dimora-01-icone.js', './dimora-02-logo-qr.js', './dimora-03-base.js', './dimora-04-strumenti.js', './dimora-05-avvio.js', './dimora-06-bilancio.js', './dimora-07-anno-budget.js', './dimora-08-cambusa.js', './dimora-09-spesa.js', './dimora-10-promemoria-impostazioni.js', './dimora-11-documenti.js', './dimora-12-home.js', './dimora-13-grafici.js', './dimora-14-obiettivi-categorie.js', './dimora-15-aiuti.js', './dimora-16-carte.js', './dimora-17-estratto.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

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
  // i file dell'app (pagina, stile, moduli): prima la rete, se manca la copia salvata
  if (url.origin === location.origin && /\.(js|css|html|webmanifest)$/.test(url.pathname)) {
    e.respondWith(fetch(req).then((r) => { if (r.ok) { const c = r.clone(); caches.open(VERSIONE).then((ca) => ca.put(req, c)); } return r; }).catch(() => caches.match(req)));
    return;
  }
  // librerie, font e icone: la copia salvata, aggiornata in background
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(VERSIONE).then((ca) => ca.put(req, c)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
