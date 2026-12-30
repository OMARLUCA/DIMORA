/* =====================================================================
   IMPORTA ESTRATTO CONTO — legge il PDF (o il CSV) della banca, smista le
   spese, salta quelle già inserite. Tutto avviene sul telefono: il file
   non viene salvato e IBAN e numero di conto non vengono mai registrati.
   ===================================================================== */
const RE_IMP = /^\d{1,3}(?:\.\d{3})*,\d{2}$/, RE_DATA2 = /^\d{2}\/\d{2}\/\d{2}$/;
const numIt = (s) => parseFloat(s.replace(/\./g, '').replace(',', '.'));
const isoDa = (g, m, a) => `${a.length === 2 ? '20' + a : a}-${m}-${g}`;

/* regole: parola nel testo → nome pulito, categoria (e sottocategoria) */
const REGOLE_ESTRATTO = [
  [/WIND ?TRE|VODAFONE|\bTIM\b|ILIAD|FASTWEB|POSTE ?MOBILE/, 'Wind Tre', 'Utenze/Telefono'],
  [/DUFERCO|\bENEL\b|\bENI PLENITUDE|\bA2A\b|EDISON|\bACEA\b|\bHERA\b|SORGENIA/, 'Luce e gas', 'Utenze'],
  [/CARREFOUR|ESSELUNGA|\bLIDL|CONAD|\bCOOP\b|EUROSPIN|\bIPER|PENNY MARKET|\bALDI\b|\bMD\b|PAM PANORAMA|BENNET|SUPERMERCAT/, 'brand', 'Spesa alimentare'],
  [/FARMACIA|PARAFARMACIA|FARMACIE|BOOTS/, '*', 'Salute/Farmacia'],
  [/HUMANITAS|MULTIMEDICA|CASA DI CURA|\bCUP\b|OSPEDALE|AMBULATORIO|ORTHOBIT|DENTIST|ODONTOI|CENTRO MEDICO|POLIAMBULATORIO|ANALISI/, '*', 'Salute'],
  [/RATA PRESTITO|MUTUO|FINANZIAMENTO/, 'Rata del mutuo', 'Casa'],
  [/SUPERCONDOMINIO|CONDOMINIO/, 'Condominio', 'Casa'],
  [/TELEPASS/, 'Telepass', 'Auto'],
  [/AUTOSTRAD|\bQ8\b|\bESSO\b|TAMOIL|CARBURANT|ASSICURAZ.*AUTO|\bAUTOSTRADA/, '*', 'Auto'],
  [/PRE POST/, 'Pre/post scuola', 'Famiglia/Scuola'],
  [/VIVENDA|MENSA|SCUOLA|ASILO|\bNIDO\b/, 'Mensa e scuola', 'Famiglia/Scuola'],
  [/\bK\.?L\.?M\b\.?|RYANAIR|EASYJET|ALITALIA|\bITA AIRWAYS|BOOKING|AIRBNB|TRENITALIA|ITALO\b/, 'brand', 'Svago/Viaggi'],
  [/APPLE\.COM|NETFLIX|SPOTIFY|AMAZON PRIME|DISNEY|GOOGLE ?(?:ONE|PLAY)|DAZN|YOUTUBE/, '*', 'Abbonamenti'],
  [/PAGOPA|\bADER\b|AGENZIA.*ENTRATE|\bTARI\b|\bIMU\b|\bMAV\b|\bRAV\b|\bF24\b|BOLLO/, '*', 'Tasse e assicurazioni'],
  [/COMPETENZE SPESE|COMMISSIONE|CANONE/, 'Spese bancarie', 'Tasse e assicurazioni'],
  [/INPS|ASSEGNO UNICO/, 'Assegno unico INPS', 'Altre entrate'],
  [/PARRUCCH|BELLEZZA|ESTETIC|BARBER/, '*', 'Svago'],
];
const PREFISSI_ESTRATTO = /PAGAMENTO SU CIRCUITO INTERNAZIONALE|PAGAMENTO CIRC\. BANCOMAT|ADDEBITO SDD|PAGAMENTO PAGOPA AVVISO|PAGAMENTO M\.AV\.- RAV|DISPOSIZIONE BONIFICO ISTANTANEO a favore di|BONIFICO ISTANTANEO|BONIFICO/i;

