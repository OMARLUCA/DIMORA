/* =====================================================================
   CARTE FEDELTÀ — codici a barre disegnati in locale (funzionano senza rete)
   Formati: EAN-13, EAN-8, Code 128, QR.
   ===================================================================== */
const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const EAN_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const EAN_P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

function eanCheck(cifre) { // cifre senza l'ultima di controllo
  let s = 0; const n = cifre.length;
  for (let i = 0; i < n; i++) s += +cifre[n - 1 - i] * (i % 2 === 0 ? 3 : 1);
  return (10 - (s % 10)) % 10;
}
function code128Moduli(testo) {
  const sol = /^\d+$/.test(testo) && testo.length >= 4 && testo.length % 2 === 0;
  const val = [sol ? 105 : 104];
  if (sol) for (let i = 0; i < testo.length; i += 2) val.push(+testo.slice(i, i + 2));
  else for (const ch of testo) { const c = ch.charCodeAt(0); val.push(c >= 32 && c <= 126 ? c - 32 : 0); }
  let tot = val[0]; for (let i = 1; i < val.length; i++) tot += val[i] * i;
  val.push(tot % 103, 106);
  let bits = '';
  val.forEach((v) => { const w = C128[v]; w.split('').forEach((n, i) => { bits += (i % 2 === 0 ? '1' : '0').repeat(+n); }); });
  return bits;
}
function eanModuli(c) { // c = 13 o 8 cifre complete
  const g = (s) => s.split('').map((x) => x).join('');
  if (c.length === 13) {
    const par = EAN_P[+c[0]]; let b = '101';
    for (let i = 0; i < 6; i++) b += (par[i] === 'L' ? EAN_L : EAN_G)[+c[i + 1]];
    b += '01010';
    for (let i = 7; i < 13; i++) b += EAN_R[+c[i]];
    return g(b + '101');
  }
  let b = '101';
  for (let i = 0; i < 4; i++) b += EAN_L[+c[i]];
  b += '01010';
  for (let i = 4; i < 8; i++) b += EAN_R[+c[i]];
  return b + '101';
}
/* sistema formato e codice (es. 12 cifre → EAN-13 con 0 davanti; controllo sbagliato → Code 128) */
function bcNormalizza(codice, formato) {
  let c = String(codice || '').trim(), f = formato || bcIndovina(c);
  if (f === 'ean13' || f === 'ean8') {
    if (!/^\d+$/.test(c)) return { codice: c, formato: 'code128' };
    if (f === 'ean13' && c.length === 12) c = '0' + c;
    if (f === 'ean13' && c.length === 13 && eanCheck(c.slice(0, 12)) === +c[12]) return { codice: c, formato: 'ean13' };
    if (f === 'ean8' && c.length === 8 && eanCheck(c.slice(0, 7)) === +c[7]) return { codice: c, formato: 'ean8' };
    return { codice: c, formato: 'code128' };
  }
  return { codice: c, formato: f };
}
function bcIndovina(c) {
  if (/^\d+$/.test(c)) {
    if (c.length === 13 || c.length === 12) return 'ean13';
    if (c.length === 8) return 'ean8';
  }
  return 'code128';
}
/* disegna il codice come SVG nitido a qualsiasi dimensione */
function bcSvg(codice, formato, { testo = true } = {}) {
  const n = bcNormalizza(codice, formato);
  if (n.formato === 'qr') {
    const qr = QRGEN(0, 'M'); qr.addData(n.codice); qr.make();
    const m = qr.getModuleCount(), z = 3; let p = '';
    for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) if (qr.isDark(r, c)) p += `M${c + z} ${r + z}h1v1h-1z`;
    return `<svg class="bc" viewBox="0 0 ${m + 2 * z} ${m + 2 * z}" shape-rendering="crispEdges" role="img" aria-label="Codice QR"><rect width="100%" height="100%" fill="#fff"/><path d="${p}" fill="#000"/></svg>`;
  }
  const bits = n.formato === 'code128' ? code128Moduli(n.codice) : eanModuli(n.codice);
  const q = 10, W = bits.length + 2 * q, H = n.formato === 'code128' ? 60 : 56;
  let p = '', i = 0;
  while (i < bits.length) { if (bits[i] === '1') { let j = i; while (bits[j] === '1') j++; p += `M${q + i} 0h${j - i}v${H}h-${j - i}z`; i = j; } else i++; }
  return `<svg class="bc" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="Codice a barre"><rect width="100%" height="100%" fill="#fff"/><path d="${p}" fill="#000"/></svg>`;
}
const FORMATI_CARTA = [['ean13', 'EAN-13'], ['ean8', 'EAN-8'], ['code128', 'Code 128'], ['qr', 'QR']];
const NEGOZI_COMUNI = [['Esselunga', '#E2001A'], ['Coop', '#E30613'], ['Conad', '#E2001A'], ['Carrefour', '#0A4DA2'], ['Lidl', '#0050AA'], ['Eurospin', '#F5A800'], ['Decathlon', '#0082C3'], ['IKEA Family', '#0058A3'], ['Douglas', '#222222'], ['Unieuro', '#F26A21'], ['MediaWorld', '#D81E05'], ['Leroy Merlin', '#78BE20']];

