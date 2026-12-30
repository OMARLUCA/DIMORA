/* =====================================================================
   CONFIGURAZIONE: incolla qui i dati del tuo progetto Supabase
   (Supabase > Project Settings > API)
   ===================================================================== */
const CONFIG = {
  SUPABASE_URL: 'https://ugrkuwlwcahokknrkfsm.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_i6GRDGEll7gIq7TuosPpvA_840k0HKX',
};

/* ---------------- avvio client ---------------- */
const RAW_HASH = location.hash;
/* arrivo da un link email per scegliere la password (?pw=1), qualunque sia il tipo di link */
const DA_LINK_PASSWORD = /[?&]pw=1/.test(location.search) || /type=(invite|recovery)/.test(RAW_HASH);
const sb = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

const S = {
  user: null, profilo: null, case: [], casaId: null, casaNome: '', ownCasaId: null, assistenza: null,
  imp: null, cat: [], met: [], per: [], posti: [],
  mese: null, anno: new Date().getFullYear(), mustSetPassword: DA_LINK_PASSWORD,
  tmp: {},
};

/* ---------------- utilità ---------------- */
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const EUR = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const eur = (n) => EUR.format(Number(n) || 0);
const n2 = (n) => (Number(n) || 0).toLocaleString('it-IT', { maximumFractionDigits: 2 });
function num(s) {
  if (typeof s === 'number') return s;
  s = String(s ?? '').replace(/[€\s]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}
const moneyStr = (n) => (n == null || n === '' ? '' : Number(n).toFixed(2).replace('.', ','));
function iso(d) { const z = new Date(d); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); return z.toISOString().slice(0, 10); }
const today = () => iso(new Date());
const fmtD = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '');
const fmtDs = (s) => (s ? `${+s.slice(8, 10)} ${MESI3[+s.slice(5, 7) - 1]}` : '');
function addDays(s, n) { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); }
function addMonths(s, n) {
  const d = new Date(s + 'T12:00:00'); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return iso(d);
}
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const MESI3 = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
const monthStart = (s) => s.slice(0, 7) + '-01';
const monthEnd = (s) => iso(new Date(+s.slice(0, 4), +s.slice(5, 7), 0));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const val = (id) => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
const checked = (id) => !!document.getElementById(id)?.checked;
const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const byId = (arr, id) => arr.find((x) => x.id === id);
const metName = (id) => byId(S.met, id)?.nome || '';
const FREQ = { giornaliera: 'Ogni giorno', settimanale: 'Ogni settimana', mensile: 'Mensile', bimestrale: 'Bimestrale', trimestrale: 'Trimestrale', quadrimestrale: 'Quadrimestrale', semestrale: 'Semestrale', annuale: 'Annuale', una_tantum: 'Una tantum' };
const FREQ_N = { giornaliera: 365, settimanale: 52, mensile: 12, bimestrale: 6, trimestrale: 4, quadrimestrale: 3, semestrale: 2, annuale: 1, una_tantum: 0 };
const UNITA = ['pezzi', 'pacchi', 'confezioni', 'bottiglie', 'lattine', 'grammi', 'kg', 'litri', 'ml'];
const DISCRETE = ['pezzi', 'pacchi', 'confezioni', 'bottiglie', 'lattine'];
const TIPI_DET = { farmaci: 'Farmaci', visite: 'Visite e prestazioni', dentista: 'Dentista', veterinario: 'Veterinario', scuola: 'Scuola', sport: 'Sport dei figli', altro: 'Altro' };