function titolo(t) { return t.toLowerCase().replace(/(^|[\s/-])\p{L}/gu, (m) => m.toUpperCase()); }
function nomePulito(raw) {
  const u = raw.toUpperCase();
  const pp = raw.match(/PAYPAL \*(\S+)/i); if (pp) return 'PayPal ' + pp[1].toLowerCase();
  if (/GIRO SU CONTO|GIRO CONTO/.test(u)) return 'Giroconto';
  const cr = raw.match(/CREDITORE:\s*(.+?)\s*$/i); if (/PAGOPA/.test(u) && cr && !/COMMISSIONE/.test(u)) return 'PagoPA ' + titolo(cr[1]);
  if (/PAGAMENTO M\.AV|\bMAV\b/.test(u) && !/COMMISSIONE/.test(u)) return 'Pagamento MAV';
  if (/KL?\.?M\.? SOCIETA/.test(u) || /\bK\.L\.M\./.test(u)) return 'KLM';
  for (const [re, nome] of REGOLE_ESTRATTO) { const m = u.match(re); if (m && nome === 'brand') return titolo(m[0].replace(/[^A-Z ]/g, '').trim()); if (m && nome !== '*') return nome; }
  let t = raw.replace(PREFISSI_ESTRATTO, ' ').replace(/o\/c:/i, ' ').replace(/ABI-CAB.*/i, ' ').replace(/Operazione [Cc]arta.*$/s, ' ').replace(/\b(?:N|ID|DEB|DOC)\.?:? ?[\w\/.-]+/g, ' ').replace(/\bITA\b/g, ' ').replace(/\*+\d+/g, ' ').replace(/\b\d{3,}\b/g, ' ').replace(/[^\p{L}\p{N}.&' -]/gu, ' ').replace(/\s+/g, ' ').replace(/[\s.-]+$/, '').trim();
  t = titolo(t.split(' ').slice(0, 4).join(' '));
  return t || 'Movimento';
}
const chiaveRegola = (nome) => nome.toLowerCase().replace(/\s+/g, ' ').trim();
const regoleImparate = () => { try { return JSON.parse(localStorage.getItem('dimora-regole') || '{}'); } catch (e) { return {}; } };
const salvaRegola = (nome, catNome) => { try { const r = regoleImparate(); r[chiaveRegola(nome)] = catNome; localStorage.setItem('dimora-regole', JSON.stringify(r)); } catch (e) { /* */ } };

function trovaCat(percorso, tipo) { /* "Utenze/Telefono" → id (se la sottocategoria non c'è, la categoria madre) */
  if (!percorso) return null;
  const [m, f] = percorso.split('/'), low = (x) => x.toLowerCase();
  const alias = { 'tasse e assicurazioni': ['tasse e tributi', 'tasse'], 'altre entrate': ['entrate', 'altro'] }, nomi = [low(m), ...(alias[low(m)] || [])];
  const madre = S.cat.find((c) => !c.padre_id && !c.archiviata && c.tipo === tipo && nomi.includes(low(c.nome)));
  if (!madre) return null;
  const fig = f && S.cat.find((c) => c.padre_id === madre.id && !c.archiviata && low(c.nome) === low(f));
  return (fig || madre).id;
}
function metodoPer(raw, tipo) {
  const u = raw.toUpperCase(), cerca = (...k) => S.met.find((m) => !m.archiviato && k.some((x) => m.nome.toLowerCase().includes(x)));
  if (/CIRC\. BANCOMAT/.test(u)) return (cerca('bancomat') || cerca('carta'))?.id || null;
  if (/CIRCUITO INTERNAZIONALE/.test(u)) return (cerca('carta') || cerca('bancomat'))?.id || null;
  if (/SDD|RATA PRESTITO/.test(u)) return (cerca('rid', 'addebito'))?.id || null;
  return cerca('bonifico')?.id || null;
}
function classifica(r) { /* aggiunge nome, categoria, metodo, flag */
  const u = r.raw.toUpperCase(), tipo = r.tipo;
  r.nome = nomePulito(r.raw);
  r.giro = /GIRO SU CONTO|GIRO CONTO|GIROCONTO/.test(u);
  const imp = regoleImparate()[chiaveRegola(r.nome)];
  if (imp) r.catId = trovaCat(imp, tipo) || (S.cat.find((c) => c.nome === imp && c.tipo === tipo)?.id ?? null);
  if (!r.catId) { for (const [re, , perc] of REGOLE_ESTRATTO) if (re.test(u)) { r.catId = trovaCat(perc, tipo); if (r.catId) break; } }
  if (!r.catId && tipo === 'entrata' && !r.giro) r.catId = trovaCat('Altre entrate', 'entrata');
  r.metodoId = metodoPer(r.raw, tipo);
  return r;
}

/* ---------- lettura PDF: colonne USCITE / ENTRATE dalla posizione ---------- */
function righeDaToken(tok) {
  const t = [...tok].sort((a, b) => a.y - b.y || a.x - b.x), righe = [];
  t.forEach((k) => { const r = righe[righe.length - 1]; if (r && Math.abs(k.y - r.y) < Math.max(3, k.h * .55)) r.t.push(k); else righe.push({ y: k.y, t: [k] }); });
  righe.forEach((r) => r.t.sort((a, b) => a.x - b.x));
  return righe;
}
function leggiMovimentiPdf(pagine) {
  const movs = []; let cur = null, fine = false, colU = null, colE = null, riepilogo = {};
  for (const tok of pagine) {
    const righe = righeDaToken(tok); let inTab = false;
    for (const r of righe) {
      const testo = r.t.map((k) => k.t).join(' ');
      const mr = testo.match(/Totale (Entrate|Uscite)\s+([\d.]+,\d{2})/i); if (mr) riepilogo[mr[1].toLowerCase()] = numIt(mr[2]);
      if (fine) continue;
      const hU = r.t.find((k) => k.t === 'USCITE'), hE = r.t.find((k) => k.t === 'ENTRATE');
      if (hU && hE) { colU = (hU.x + hU.x1) / 2; colE = (hE.x + hE.x1) / 2; inTab = true; continue; }
      if (!inTab) continue;
      if (/SALDO FINALE/i.test(testo)) { fine = true; continue; }
      if (RE_DATA2.test(r.t[0]?.t) && RE_DATA2.test(r.t[1]?.t || '')) {
        const am = r.t.find((k, i) => i >= 2 && RE_IMP.test(k.t)); if (!am) continue;
        const cx = (am.x + am.x1) / 2, tipo = Math.abs(cx - colU) <= Math.abs(cx - colE) ? 'uscita' : 'entrata';
        const [g, m, a] = r.t[0].t.split('/');
        cur = { data: isoDa(g, m, a), importo: numIt(am.t), tipo, raw: r.t.filter((k) => k !== am && k !== r.t[0] && k !== r.t[1]).map((k) => k.t).join(' ') };
        movs.push(cur);
      } else if (cur && !/^(Mod\.|segue|ESTRATTO|DEL CONTO|NUMERO|PRESSO|DATA VALUTA)/.test(testo) && !RE_DATA2.test(r.t[0]?.t)) cur.raw += ' ' + testo;
      else if (/SALDO INIZIALE/i.test(testo)) cur = null;
    }
  }
  movs.forEach((m) => { /* la data vera del pagamento con carta è nel testo ("del 31.03.2026") */
    const d = m.raw.match(/ del (\d{2})\.(\d{2})\.(\d{4})/); if (d && /Operazione [Cc]arta/.test(m.raw)) m.data = isoDa(d[1], d[2], d[3]);
    m.raw = m.raw.replace(/\s+/g, ' ').trim();
  });
  return { movs, riepilogo };
}
/* ---------- lettura CSV ---------- */
function leggiMovimentiCsv(testo) {
  const righe = testo.split(/\r?\n/).filter((x) => x.trim()), sep = (righe[0].match(/;/g) || []).length >= (righe[0].match(/,/g) || []).length ? ';' : ',';
  const cell = (x) => x.split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
  let h = 0; while (h < righe.length && !/data/i.test(righe[h])) h++;
  const head = cell(righe[h]).map((x) => x.toLowerCase()), ix = (re) => head.findIndex((x) => re.test(x));
  const iD = ix(/^data/), iDesc = ix(/descr|causale|dettagl/), iImp = ix(/^importo$|importo/), iU = ix(/uscit|dare|addeb/), iE = ix(/entrat|avere|accred/);
  const movs = [];
  for (let i = h + 1; i < righe.length; i++) {
    const c = cell(righe[i]); const dm = (c[iD] || '').match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/); if (!dm) continue;
    const nm = (s) => { const v = (s || '').replace(/[€\s]/g, ''); if (!v) return null; return /,\d{1,2}$/.test(v) ? parseFloat(v.replace(/\./g, '').replace(',', '.')) : parseFloat(v.replace(/,/g, '')); };
    let imp = iImp >= 0 ? nm(c[iImp]) : null, tipo;
    if (imp != null && !isNaN(imp)) { tipo = imp < 0 ? 'uscita' : 'entrata'; imp = Math.abs(imp); }
    else { const u = nm(c[iU]), e = nm(c[iE]); if (u) { imp = Math.abs(u); tipo = 'uscita'; } else if (e) { imp = Math.abs(e); tipo = 'entrata'; } else continue; }
    movs.push({ data: isoDa(dm[1].padStart(2, '0'), dm[2].padStart(2, '0'), dm[3]), importo: imp, tipo, raw: c[iDesc] || c.join(' ') });
  }
  return { movs, riepilogo: {} };
}

V.importa = async () => {
  const st = S.tmp.imp;
  if (!st) return `${topbar('Importa estratto conto', 'mese')}
    <div class="stack-l" style="margin-top:.75rem">
      <div class="card" style="padding:1rem"><b>Come funziona</b><div class="small muted" style="margin-top:.4rem">Scegli il PDF (o il CSV) scaricato dalla banca. Leggo i movimenti, li smisto nelle tue categorie e ti faccio controllare tutto prima di salvare. Quelli già inseriti vengono saltati.<br><br>Il file resta sul telefono: non viene salvato e IBAN e numero di conto non vengono registrati.</div></div>
      <div class="card" style="padding:1rem">I movimenti vengono inseriti nella casa <b>${esc(S.casaNome || '')}</b>. Se volevi un'altra casa, cambiala prima dal selettore delle case.</div>
      <label class="btn primary" style="cursor:pointer">Scegli il file<input type="file" accept="application/pdf,.pdf,.csv,text/csv" class="sr" onchange="A.impLeggi(this)"></label></div>`;
  const sel = st.righe.filter((r) => r.sel), tot = (t) => sel.filter((r) => r.tipo === t).reduce((s, r) => s + r.importo, 0);
  const filtro = st.filtro || 'tutti', vis = st.righe.map((r, i) => [r, i]).filter(([r]) => filtro === 'tutti' || (filtro === 'da' && !r.catId && r.tipo === 'uscita') || (filtro === 'doppi' && r.stato));
  const nDa = st.righe.filter((r) => !r.catId && r.sel && r.tipo === 'uscita').length, nDoppi = st.righe.filter((r) => r.stato).length;
  const ok = st.riep.uscite == null ? null : Math.abs(st.righe.filter((r) => r.tipo === 'uscita').reduce((s, r) => s + r.importo, 0) - st.riep.uscite) < .01 && Math.abs(st.righe.filter((r) => r.tipo === 'entrata').reduce((s, r) => s + r.importo, 0) - (st.riep.entrate || 0)) < .01;
  const riga = ([r, i]) => { const c = r.catId ? byId(S.cat, r.catId) : null, m = c ? catMadre(c.id) : null;
    return `<div class="item imp-riga ${r.sel ? '' : 'off'}" onclick="A.impRiga(${i})">
      <input type="checkbox" ${r.sel ? 'checked' : ''} onclick="event.stopPropagation();A.impSel(${i},this.checked)" aria-label="Includi">
      <div class="grow"><div class="bold">${esc(r.nome)}</div>
        <div class="tiny muted">${r.data.slice(8)}/${r.data.slice(5, 7)}${r.stato ? ` · <b style="color:#B26A00">${r.stato === 'uguale' ? 'Già presente' : 'Simile a uno già inserito'}</b>` : ''}${r.giro ? ' · <b>Giroconto</b>' : ''} · ${c ? `${i3d(catStile(m || c).icona, 1)} ${esc(c.nome)}` : '<b style="color:#C0392B">Scegli la categoria</b>'}</div></div>
      <div class="bold ${r.tipo === 'entrata' ? 'pos' : ''}">${r.tipo === 'entrata' ? '+' : '−'}${eur(r.importo)}</div></div>`; };
  return `${topbar('Controlla i movimenti', 'mese', `Nella casa ${esc(S.casaNome || '')}`)}
    <div class="stack-l" style="margin-top:.5rem">
      <div class="card" style="padding:.9rem"><div class="between"><span>Da importare</span><b>${sel.length} movimenti</b></div>
        <div class="between small"><span class="muted">Uscite</span><span>${eur(tot('uscita'))}</span></div>
        <div class="between small"><span class="muted">Entrate</span><span>${eur(tot('entrata'))}</span></div>
        ${ok === null ? '' : `<div class="tiny" style="margin-top:.4rem;color:${ok ? '#1F7A4D' : '#B26A00'}">${ok ? '✓ I totali tornano con quelli della banca' : '⚠ I totali non tornano con quelli della banca: controlla che non manchi nulla'}</div>`}</div>
      <div class="chips"><button class="chip ${filtro === 'tutti' ? 'on' : ''}" onclick="A.impFiltro('tutti')">Tutti (${st.righe.length})</button>
        <button class="chip ${filtro === 'da' ? 'on' : ''}" onclick="A.impFiltro('da')">Da assegnare (${st.righe.filter((r) => !r.catId && r.tipo === 'uscita').length})</button>
        ${nDoppi ? `<button class="chip ${filtro === 'doppi' ? 'on' : ''}" onclick="A.impFiltro('doppi')">Già presenti (${nDoppi})</button>` : ''}</div>
      <div class="card list">${vis.map(riga).join('') || '<div class="empty">Niente da mostrare</div>'}</div>
      <button class="btn primary" onclick="A.impSalva()" ${sel.length ? '' : 'disabled'}>Importa ${sel.length} movimenti${nDa ? ` (${nDa} senza categoria)` : ''}</button>
      <button class="btn ghost" onclick="S.tmp.imp=null;render()">Annulla</button></div>`;
};
A.impFiltro = (f) => { S.tmp.imp.filtro = f; render(); };
A.impSel = (i, v) => { S.tmp.imp.righe[i].sel = v; render(); };
A.impLeggi = async (input) => {
  if (guard()) return;
  const f = input.files?.[0]; input.value = ''; if (!f) return;
  try {
    toast('Leggo il file…');
    let r;
    if (/\.csv$/i.test(f.name) || f.type.includes('csv')) r = leggiMovimentiCsv(await f.text());
    else r = leggiMovimentiPdf(await tokenPdf(f, (m) => toast(m)));
    if (!r.movs.length) return toast('Non trovo movimenti in questo file. Prova con il CSV della banca.', true);
    const righe = r.movs.map((m) => classifica({ ...m, sel: true }));
    /* confronto con quello che c'è già */
    const dmin = righe.reduce((a, x) => (x.data < a ? x.data : a), '9999'), dmax = righe.reduce((a, x) => (x.data > a ? x.data : a), '0000');
    const gg = (d, n) => { const t = new Date(d + 'T12:00:00'); t.setDate(t.getDate() + n); return t.toISOString().slice(0, 10); };
    const esist = await q(sb.from('pagamenti').select('data,importo,tipo').eq('casa_id', S.casaId).is('annullato_il', null).gte('data', gg(dmin, -4)).lte('data', gg(dmax, 4)));
    const usati = new Set();
    righe.forEach((x) => {
      const dd = (a, b) => Math.abs((new Date(a) - new Date(b)) / 864e5);
      let k = esist.findIndex((e, j) => !usati.has(j) && e.tipo === x.tipo && Math.abs(Number(e.importo) - x.importo) < .005 && dd(e.data, x.data) <= 2);
      if (k >= 0) { usati.add(k); x.stato = 'uguale'; x.sel = false; return; }
      k = esist.findIndex((e, j) => !usati.has(j) && e.tipo === x.tipo && dd(e.data, x.data) <= 1 && Math.abs(Number(e.importo) - x.importo) / x.importo <= .03);
      if (k >= 0) { usati.add(k); x.stato = 'simile'; x.sel = false; }
    });
    righe.forEach((x) => { if (x.giro) x.sel = false; });
    S.tmp.imp = { righe, riep: { uscite: r.riepilogo.uscite ?? null, entrate: r.riepilogo.entrate ?? null }, filtro: 'tutti' };
    render();
  } catch (e) { console.error(e); toast('Non riesco a leggere questo file', true); }
};
A.impRiga = (i) => {
  const r = S.tmp.imp.righe[i]; S.tmp.impI = i; S.tmp.impCat = r.catId;
  const agg = () => { $('#im-cat').innerHTML = chipCategorie(r.tipo, S.tmp.impCat, 'A.impCat', '<button class="chip" onclick="A.impNuovaCat()">+ Nuova</button>'); };
  S.tmp.impAgg = agg;
  sheet(`<h2>${esc(r.nome)}</h2><div class="small muted" style="margin-bottom:.3rem">${esc(r.raw).slice(0, 160)}</div>
    <label class="f">Nome<input id="im-nome" class="inp" value="${esc(r.nome)}"></label>
    <div class="stack"><span class="small muted">Categoria</span><div id="im-cat"></div></div>
    <label class="check">Ricorda per le prossime volte<input id="im-ric" type="checkbox" checked></label>
    <label class="check">Importa questo movimento<input id="im-sel" type="checkbox" ${r.sel ? 'checked' : ''}></label>
    <div class="grid2"><button class="btn ghost" onclick="closeSheet()">Annulla</button><button class="btn fill" onclick="A.impRigaOk()">Fatto</button></div>`);
  agg();
};
A.impCat = (id) => { S.tmp.impCat = id; S.tmp.impAgg(); };
A.impNuovaCat = async () => {
  const r = S.tmp.imp.righe[S.tmp.impI], nome = await askSheet('Nuova categoria', { label: 'Nome', placeholder: 'Es. Lavoro di Ruth' });
  if (!nome) return A.impRiga(S.tmp.impI);
  const nuova = await q(sb.from('categorie').insert({ casa_id: S.casaId, nome, tipo: r.tipo, ordine: 50 }).select().single());
  await caricaCasa(); S.tmp.impCat = nuova.id; A.impRiga(S.tmp.impI); S.tmp.impCat = nuova.id; S.tmp.impAgg();
};
A.impRigaOk = () => {
  const st = S.tmp.imp, i = S.tmp.impI, r = st.righe[i], nome = val('im-nome').trim() || r.nome, ric = checked('im-ric'), cat = S.tmp.impCat;
  const k = chiaveRegola(r.nome);
  st.righe.forEach((x) => { if (x === r || (ric && cat && chiaveRegola(x.nome) === k && !x.catManuale && x.tipo === r.tipo)) { x.catId = cat; } });
  r.nome = nome; r.sel = checked('im-sel'); r.catManuale = true;
  if (ric && cat) { const c = byId(S.cat, cat), m = catMadre(cat); salvaRegola(nome, c.padre_id ? `${m.nome}/${c.nome}` : c.nome); }
  closeSheet(); render();
};
A.impSalva = async () => {
  if (guard()) return;
  const st = S.tmp.imp, rows = st.righe.filter((r) => r.sel).map((r) => ({ casa_id: S.casaId, tipo: r.tipo, descrizione: r.nome, importo: r.importo, data: r.data, categoria_id: r.catId || null, metodo_id: r.metodoId || null }));
  if (!rows.length) return;
  for (let i = 0; i < rows.length; i += 100) await q(sb.from('pagamenti').insert(rows.slice(i, i + 100)));
  S.tmp.imp = null; toast(`${rows.length} movimenti importati`); location.hash = '#/movimenti';
};

boot();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