/* testo bianco o scuro a seconda del colore di fondo */
function inchiostro(hex) {
  const h = (hex || '#1F6F6A').replace('#', ''), r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 170 ? '#1B1F1D' : '#fff';
}
const cacheCarte = (k, v) => { try { if (v) localStorage.setItem('dimora-carte-' + k, JSON.stringify(v)); else return JSON.parse(localStorage.getItem('dimora-carte-' + k) || 'null'); } catch (e) { return null; } };

const chiara = (hex) => { const h = (hex || '#000').replace('#', ''); return (0.299 * parseInt(h.slice(0, 2), 16) + 0.587 * parseInt(h.slice(2, 4), 16) + 0.114 * parseInt(h.slice(4, 6), 16)) > 232; };
/* il "logo" della carta: l'immagine che hai caricato, altrimenti il nome in grande */
function marchio(c, grande) {
  if (c.logo) return `<img class="cf-logo" src="${c.logo}" alt="${esc(c.nome)}">`;
  const n = c.nome.length, sz = grande ? (n <= 9 ? 1.9 : n <= 16 ? 1.5 : 1.2) : (n <= 8 ? 1.55 : n <= 14 ? 1.2 : 1);
  return `<span class="cf-word" style="font-size:${sz}rem">${esc(c.nome)}</span>`;
}
V.carte = async () => {
  let carte, offline = false;
  try { carte = await q(sb.from('carte_fedelta').select('*').eq('casa_id', S.casaId).order('nome')); cacheCarte(S.casaId, carte); }
  catch (e) { carte = cacheCarte(S.casaId) || []; offline = true; }
  carte.sort((x, y) => x.nome.localeCompare(y.nome, 'it', { sensitivity: 'base' }));
  S.tmp.carte = carte;
  const tile = (c) => `<button class="cf ${chiara(c.colore) ? 'chiara' : ''}" style="background:${c.colore || '#1F6F6A'};color:${inchiostro(c.colore)}" data-n="${esc(c.nome.toLowerCase())}" onclick="A.carta('${c.id}')" aria-label="Apri carta ${esc(c.nome)}">${marchio(c)}</button>`;
  const pref = carte.filter((c) => c.preferita), altre = carte.filter((c) => !c.preferita);
  const div = (t) => `<div class="cf-div"><span>${t}</span></div>`;
  return `${topbar('Carte fedeltà', 'mese', offline ? 'Senza connessione' : '')}
  <div class="stack-l" style="margin-top:.5rem" id="cf-tutto">
    ${carte.length > 5 ? '<input class="inp cf-cerca" type="search" placeholder="Cerca" oninput="A.carteCerca(this.value)" aria-label="Cerca un negozio">' : ''}
    ${carte.length ? `<div class="between"><h2 class="h2b">${carte.length} ${carte.length === 1 ? 'carta' : 'carte'}</h2><button class="small bold link" style="background:none;border:0" onclick="A.carteForm()">+ Nuova</button></div>
      ${pref.length ? `<div class="cf-grid cf-sez">${pref.map(tile).join('')}</div>${altre.length ? div('Ordine alfabetico') : ''}` : ''}
      ${altre.length ? `<div class="cf-grid cf-sez">${altre.map(tile).join('')}</div>` : ''}`
      : '<div class="card empty">💳<br>Nessuna carta.<br>Aggiungi la prima: inquadra il codice a barre della tessera, oppure importalo da una foto.</div>'}
    <button class="btn primary" onclick="A.carteForm()">+ Nuova carta</button>
    <label class="btn dashed" style="cursor:pointer">🖼️ Importa da foto (anche tante insieme)<input type="file" accept="image/*" multiple class="sr" onchange="A.carteImporta(this)"></label></div>`;
};
A.carteCerca = (t) => {
  const k = t.trim().toLowerCase();
  document.querySelectorAll('#cf-tutto .cf').forEach((b) => { b.style.display = !k || b.dataset.n.includes(k) ? '' : 'none'; });
  document.querySelectorAll('#cf-tutto .cf-div').forEach((d) => { d.style.display = k ? 'none' : ''; });
};

