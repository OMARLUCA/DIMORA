/* =====================================================================
   LETTURA DOCUMENTI: PDF (testo esatto) e foto/scansioni (PaddleOCR sul telefono)
   Ricostruzione di tabelle con date e importi (piani di ammortamento, rate…)
   ===================================================================== */
const DOC_LIBS = {
  pdfjs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
  pdfjsWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
  paddle: 'https://esm.sh/@paddleocr/paddleocr-js@0.4.2?deps=onnxruntime-web@1.24.3',
  ortWasm: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.24.3/dist/',
};

/* ---------- PaddleOCR (con Tesseract come riserva) ---------- */
let paddlePromise = null;
function caricaPaddle() {
  if (!paddlePromise) {
    paddlePromise = (async () => {
      const mod = await import(DOC_LIBS.paddle);
      return mod.PaddleOCR.create({ lang: 'it', ocrVersion: 'PP-OCRv6', ortOptions: { backend: 'wasm', wasmPaths: DOC_LIBS.ortWasm } });
    })().catch((e) => { paddlePromise = null; throw e; });
  }
  return paddlePromise;
}
/* immagine → elenco di parole/righe con posizione */
async function ocrToken(img, avanzamento) {
  try {
    avanzamento && avanzamento('Preparo la lettura (la prima volta scarica circa 20 MB)…');
    const ocr = await caricaPaddle();
    avanzamento && avanzamento('Leggo il testo…');
    const [res] = await ocr.predict(img);
    return res.items.filter((it) => it.text && it.text.trim()).map((it) => {
      const xs = it.poly.map((p) => p[0]), ys = it.poly.map((p) => p[1]);
      const y0 = Math.min(...ys), y1 = Math.max(...ys);
      return { x: Math.min(...xs), x1: Math.max(...xs), y: (y0 + y1) / 2, h: Math.max(4, y1 - y0), t: it.text.trim() };
    });
  } catch (e) {
    console.warn('PaddleOCR non disponibile, uso Tesseract', e);
    avanzamento && avanzamento('Leggo il testo (modalità semplice)…');
    await loadScript(LIBS.tesseract);
    const r = await Tesseract.recognize(img, 'ita');
    return (r.data.lines || []).map((l) => ({ x: l.bbox.x0, x1: l.bbox.x1, y: (l.bbox.y0 + l.bbox.y1) / 2, h: Math.max(4, l.bbox.y1 - l.bbox.y0), t: l.text.trim() })).filter((w) => w.t);
  }
}

/* ---------- PDF ---------- */
async function caricaPdfJs() {
  await loadScript(DOC_LIBS.pdfjs);
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = DOC_LIBS.pdfjsWorker;
  return window.pdfjsLib;
}
async function tokenPdf(file, avanzamento) {
  const lib = await caricaPdfJs();
  const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  const pagine = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    avanzamento && avanzamento(`Leggo la pagina ${n} di ${pdf.numPages}…`);
    const page = await pdf.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    let tok = tc.items.filter((i) => i.str && i.str.trim()).map((i) => {
      const h = Math.abs(i.transform[3]) || 8;
      return { x: i.transform[4], x1: i.transform[4] + (i.width || 0), y: vp.height - i.transform[5] - h / 2, h, t: i.str.trim() };
    });
    if (tok.map((t) => t.t).join('').length < 30) {
      // pagina scansionata: la disegno e la leggo con l'OCR
      const scala = 2.2, vp2 = page.getViewport({ scale: scala });
      const canvas = document.createElement('canvas'); canvas.width = vp2.width; canvas.height = vp2.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp2 }).promise;
      tok = await ocrToken(canvas, (m) => avanzamento && avanzamento(`Pagina ${n}: ${m}`));
    }
    pagine.push(tok);
  }
  return pagine;
}
/* file qualsiasi → pagine di token */
async function leggiDocumento(file, avanzamento) {
  if (/pdf/i.test(file.type) || /\.pdf$/i.test(file.name)) return tokenPdf(file, avanzamento);
  const bmp = await createImageBitmap(file).catch(() => null);
  return [await ocrToken(bmp || file, avanzamento)];
}