/* ---------------- avvisi a schermo ---------------- */
let toastT;
function toast(msg, err = false, azione = null) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${azione ? `<button onclick="S.tmp.toastAz&&S.tmp.toastAz()">${esc(azione[0])}</button>` : ''}`;
  S.tmp.toastAz = azione ? () => { t.className = ''; azione[1](); } : null;
  t.className = 'show' + (err ? ' err' : '') + (azione ? ' act' : '');
  clearTimeout(toastT); toastT = setTimeout(() => (t.className = ''), err ? 4500 : azione ? 5000 : 2600);
}
async function q(p) {
  const { data, error } = await p;
  if (error) { console.error(error); toast(traduciErrore(error), true); throw error; }
  return data;
}
function traduciErrore(e) {
  const m = e?.message || String(e);
  if (/row-level security|permission denied/i.test(m)) return 'Non hai i permessi per questa operazione';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Connessione assente, riprova';
  if (/duplicate key/i.test(m)) return 'Esiste già';
  if (/rate limit/i.test(m)) return 'Troppe email inviate in poco tempo: riprova tra un\'ora';
  return m;
}
const readOnly = () => !!(S.assistenza && S.assistenza.modalita === 'lettura');
function guard() { if (readOnly()) { toast('Sei in assistenza in sola lettura', true); return true; } return false; }

function sheet(html) {
  closeSheet();
  const bg = document.createElement('div'); bg.className = 'sheet-bg'; bg.id = 'sheet';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  bg.addEventListener('click', (e) => { if (e.target === bg) closeSheet(); });
  document.body.appendChild(bg);
  const f = bg.querySelector('input,select,textarea'); if (f && !f.dataset.nofocus) setTimeout(() => f.focus(), 50);
}
function closeSheet() {
  const el = $('#sheet'); if (!el) return;
  el.removeAttribute('id'); el.classList.add('out');
  const sh = el.firstElementChild; if (sh) { sh.style.transition = ''; sh.style.transform = ''; }
  setTimeout(() => el.remove(), MOTO_RIDOTTO() ? 0 : 260);
}
const MOTO_RIDOTTO = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
/* tendina dal basso: si chiude trascinandola giù, segue il dito e tiene conto della velocità */
(() => {
  let d = null;
  document.addEventListener('pointerdown', (e) => {
    const sh = e.target.closest('#sheet .sheet');
    if (!sh || e.target.closest('input,textarea,select,.emoji-grid,.chips.scroll')) return;
    d = { sh, y: e.clientY, x: e.clientX, on: false, st: [] };
  }, { passive: true });
  document.addEventListener('pointermove', (e) => {
    if (!d) return;
    const dy = e.clientY - d.y, dx = e.clientX - d.x;
    if (!d.on) {
      if (dy > 8 && dy > Math.abs(dx) && d.sh.scrollTop <= 0) { d.on = true; d.sh.style.transition = 'none'; d.y = e.clientY; }
      else if (Math.abs(dx) > 8 || dy < -8) { d = null; return; } else return;
    }
    const y = e.clientY - d.y;
    d.sh.style.transform = `translateY(${y > 0 ? y : -Math.sqrt(-y) * 2}px)`;
    d.st.push([e.timeStamp, y]); if (d.st.length > 6) d.st.shift();
  }, { passive: true });
  const fine = () => {
    if (!d) return;
    const { sh, on, st } = d; d = null;
    if (!on) return;
    S.tmp.swiped = Date.now();
    const y = st.length ? st[st.length - 1][1] : 0;
    const v = st.length > 1 ? (st[st.length - 1][1] - st[0][1]) / Math.max(1, st[st.length - 1][0] - st[0][0]) : 0;
    sh.style.transition = '';
    if (y > 140 || (v > 0.5 && y > 20)) { sh.style.transform = 'translateY(100%)'; closeSheet(); }
    else sh.style.transform = '';
  };
  document.addEventListener('pointerup', fine); document.addEventListener('pointercancel', fine);
})();
function chooseSheet(title, opts) {
  return new Promise((res) => {
    S.tmp.choose = (v) => { closeSheet(); res(v); };
    sheet(`<h2>${esc(title)}</h2><div class="card list">${opts.map((o, i) => `<button class="item" onclick="S.tmp.choose(${i})">${esc(o)}</button>`).join('')}</div>
      <button class="btn ghost" onclick="S.tmp.choose(null)">Annulla</button>`);
  });
}
function askSheet(title, { value = '', type = 'text', label = '', placeholder = '' } = {}) {
  return new Promise((res) => {
    S.tmp.ask = (ok) => { const v = val('ask-in'); closeSheet(); res(ok ? v : null); };
    sheet(`<h2>${esc(title)}</h2><label class="f">${esc(label)}<input id="ask-in" class="inp" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" onkeydown="if(event.key==='Enter')S.tmp.ask(true)"></label>
      <div class="grid2"><button class="btn ghost" onclick="S.tmp.ask(false)">Annulla</button><button class="btn fill" onclick="S.tmp.ask(true)">OK</button></div>`);
  });
}
function confirmSheet(title, text, okLabel = 'Conferma', danger = false) {
  return new Promise((res) => {
    S.tmp.conf = (ok) => { closeSheet(); res(ok); };
    sheet(`<h2>${esc(title)}</h2><div class="small muted">${esc(text)}</div>
      <div class="grid2"><button class="btn ghost" onclick="S.tmp.conf(false)">Annulla</button><button class="btn ${danger ? 'red' : 'fill'}" onclick="S.tmp.conf(true)">${esc(okLabel)}</button></div>`);
  });
}

/* ---------------- icone ---------------- */
const I = (p, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const IC = {
  back: '<path d="M15 6l-6 6 6 6"/>', next: '<path d="M9 6l6 6-6 6"/>', check: '<path d="M5 12l5 5 9-10"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  chart: '<path d="M5 20V11M12 20V5M19 20v-6"/>', box: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 10h14M9 6v1M9 13v3"/>',
  cart: '<path d="M4 5h2l2 11h10l2-8H7"/><circle cx="10" cy="20" r="1.2"/><circle cx="17" cy="20" r="1.2"/>',
  receipt: '<path d="M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21z"/><path d="M10 8h4M10 12h4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', chev: '<path d="M6 9l6 6 6-6"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4-4"/>', bell: '<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 004 0"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
  barcode: '<path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M8 8v8M11 8v8M14 8v8M17 8v8"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', wifi: '<path d="M2 8.5a15 15 0 0120 0M5.5 12a10 10 0 0113 0M9 15.5a5 5 0 016 0M3 3l18 18"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  pie: '<path d="M12 3a9 9 0 109 9h-9z"/><path d="M15 3.5A9 9 0 0120.5 9H15z"/>', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
  share: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a1 1 0 001 1h12a1 1 0 001-1v-7"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', dn: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>', back2: '<path d="M10 6L4 12l6 6M4 12h16"/>', clip: '<path d="M21 11l-8.5 8.5a5 5 0 01-7-7L14 4a3.5 3.5 0 015 5l-8.5 8.5a2 2 0 01-3-3L15 7"/>',
};
const icon = (k, s) => I(IC[k], s);

function topbar(title, back, sub = '') {
  return `<div class="top">${back ? `<a class="icon-btn back" href="#/${back}" aria-label="Indietro">${icon('back')}</a>` : ''}
    <div class="grow"><h1>${esc(title)}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div></div>`;
}

/* ---------------- librerie caricate solo quando servono ---------------- */
const LIBS = {
  tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
  zxing: 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js',
  jspdf: 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
  xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
};
function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res;
    s.onerror = () => rej(new Error('Serve la connessione per questa funzione'));
    document.head.appendChild(s);
  });
}

/* ---------------- icone e colori delle categorie ---------------- */
const PALETTE = ['#1F6F6A', '#2E9E5B', '#1F9AA8', '#3B6FD8', '#8A5CD6', '#D9578B', '#D64545', '#F07C2A', '#E0A100', '#8C6A4A', '#6B6B6B', '#2B3A55'];
const EMOJI = I3D.map((x) => x[0]);
const STILE_BASE = {
  'Casa': ['🏠', '#1F6F6A'], 'Utenze': ['💡', '#E0A100'], 'Spesa alimentare': ['🛒', '#2E9E5B'], 'Auto': ['🚗', '#3B6FD8'],
  'Famiglia': ['🫂', '#D9578B'], 'Salute': ['💊', '#D64545'], 'Tasse e tributi': ['🧾', '#6B6B6B'], 'Tasse e assicurazioni': ['🧾', '#6B6B6B'],
  'Abbonamenti': ['📺', '#8A5CD6'], 'Svago': ['🎉', '#F07C2A'], 'Stipendio': ['💼', '#2E9E5B'], 'Altre entrate': ['💰', '#1F9AA8'],
};
/* icona 3D presa dall'immagine unica; se non c'è, l'emoji normale */
const I3D_IDX = new Map(I3D.map(([e], i) => [e, i]));
const I3D_ALIAS = { '👨‍👩‍👧': '🫂', '🅿️': '🔑', '💇': '✂️', '🏋️': '⚽', '🏷️': '🧾', '❔': '📄' };
document.documentElement.style.setProperty('--i3d', `url(${I3D_IMG})`);
function i3d(em, size = 1.6) {
  const i = I3D_IDX.get(em) ?? I3D_IDX.get(I3D_ALIAS[em]);
  if (i == null) return `<span style="font-size:${size * 0.85}rem;line-height:1">${em}</span>`;
  const c = i % I3D_COLS, r = Math.floor(i / I3D_COLS);
  return `<span class="i3d" style="width:${size}rem;height:${size}rem;background-position:${(c / (I3D_COLS - 1)) * 100}% ${(r / (I3D_ROWS - 1)) * 100}%" aria-hidden="true"></span>`;
}
/* categorie e sottocategorie */
const catMadre = (id) => { const c = byId(S.cat, id); return c?.padre_id ? byId(S.cat, c.padre_id) || c : c; };
const catTop = (id) => catMadre(id)?.id || id;
const catFigli = (id) => S.cat.filter((c) => c.padre_id === id && !c.archiviata);
const catMadri = (tipo) => S.cat.filter((c) => !c.padre_id && !c.archiviata && (!tipo || c.tipo === tipo));
const catName = (id) => { const c = byId(S.cat, id); if (!c) return 'Senza categoria'; const m = c.padre_id && byId(S.cat, c.padre_id); return m ? `${m.nome} · ${c.nome}` : c.nome; };
function catStile(c) {
  if (!c) return { icona: '📄', colore: '#8C8A85' };
  const m = c.padre_id ? byId(S.cat, c.padre_id) : null;
  const b = STILE_BASE[c.nome] || [];
  const ms = m ? catStile(m) : null;
  let h = 0; for (const ch of c.nome || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { icona: c.icona || b[0] || ms?.icona || (c.tipo === 'entrata' ? '💰' : '🧾'), colore: c.colore || b[1] || ms?.colore || PALETTE[h % PALETTE.length] };
}
const catIco = (c, size = 2.5) => { const st = catStile(c); return `<span class="cic" style="--c:${st.colore};width:${size}rem;height:${size}rem">${i3d(st.icona, size * 0.62)}</span>`; };
/* scelta della categoria a chip, con la riga delle sottocategorie sotto */
function chipCategorie(tipo, sel, fn, nuova = '') {
  const m = catMadre(sel), figli = m ? catFigli(m.id) : [];
  return `<div class="chips">${catMadri(tipo).map((c) => `<button class="chip ichip ${m?.id === c.id ? 'on' : ''}" onclick="${fn}('${c.id}')">${i3d(catStile(c).icona, 1.15)}${esc(c.nome)}</button>`).join('')}${nuova}</div>
    ${figli.length ? `<div class="subrow"><span class="tiny muted">Sottocategoria</span><div class="chips scroll">
      <button class="chip ${sel === m.id ? 'on' : ''}" onclick="${fn}('${m.id}')">Nessuna</button>${figli.map((c) => `<button class="chip ${sel === c.id ? 'on' : ''}" onclick="${fn}('${c.id}')">${esc(c.nome)}</button>`).join('')}</div></div>` : ''}`;
}

/* ---------------- righe da far scorrere (swipe) ----------------
   azioni: [[etichetta, classe colore, codice onclick]] */
function swipe(inner, azioni, cls = '') {
  if (!azioni.length || readOnly()) return `<div class="${cls}">${inner}</div>`;
  return `<div class="sw ${cls}"><div class="sw-acts">${azioni.map(([l, c, f]) => `<button class="sw-b ${c}" onclick="chiudiSwipe();${f}">${l}</button>`).join('')}</div><div class="sw-f">${inner}</div></div>`;
}
function chiudiSwipe(tranne) { document.querySelectorAll('.sw-f.open').forEach((f) => { if (f !== tranne) { f.classList.remove('open'); f.style.transform = ''; setTimeout(() => !f.classList.contains('open') && f.parentNode.classList.remove('vis'), 250); } }); }
(() => {
  let st = null;
  const larg = (f) => f.previousElementSibling.offsetWidth;
  document.addEventListener('pointerdown', (e) => {
    const f = e.target.closest('.sw-f');
    if (!f) { if (!e.target.closest('.sw-acts')) chiudiSwipe(); return; }
    chiudiSwipe(f);
    st = { f, x: e.clientX, y: e.clientY, base: f.classList.contains('open') ? -larg(f) : 0, dx: 0, on: false, st: [] };
  }, { passive: true });
  document.addEventListener('pointermove', (e) => {
    if (!st) return;
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (!st.on) { if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) { st.on = true; st.f.style.transition = 'none'; st.f.parentNode.classList.add('vis'); } else if (Math.abs(dy) > 10) { st = null; return; } else return; }
    st.dx = dx; const w = larg(st.f), pos = st.base + dx;
    st.st.push([e.timeStamp, e.clientX]); if (st.st.length > 6) st.st.shift();
    /* oltre i limiti il movimento si "frena", come un elastico */
    const x = pos > 0 ? Math.sqrt(pos) * 2 : pos < -w ? -w - Math.sqrt(-w - pos) * 3 : pos;
    st.f.style.transform = `translateX(${x}px)`;
  }, { passive: true });
  const fine = () => {
    if (!st) return;
    const { f, on, base, dx, st: h } = st; st = null;
    f.style.transition = '';
    if (!on) return;
    S.tmp.swiped = Date.now();
    const v = h.length > 1 ? (h[h.length - 1][1] - h[0][1]) / Math.max(1, h[h.length - 1][0] - h[0][0]) : 0;
    /* conta anche la spinta: un colpo veloce apre o chiude anche se il movimento è corto */
    const w = larg(f), aperto = v < -0.35 ? true : v > 0.35 ? false : base + dx < -w / 2;
    f.classList.toggle('open', aperto); f.style.transform = aperto ? `translateX(${-w}px)` : '';
    if (!aperto) setTimeout(() => !f.classList.contains('open') && f.parentNode.classList.remove('vis'), 250);
  };
  document.addEventListener('dragstart', (e) => { if (e.target.closest && e.target.closest('.sw-f')) e.preventDefault(); });
  document.addEventListener('pointerup', fine); document.addEventListener('pointercancel', fine);
  document.addEventListener('click', (e) => { if (S.tmp.swiped && Date.now() - S.tmp.swiped < 350 && e.target.closest('.sw-f')) { e.preventDefault(); e.stopPropagation(); } }, true);
})();

/* ciambella in SVG: parti = [{v, colore}] */
function ciambella(parti, centro = '', sotto = '', size = 190) {
  const tot = parti.reduce((a, p) => a + p.v, 0) || 1, r = 70, C = 2 * Math.PI * r;
  let off = 0;
  const seg = parti.filter((p) => p.v > 0).map((p) => {
    const l = (p.v / tot) * C, gap = parti.length > 1 ? Math.min(3, l / 3) : 0;
    const s = `<circle r="${r}" cx="90" cy="90" fill="none" stroke="${p.colore}" stroke-width="22" stroke-dasharray="${Math.max(0, l - gap)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 90 90)"/>`;
    off += l; return s;
  }).join('');
  return `<svg viewBox="0 0 180 180" width="${size}" height="${size}" role="img" aria-label="Grafico a ciambella"><circle r="${r}" cx="90" cy="90" fill="none" stroke="var(--line2)" stroke-width="22"/>${seg}
    <text x="90" y="86" text-anchor="middle" class="donut-c">${esc(centro)}</text><text x="90" y="106" text-anchor="middle" class="donut-s">${esc(sotto)}</text></svg>`;
}
/* anello di avanzamento */
function anello(pct, colore = 'var(--accent)', size = 56, testo = '') {
  const r = 22, C = 2 * Math.PI * r, l = Math.max(0, Math.min(1, pct)) * C;
  return `<svg viewBox="0 0 56 56" width="${size}" height="${size}" aria-hidden="true"><circle r="${r}" cx="28" cy="28" fill="none" stroke="var(--line2)" stroke-width="6"/>
    <circle r="${r}" cx="28" cy="28" fill="none" stroke="${colore}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${l} ${C}" transform="rotate(-90 28 28)"/>
    <text x="28" y="32" text-anchor="middle" class="ring-t">${esc(testo)}</text></svg>`;
}
const segno = (v, tipo) => (tipo === 'entrata' ? '+' : '−') + eur(v).replace('-', '');
const pctTxt = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
function nomeGiorno(d) {
  const t = today(), n = daysBetween(d, t);
  const dt = new Date(d + 'T12:00:00'), lungo = `${GIORNI[dt.getDay()]} ${dt.getDate()} ${MESI[dt.getMonth()]}`;
  return n === 0 ? 'Oggi' : n === 1 ? 'Ieri' : cap(lungo);
}