/* la carta aperta: codice grande su fondo bianco, scorri giù per chiudere */
let _wake = null;
A.carta = async (id) => {
  const c = byId(S.tmp.carte, id); if (!c) return;
  A.cartaChiudi(true);
  const bg = document.createElement('div'); bg.id = 'carta'; bg.className = 'carta-bg';
  const col = c.colore || '#1F6F6A', ink = inchiostro(col);
  const qr = bcNormalizza(c.codice, c.formato).formato === 'qr';
  bg.style.background = `linear-gradient(180deg,${col},color-mix(in srgb,${col} 55%,#000))`;
  bg.innerHTML = `<div class="carta-in" style="color:${ink}">
      <div class="carta-top"><button class="carta-x" style="color:${ink}" onclick="A.cartaChiudi()" aria-label="Chiudi">${icon('back', 22)}</button>
        <div class="grow"></div>
        <button class="carta-x" style="color:${ink}" onclick="A.cartaMenu('${c.id}')" aria-label="Altro">⋯</button></div>
      <div class="carta-card ${qr ? 'qr' : ''}">
        <div class="carta-head ${c.logo ? 'conlogo' : ''}" style="background:${col};color:${ink}">${marchio(c, true)}</div>
        <div class="carta-cod">${bcSvg(c.codice, c.formato)}<div class="carta-num">${esc(bcNormalizza(c.codice, c.formato).codice)}</div></div>
      </div>
      ${c.note ? `<div class="carta-note">${esc(c.note)}</div>` : ''}
      <div class="carta-hint">Mostra il codice alla cassa · scorri giù per chiudere</div></div>`;
  document.body.appendChild(bg);
  /* scorri giù per chiudere, la carta segue il dito */
  let y0 = null, dy = 0; const inn = bg.firstElementChild;
  bg.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; inn.style.transition = 'none'; });
  bg.addEventListener('pointermove', (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); inn.style.transform = `translateY(${dy}px)`; bg.style.opacity = String(1 - Math.min(dy / 500, .5)); });
  const fine = () => { if (y0 === null) return; y0 = null; inn.style.transition = ''; if (dy > 110) A.cartaChiudi(); else { inn.style.transform = ''; bg.style.opacity = ''; } };
  bg.addEventListener('pointerup', fine); bg.addEventListener('pointercancel', fine);
  try { if ('wakeLock' in navigator) _wake = await navigator.wakeLock.request('screen'); } catch (e) { /* non indispensabile */ }
};
A.cartaChiudi = (subito) => {
  const el = $('#carta'); if (!el) return;
  try { _wake && _wake.release(); } catch (e) { /* */ } _wake = null;
  el.removeAttribute('id');
  if (subito || MOTO_RIDOTTO()) return el.remove();
  el.classList.add('out'); setTimeout(() => el.remove(), 260);
};
A.cartaMenu = (id) => {
  const c = byId(S.tmp.carte, id);
  sheet(`<h2>${esc(c.nome)}</h2>
    <button class="btn" onclick="closeSheet();A.cartaPref('${id}')">${c.preferita ? '★ Togli dai preferiti' : '☆ Metti tra i preferiti'}</button>
    <button class="btn" onclick="closeSheet();A.cartaChiudi(true);A.carteForm('${id}')">Modifica</button>
    <button class="btn danger" onclick="closeSheet();A.carteElimina('${id}')">Elimina</button>
    <button class="btn ghost" onclick="closeSheet()">Chiudi</button>`);
};
A.cartaPref = async (id) => {
  if (guard()) return; const c = byId(S.tmp.carte, id);
  await q(sb.from('carte_fedelta').update({ preferita: !c.preferita }).eq('id', id));
  A.cartaChiudi(true); toast(c.preferita ? 'Tolta dai preferiti' : 'Messa tra i preferiti'); render();
};
A.carteElimina = async (id) => {
  if (guard()) return;
  if (!(await confirmSheet('Eliminare la carta?', 'Si cancella solo la copia digitale: la tessera vera resta tua.', 'Elimina', true))) return;
  await q(sb.from('carte_fedelta').delete().eq('id', id)); A.cartaChiudi(true); toast('Carta eliminata'); render();
};