/* ---------- token → righe di testo ---------- */
function righeDaToken(tok) {
  const s = tok.slice().sort((a, b) => a.y - b.y);
  const hMed = s.length ? s.map((t) => t.h).sort((a, b) => a - b)[Math.floor(s.length / 2)] : 10;
  const righe = [];
  for (const t of s) {
    const r = righe[righe.length - 1];
    if (r && Math.abs(t.y - r.y) <= hMed * 0.55) { r.items.push(t); r.y = (r.y * (r.items.length - 1) + t.y) / r.items.length; } else righe.push({ y: t.y, items: [t] });
  }
  return righe.map((r) => r.items.sort((a, b) => a.x - b.x));
}
/* sostituisce la vecchia lettura testo (scontrini, date sulle confezioni) */
leggiTesto = async function (file) {
  toast('Leggo il testo…');
  const pagine = await leggiDocumento(file);
  return pagine.map((p) => righeDaToken(p).map((r) => r.map((t) => t.t).join(' ')).join('\n')).join('\n');
};

/* ---------- tabella con date e importi ---------- */
const RE_DATA = /(\d{1,2})[\/\.\-](\d{1,2})[\/\.\-](\d{2,4})/;
const RE_IMPORTO = /^-?(?:\d{1,3}(?:[.\s']\d{3})+|\d+)(?:,\d{1,4})$|^-?\d+\.\d{2}$|^-?\d{1,3}(?:,\d{3})+\.\d{2}$/;
function numeroIt(s) {
  s = s.replace(/[€\s']/g, '');
  if (/^-?\d{1,3}(,\d{3})+\.\d{2}$/.test(s)) return parseFloat(s.replace(/,/g, ''));
  if (s.includes(',')) return parseFloat(s.replace(/\./g, '').replace(',', '.'));
  return parseFloat(s);
}
function analizzaRiga(items) {
  const pezzi = items.flatMap((t) => t.t.split(/\s+/).map((p) => ({ p: p.replace(/[€%]/g, ''), x: t.x })));
  let data = null, numero = null; const importi = [];
  for (const { p, x } of pezzi) {
    const m = RE_DATA.exec(p);
    if (m && !data) { const d = validDate(fixYear(m[3]), +m[2], +m[1]); if (d) { data = d; continue; } }
    if (RE_IMPORTO.test(p)) { importi.push({ v: numeroIt(p), x, decimali: /[,.]\d+$/.test(p) }); continue; }
    if (/^\d{1,3}$/.test(p) && !data && numero == null) numero = +p;
  }
  return data ? { data, numero, importi: importi.filter((i) => i.decimali || i.v >= 1000) } : null;
}
function estraiTabella(pagine) {
  const righe = [];
  pagine.forEach((tok) => righeDaToken(tok).forEach((r) => { const a = analizzaRiga(r); if (a && a.importi.length) righe.push(a); }));
  if (!righe.length) return null;
  // numero di colonne più frequente
  const freq = {}; righe.forEach((r) => (freq[r.importi.length] = (freq[r.importi.length] || 0) + 1));
  const k = +Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0];
  const buone = righe.filter((r) => r.importi.length === k).sort((a, b) => (a.data < b.data ? -1 : 1));
  // tolgo date doppie
  const viste = new Set(); const rows = buone.filter((r) => !viste.has(r.data) && viste.add(r.data));
  const col = (i) => rows.map((r) => r.importi[i].v);
  const ruoli = { importo: null, capitale: null, interessi: null, residuo: null };
  const andamento = (v) => { let su = 0, giu = 0; for (let i = 1; i < v.length; i++) { if (v[i] > v[i - 1] + 0.005) su++; else if (v[i] < v[i - 1] - 0.005) giu++; } return su - giu; };
  // debito residuo: la colonna più grande che scende
  if (k >= 3) {
    let best = null;
    for (let i = 0; i < k; i++) { const v = col(i); const m = v.reduce((a, b) => a + b, 0) / v.length; if (andamento(v) < 0 && (!best || m > best.m)) best = { i, m }; }
    if (best) ruoli.residuo = best.i;
  }
  // rata = capitale + interessi
  let trovato = false;
  for (let r = 0; r < k && !trovato; r++) for (let a = 0; a < k && !trovato; a++) for (let b = a + 1; b < k && !trovato; b++) {
    if ([a, b].includes(r) || [r, a, b].includes(ruoli.residuo)) continue;
    const ok = rows.filter((x) => Math.abs(x.importi[a].v + x.importi[b].v - x.importi[r].v) < 0.06).length;
    if (ok >= rows.length * 0.7) {
      trovato = true; ruoli.importo = r;
      const [inc, dec] = andamento(col(a)) >= andamento(col(b)) ? [a, b] : [b, a];
      ruoli.capitale = inc; ruoli.interessi = dec;
    }
  }
  if (ruoli.importo == null) {
    // senza scomposizione: prendo la prima colonna che non è il residuo
    ruoli.importo = [...Array(k).keys()].find((i) => i !== ruoli.residuo) ?? 0;
  }
  return { rows, k, ruoli };
}

/* ---------- schermata di importazione ---------- */
V.importa = async (voceId) => {
  const v = await q(sb.from('voci').select('*').eq('id', voceId).single());
  S.tmp.imp = { v, tab: null };
  return `${topbar('Carica il piano delle rate', 'voce/' + voceId, esc(v.nome))}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="note n small">Carica il PDF della banca o una foto del piano (mutuo, finanziamento, rate TARI…). La lettura avviene sul telefono: il documento non viene inviato a nessuno.</div>
    <label class="btn fill block" style="cursor:pointer">${icon('clip', 18)}Scegli PDF o foto<input id="imp-file" type="file" accept="application/pdf,image/*" class="sr" onchange="A.impLeggi()"></label>
    <div id="imp-stato" class="small muted"></div>
    <div id="imp-anteprima"></div></div>`;
};
A.impLeggi = async () => {
  const f = fileDi('imp-file'); if (!f) return;
  const st = (m) => { const e = $('#imp-stato'); if (e) e.textContent = m; };
  $('#imp-anteprima').innerHTML = '';
  try {
    const pagine = await leggiDocumento(f, st);
    const tab = estraiTabella(pagine);
    if (!tab || tab.rows.length < 2) { st('Non ho trovato una tabella con date e importi. Prova con il PDF originale della banca o una foto più nitida e dritta.'); return; }
    S.tmp.imp.tab = tab; st('');
    disegnaAnteprima();
  } catch (e) { console.error(e); st('Errore nella lettura: ' + traduciErrore(e)); }
};
function disegnaAnteprima() {
  const { tab } = S.tmp.imp; const { rows, k, ruoli } = tab;
  const ROLES = [['importo', 'Importo rata'], ['capitale', 'Quota capitale'], ['interessi', 'Quota interessi'], ['residuo', 'Debito residuo']];
  const sel = (role) => `<select class="inp" onchange="A.impRuolo('${role}',this.value)"><option value="">— nessuna —</option>${[...Array(k).keys()].map((i) => `<option value="${i}" ${ruoli[role] === i ? 'selected' : ''}>Colonna ${i + 1} (es. ${n2(rows[0].importi[i].v)})</option>`).join('')}</select>`;
  const mostra = rows.length > 14 ? [...rows.slice(0, 8), null, ...rows.slice(-4)] : rows;
  const cella = (r, role) => (ruoli[role] == null ? '<td class="muted">–</td>' : `<td class="right nowrap">${n2(r.importi[ruoli[role]].v)}</td>`);
  const tot = sum(rows, (r) => r.importi[ruoli.importo]?.v);
  $('#imp-anteprima').innerHTML = `<div class="stack-l">
    <div class="note g"><div class="bold">Trovate ${rows.length} rate</div><div class="small">dal ${fmtD(rows[0].data)} al ${fmtD(rows[rows.length - 1].data)} · totale ${eur(tot)}</div></div>
    <div class="stack"><h2 class="h2s">Controlla le colonne</h2><div class="card pad stack">${ROLES.map(([r, l]) => `<label class="f">${l}${sel(r)}</label>`).join('')}</div></div>
    <div class="card" style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.8rem">
      <thead><tr class="muted"><th class="right">N.</th><th style="text-align:left;padding:.5rem">Data</th><th class="right">Rata</th><th class="right">Capitale</th><th class="right">Interessi</th><th class="right" style="padding-right:.5rem">Residuo</th></tr></thead>
      <tbody>${mostra.map((r, i) => (r ? `<tr style="border-top:1px solid var(--line2)"><td class="right muted">${r.numero ?? ''}</td><td style="padding:.45rem">${fmtD(r.data)}</td>${cella(r, 'importo')}${cella(r, 'capitale')}${cella(r, 'interessi')}${cella(r, 'residuo').replace('nowrap">', 'nowrap" style="padding-right:.5rem">')}</tr>` : `<tr><td colspan="6" class="muted" style="text-align:center;padding:.3rem">…</td></tr>`)).join('')}</tbody></table></div>
    <div class="tiny muted">Le rate già pagate restano come sono. Le altre vengono sostituite con quelle del documento.</div>
    <button class="btn primary" onclick="A.impConferma()">Importa ${rows.length} rate</button></div>`;
}
A.impRuolo = (role, v) => { S.tmp.imp.tab.ruoli[role] = v === '' ? null : +v; disegnaAnteprima(); };
A.impConferma = async () => {
  if (guard()) return;
  const { v, tab } = S.tmp.imp; const { rows, ruoli } = tab;
  if (ruoli.importo == null) return toast('Scegli la colonna dell\'importo della rata', true);
  const val = (r, role) => (ruoli[role] == null ? null : r.importi[ruoli[role]].v);
  const payload = rows.map((r, i) => ({ data: r.data, numero: r.numero ?? i + 1, importo: val(r, 'importo'), capitale: val(r, 'capitale'), interessi: val(r, 'interessi'), residuo: val(r, 'residuo') }));
  const n = await q(sb.rpc('importa_piano', { p_voce: v.id, p_rate: payload }));
  toast(`${n} rate importate`); go('voce/' + v.id);
};
A.rimuoviPiano = async (id) => {
  if (guard()) return;
  if (!(await confirmSheet('Togliere il piano caricato?', 'Le rate non ancora pagate tornano a essere calcolate in automatico con l\'importo della voce. Quelle pagate restano.', 'Togli il piano', true))) return;
  await q(sb.rpc('rimuovi_piano', { p_voce: id })); toast('Piano rimosso'); render();
};

/* riepilogo del piano dentro la scheda della voce */
async function riepilogoPiano(v) {
  if (!v.piano_importato) return '';
  const sc = await q(sb.from('v_scadenze').select('data,stato,pagamento_id,importo_previsto,quota_interessi,debito_residuo,numero_rata').eq('voce_id', v.id).order('data'));
  const pagate = sc.filter((s) => s.pagamento_id), restanti = sc.filter((s) => !s.pagamento_id && s.stato !== 'saltata');
  const prossima = restanti[0];
  const residuo = (pagate.length ? pagate[pagate.length - 1].debito_residuo : null) ?? (prossima ? null : 0);
  const y = today().slice(0, 4);
  const intAnno = sum(sc.filter((s) => s.data.startsWith(y)), (s) => s.quota_interessi);
  return `<div class="card pad stack">
    <div class="between"><h2>Piano delle rate</h2><span class="tag g">da documento</span></div>
    <div class="grid2">
      <div><div class="tiny muted">Rate pagate</div><div class="bold">${pagate.length} di ${sc.length}</div></div>
      <div><div class="tiny muted">Debito residuo</div><div class="bold">${residuo != null ? eur(residuo) : '—'}</div></div>
      <div><div class="tiny muted">Prossima rata</div><div class="bold">${prossima ? `${eur(prossima.importo_previsto)} · ${fmtDs(prossima.data)}` : 'finito'}</div></div>
      <div><div class="tiny muted">Interessi ${y}</div><div class="bold">${intAnno ? eur(intAnno) : '—'}</div></div></div>
    <div class="row wrap" style="gap:.4rem"><a class="btn sm" href="#/importa/${v.id}">Carica un piano aggiornato</a><button class="btn sm ghost" onclick="A.rimuoviPiano('${v.id}')">Togli il piano</button></div></div>`;
}