A.carteImporta = async (input) => {
  const files = [...(input.files || [])]; input.value = '';
  if (!files.length) return;
  if (files.length === 1) { const r = await A.carteDaFoto({ files, value: '' }); if (r) A.carteForm(null, r); return; }
  const righe = [];
  for (let i = 0; i < files.length; i++) {
    toast(`Leggo la foto ${i + 1} di ${files.length}…`);
    let r = null; try { r = await leggiCodiceDaFoto(files[i]); } catch (e) { /* */ }
    const h = r ? await intestazioneDaFoto(files[i]) : null;
    let thumb = ''; try { thumb = (await immagineDa(files[i], 200)).toDataURL('image/jpeg', 0.6); } catch (e) { /* */ }
    righe.push({ thumb, codice: r?.codice || '', formato: r?.formato || '', trovato: !!r, nome: h?.nome || '', colore: h?.colore || '' });
  }
  S.tmp.imp = righe;
  const riga = (r, i) => `<div class="imp-r"><img src="${r.thumb}" alt=""><div class="grow stack" style="gap:.3rem">
      <input class="inp" id="imp-n${i}" value="${esc(r.nome)}" placeholder="Nome del negozio" autocomplete="off">
      <input class="inp" id="imp-c${i}" value="${esc(r.codice)}" placeholder="${r.trovato ? '' : 'Codice non trovato: scrivilo qui, o lascia vuoto per saltarla'}" autocomplete="off"></div></div>`;
  sheet(`<h2>Controlla le ${righe.length} carte</h2><div class="small muted">Il nome lo leggo dalla banda colorata, se c'è: controllalo e correggilo se serve. Le metto io in ordine alfabetico. Lascia il codice vuoto per saltare una foto.</div>
    ${righe.map(riga).join('')}
    <div class="grid2"><button class="btn ghost" onclick="closeSheet()">Annulla</button><button class="btn fill" onclick="A.carteImportaSalva()">Salva tutte</button></div>`);
};
A.carteImportaSalva = async () => {
  if (guard()) return;
  const rows = [];
  S.tmp.imp.forEach((r, i) => {
    const codice = val('imp-c' + i).trim(), nome = val('imp-n' + i).trim();
    if (!codice) return;
    const f = codice === r.codice && r.formato ? r.formato : bcIndovina(codice);
    rows.push({ casa_id: S.casaId, nome: nome || 'Carta ' + (rows.length + 1), codice, formato: f, colore: r.colore || PALETTE[rows.length % PALETTE.length], icona: '🛒' });
  });
  if (!rows.length) return toast('Nessuna carta da salvare', true);
  await q(sb.from('carte_fedelta').insert(rows));
  closeSheet(); toast(`${rows.length} carte aggiunte`); render();
};
A.carteForm = (id, pre) => {
  if (guard()) return;
  const c = id ? byId(S.tmp.carte, id) : { icona: '🛒', colore: '#1F6F6A', formato: '' };
  S.tmp.carSel = { icona: c.icona || '🛒', colore: c.colore || '#1F6F6A' };
  S.tmp.carFmt = pre?.formato || c.formato || '';
  S.tmp.carLogo = c.logo || null;
  if (pre?.colore) S.tmp.carSel.colore = pre.colore;
  const aggFmt = () => {
    const f = S.tmp.carFmt || bcIndovina(val('car-cod').trim());
    document.querySelectorAll('#car-fmt button').forEach((b) => b.classList.toggle('on', b.dataset.f === f));
    const anteprima = $('#car-prev'); const cod = val('car-cod').trim();
    if (anteprima) anteprima.innerHTML = cod ? `<div class="car-prev-in">${bcSvg(cod, f)}</div>` : '';
  };
  S.tmp.carAgg = aggFmt;
  S.tmp.carSave = async () => {
    const nome = val('car-nome').trim(), codice = val('car-cod').trim();
    if (!nome || !codice) return toast('Servono il nome del negozio e il codice', true);
    const f = S.tmp.carFmt || bcIndovina(codice);
    const row = { casa_id: S.casaId, nome, codice, formato: f, note: val('car-note').trim() || null, icona: S.tmp.carSel.icona, colore: S.tmp.carSel.colore, logo: S.tmp.carLogo || null };
    if (id) await q(sb.from('carte_fedelta').update(row).eq('id', id)); else await q(sb.from('carte_fedelta').insert(row));
    closeSheet(); toast('Carta salvata'); render();
  };
  const disegna = (b) => {
    sheet(`<h2>${id ? 'Modifica carta' : 'Nuova carta'}</h2>
      <label class="f">Negozio<input id="car-nome" class="inp" value="${esc(b.nome ?? c.nome ?? '')}" placeholder="Es. Esselunga" autocomplete="off"></label>
      ${id ? '' : `<div class="row wrap" style="gap:.35rem">${NEGOZI_COMUNI.map(([n, col]) => `<button class="chip" onclick="$('#car-nome').value='${n}';S.tmp.carCol('${col}')">${n}</button>`).join('')}</div>`}
      <label class="f">Codice della tessera
        <div class="row" style="gap:.5rem"><input id="car-cod" class="inp grow" inputmode="text" value="${esc(b.cod ?? c.codice ?? '')}" placeholder="Numero sotto il codice" oninput="S.tmp.carAgg()" autocomplete="off">
        <button class="btn" type="button" onclick="S.tmp.carScan()">📷 Scansiona</button></div></label>
      <label class="btn dashed" style="cursor:pointer">🖼️ Prendi il codice da una foto<input type="file" accept="image/*" class="sr" onchange="S.tmp.carFoto(this)"></label>
      <div class="row wrap" id="car-fmt" style="gap:.35rem">${FORMATI_CARTA.map(([k, n]) => `<button class="chip" data-f="${k}" onclick="S.tmp.carFmt='${k}';S.tmp.carAgg()">${n}</button>`).join('')}</div>
      <div id="car-prev"></div>
      <label class="f">Nota (facoltativa)<input id="car-note" class="inp" value="${esc(b.note ?? c.note ?? '')}" placeholder="Es. Punti ogni 10 €, tessera di Aurora"></label>
      <div class="stack" style="gap:.4rem"><span class="small muted">Logo (facoltativo): una foto o uno screenshot del logo del negozio</span>
        <div class="row" style="gap:.6rem;align-items:center"><div id="car-logo" class="car-logo-prev"></div>
        <label class="btn" style="cursor:pointer">Scegli immagine<input type="file" accept="image/*" class="sr" onchange="S.tmp.carLogoSet(this)"></label>
        <button class="btn ghost" type="button" onclick="S.tmp.carLogo=null;S.tmp.carLogoAgg()">Togli</button></div></div>
      <div class="stack" style="gap:.4rem"><span class="small muted">Colore della carta</span>
        <div class="row wrap" id="car-col" style="gap:.5rem">${PALETTE.concat(['#000000', '#FFFFFF']).map((k) => `<button type="button" class="swatch" data-c="${k}" style="background:${k}" aria-label="Colore ${k}" onclick="S.tmp.carCol('${k}')"></button>`).join('')}<input type="color" id="car-colx" value="${S.tmp.carSel.colore}" aria-label="Colore a scelta" oninput="S.tmp.carCol(this.value)" style="width:2.2rem;height:2.2rem;border:0;padding:0;background:none"></div></div>
      <div class="grid2"><button class="btn ghost" onclick="closeSheet()">Annulla</button><button class="btn fill" onclick="S.tmp.carSave()">Salva</button></div>`);
    S.tmp.carAgg(); S.tmp.carLogoAgg(); S.tmp.carCol(S.tmp.carSel.colore);
  };
  /* la scansione apre una sua tendina: tengo i dati scritti e riapro il modulo */
  S.tmp.carCol = (k) => {
    S.tmp.carSel.colore = k;
    document.querySelectorAll('#car-col .swatch').forEach((b) => b.classList.toggle('on', b.dataset.c.toLowerCase() === k.toLowerCase()));
    const x = $('#car-colx'); if (x && /^#[0-9a-f]{6}$/i.test(k)) x.value = k;
  };
  S.tmp.carLogoAgg = () => { const d = $('#car-logo'); if (d) d.innerHTML = S.tmp.carLogo ? `<img src="${S.tmp.carLogo}" alt="Logo">` : '<span class="tiny muted">nessuno</span>'; };
  S.tmp.carLogoSet = async (input) => {
    const f = input.files?.[0]; input.value = ''; if (!f) return;
    const nome = val('car-nome'), note = val('car-note'), cod = val('car-cod');
    try {
      const cv = await immagineDa(f, 360); /* piccolo: resta leggero nel database */
      S.tmp.carLogo = cv.toDataURL('image/webp', 0.85);
      const px = cv.getContext('2d').getImageData(2, 2, 1, 1).data; /* il colore dello sfondo del logo diventa il colore della carta */
      const hex = '#' + [px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
      S.tmp.carSel.colore = hex;
    } catch (e) { toast('Non riesco a leggere questa immagine', true); }
    disegna({ nome, note, cod });
  };
  S.tmp.carScan = async () => {
    const b = { nome: val('car-nome'), note: val('car-note'), cod: val('car-cod') };
    const r = await scansiona();
    if (r) { b.cod = r; S.tmp.carFmt = S.tmp.scanFmt || ''; }
    disegna(b);
  };
  S.tmp.carFoto = async (input) => {
    const b = { nome: val('car-nome'), note: val('car-note'), cod: val('car-cod') };
    const r = await A.carteDaFoto(input);
    if (r) { b.cod = r.codice; S.tmp.carFmt = r.formato || ''; }
    disegna(b);
  };
  disegna(pre ? { cod: pre.codice, nome: pre.nome } : {});
};
A.carteColore = (col) => {
  document.querySelectorAll('#st-col button').forEach((b) => b.classList.toggle('on', b.getAttribute('aria-label') === 'Colore ' + col));
};

/* ---------------- importa da foto ---------------- */
const FMT_ZX = { EAN_13: 'ean13', UPC_A: 'ean13', EAN_8: 'ean8', CODE_128: 'code128', QR_CODE: 'qr' };
async function immagineDa(file, lato) { // foto ridimensionata (le foto del telefono sono enormi) e raddrizzata
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
    const k = Math.min(1, lato / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
  } finally { URL.revokeObjectURL(url); }
}
async function leggiCodiceDaFoto(file) {
  for (const lato of [1600, 900, 2400]) {
    const cv = await immagineDa(file, lato);
    try {
      if ('BarcodeDetector' in window) {
        const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'] });
        const r = await det.detect(cv);
        if (r.length) return { codice: r[0].rawValue, formato: { ean_13: 'ean13', upc_a: 'ean13', ean_8: 'ean8', code_128: 'code128', qr_code: 'qr' }[r[0].format] || '' };
      }
    } catch (e) { /* provo con ZXing */ }
    try {
      await loadScript(LIBS.zxing);
      const hints = new Map(); hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
      const rd = new ZXing.MultiFormatReader(); rd.setHints(hints);
      const ls = new ZXing.HTMLCanvasElementLuminanceSource(cv);
      const bm = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(ls));
      const r = rd.decode(bm);
      return { codice: r.getText(), formato: FMT_ZX[ZXing.BarcodeFormat[r.getBarcodeFormat()]] || '' };
    } catch (e) { /* non trovato a questa misura */ }
  }
  /* ultima possibilità: leggo i numeri stampati sotto il codice */
  try {
    const t = await leggiTesto(file);
    const num = (t.replace(/[Oo]/g, '0').match(/\d[\d ]{6,24}\d/g) || []).map((x) => x.replace(/ /g, '')).filter((x) => x.length >= 8).sort((a, b) => b.length - a.length)[0];
    if (num) return { codice: num, formato: '', daTesto: true };
  } catch (e) { /* */ }
  return null;
}
/* nel testo della banda colorata (come negli screenshot di altre app) c'è il nome del negozio: lo cerco e prendo anche il colore */
async function bandaDaFoto(file) {
  const cv = await immagineDa(file, 2200), W = cv.width, H = cv.height, cx = cv.getContext('2d');
  const xs = []; for (let x = Math.round(W * .25); x <= Math.round(W * .75); x += Math.max(2, Math.round(W / 120))) xs.push(x);
  const rigaCol = (y) => { /* colore dominante della riga, se non è bianco/grigio chiaro */
    const d = cx.getImageData(0, y, W, 1).data, mappa = new Map();
    xs.forEach((x) => { const i = x * 4, k = (d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4); const e = mappa.get(k) || { n: 0, r: d[i], g: d[i + 1], b: d[i + 2] }; e.n++; mappa.set(k, e); });
    const top = [...mappa.values()].sort((a, b) => b.n - a.n)[0];
    if (!top || top.n < xs.length * .4) return null;
    return (0.299 * top.r + 0.587 * top.g + 0.114 * top.b) > 225 ? null : top;
  };
  let run = null, best = null, buchi = 0;
  const chiudi = () => { if (run && run.y1 - run.y0 > H * .02 && !best) best = run; run = null; buchi = 0; };
  for (let y = 0; y < H && !best; y++) {
    const c = rigaCol(y), simile = c && run && Math.abs(c.r - run.c.r) + Math.abs(c.g - run.c.g) + Math.abs(c.b - run.c.b) < 40;
    if (simile) { run.y1 = y; buchi = 0; }
    else if (run && ++buchi <= 6) continue; /* qualche riga di testo non ferma la banda */
    else { chiudi(); if (c) run = { c, y0: y, y1: y }; }
  }
  chiudi();
  if (!best) return null;
  const { r, g, b } = best.c, hh = best.y1 - best.y0;
  /* da sinistra a destra: dove finisce la banda sulla riga di mezzo */
  const ym = Math.round(best.y0 + hh * .06), d = cx.getImageData(0, ym, W, 1).data;
  const vic = (x) => Math.abs(d[x * 4] - r) + Math.abs(d[x * 4 + 1] - g) + Math.abs(d[x * 4 + 2] - b) < 60;
  let x0 = Math.round(W / 2), x1 = x0; while (x0 > 0 && vic(x0 - 1)) x0--; while (x1 < W - 1 && vic(x1 + 1)) x1++;
  const w = x1 - x0 + 1; if (w < W * .4) return null;
  /* ritaglio la banda e la rendo "testo nero su bianco" per la lettura */
  const k = 3, out = document.createElement('canvas'); out.width = w * k; out.height = hh * k;
  const ox = out.getContext('2d'); ox.drawImage(cv, x0, best.y0, w, hh, 0, 0, out.width, out.height);
  const im = ox.getImageData(0, 0, out.width, out.height), p = im.data;
  const scuro = (0.299 * r + 0.587 * g + 0.114 * b) < 160; /* testo chiaro su fondo scuro, o il contrario */
  for (let i = 0; i < p.length; i += 4) { const l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; const v = (scuro ? l > 200 : l < 90) ? 0 : 255; p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255; }
  ox.putImageData(im, 0, 0);
  const hex = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  return { canvas: out, colore: hex };
}
function pulisciNome(t) {
  let n = (t || '').split('\n').map((x) => x.trim()).filter(Boolean)[0] || '';
  n = n.split(/\b(?:dettagli|details|detalles|dettaglio)\b/i)[0];
  n = n.replace(/[|_~\[\]{}<>]+/g, ' ').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.)]+$/gu, '').trim();
  return n.length >= 2 ? n : '';
}
async function intestazioneDaFoto(file) {
  try {
    const b = await bandaDaFoto(file); if (!b) return null;
    await loadScript(LIBS.tesseract);
    const r = await Tesseract.recognize(b.canvas, 'ita');
    return { nome: pulisciNome(r.data.text), colore: b.colore };
  } catch (e) { return null; }
}
A.carteDaFoto = async (input) => {
  const file = input.files?.[0]; input.value = '';
  if (!file) return null;
  toast('Cerco il codice nella foto…');
  const r = await leggiCodiceDaFoto(file);
  if (!r) { toast('Non trovo il codice. Prova una foto più vicina, dritta e ben illuminata, oppure scrivi il numero', true); return null; }
  toast(r.daTesto ? 'Ho letto i numeri: controlla che siano giusti' : 'Codice trovato');
  const h = await intestazioneDaFoto(file); if (h) { r.nome = h.nome; r.colore = h.colore; }
  return r;
};

