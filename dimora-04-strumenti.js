/* =====================================================================
   STRUMENTI GRATUITI SUL TELEFONO: lettura testo, voce, codici a barre
   ===================================================================== */

async function leggiTesto(file) {
  toast('Leggo il testo… può volerci qualche secondo');
  await loadScript(LIBS.tesseract);
  const r = await Tesseract.recognize(file, 'ita');
  return r.data.text || '';
}

const MESI_RE = 'gen(?:naio)?|feb(?:braio)?|mar(?:zo)?|apr(?:ile)?|mag(?:gio)?|giu(?:gno)?|lug(?:lio)?|ago(?:sto)?|set(?:tembre)?|ott(?:obre)?|nov(?:embre)?|dic(?:embre)?';
function meseDaNome(s) { const k = s.slice(0, 3).toLowerCase(); return MESI3.indexOf(k) + 1; }
const lastDay = (y, m) => new Date(y, m, 0).getDate();
function fixYear(y) { y = +y; return y < 100 ? 2000 + y : y; }
function validDate(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > lastDay(y, m) || y < 2000 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/* tutte le date trovate in un testo (OCR o voce) */
function trovaDate(text) {
  const t = text.replace(/(\d)[Oo]/g, '$10').replace(/[Oo](\d)/g, '0$1');
  const out = [];
  let m;
  const re1 = /(\d{1,2})\s*[\/\.\-]\s*(\d{1,2})\s*[\/\.\-]\s*(\d{2,4})/g;
  while ((m = re1.exec(t))) { const d = validDate(fixYear(m[3]), +m[2], +m[1]); if (d) out.push(d); }
  const re2 = new RegExp(`(\\d{1,2})\\s+(${MESI_RE})[a-z]*\\.?\\s+(\\d{2,4})`, 'gi');
  while ((m = re2.exec(t))) { const d = validDate(fixYear(m[3]), meseDaNome(m[2]), +m[1]); if (d) out.push(d); }
  const re3 = new RegExp(`(?:^|[^\\d])(${MESI_RE})[a-z]*\\.?\\s+(\\d{4})`, 'gi');
  while ((m = re3.exec(t))) { const y = +m[2], mm = meseDaNome(m[1]); const d = validDate(y, mm, lastDay(y, mm)); if (d) out.push(d); }
  const re4 = /(?:^|[^\d\/\.\-])(\d{1,2})\s*[\/\.\-]\s*(\d{4})(?![\d\/\.\-])/g;
  while ((m = re4.exec(t))) { const y = +m[2], mm = +m[1]; const d = validDate(y, mm, lastDay(y, mm)); if (d) out.push(d); }
  return [...new Set(out)];
}

/* data di scadenza: la più lontana tra quelle plausibili */
function scadenzaDaTesto(text) {
  const rel = /tra\s+(\d+|un|una|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)\s+(giorn|settiman|mes|ann)/i.exec(text);
  if (rel) {
    const W = { un: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10 };
    const n = +rel[1] || W[rel[1].toLowerCase()] || 1; const u = rel[2].toLowerCase();
    if (u.startsWith('giorn')) return addDays(today(), n);
    if (u.startsWith('settiman')) return addDays(today(), n * 7);
    if (u.startsWith('mes')) return addMonths(today(), n);
    return addMonths(today(), n * 12);
  }
  const lim = addDays(today(), -60);
  const ds = trovaDate(text).filter((d) => d >= lim).sort();
  return ds.length ? ds[ds.length - 1] : null;
}

/* scontrino: totale e data */
function totaleDaTesto(text) {
  const lines = text.split(/\n/);
  const amount = /(\d{1,4}(?:[.\s]\d{3})*[,\.]\d{2})(?!\d)/g;
  const keys = /(totale|tot\.|importo|pagato|pagamento|euro|eur)/i;
  let best = null;
  for (const l of lines) {
    if (keys.test(l) && !/iva|resto|sconto|subtot/i.test(l)) {
      const ms = [...l.matchAll(amount)].map((x) => num(x[1].replace(/\s/g, '')));
      if (ms.length) best = Math.max(best || 0, ...ms);
    }
  }
  if (best != null) return best;
  const all = [...text.matchAll(amount)].map((x) => num(x[1].replace(/\s/g, ''))).filter((x) => x != null && x < 100000);
  return all.length ? Math.max(...all) : null;
}
function dataScontrino(text) {
  const t = today();
  const ds = trovaDate(text).filter((d) => d <= t && d >= addDays(t, -400)).sort();
  return ds.length ? ds[ds.length - 1] : null;
}

/* ---------------- voce ---------------- */
function ascolta() {
  return new Promise((res, rej) => {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return rej(new Error('Il riconoscimento vocale non è disponibile su questo browser'));
    const r = new R(); r.lang = 'it-IT'; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (e) => res(e.results[0][0].transcript);
    r.onerror = (e) => rej(new Error(e.error === 'not-allowed' ? 'Consenti l\'uso del microfono' : 'Non ho capito, riprova'));
    r.onend = () => setTimeout(() => rej(new Error('Non ho sentito niente')), 200);
    r.start(); toast('Parla ora…');
  });
}
function microfonoAttivo() { return S.imp?.microfono !== false; }

/* ---------------- codice a barre ---------------- */
async function scansiona() {
  return new Promise(async (res) => {
    let stream = null, stop = false, reader = null;
    const fine = (code, fmt) => {
      S.tmp.scanFmt = fmt || '';
      stop = true; try { reader && reader.reset(); } catch (e) { /* */ }
      if (stream) stream.getTracks().forEach((t) => t.stop());
      closeSheet(); res(code);
    };
    S.tmp.scanFine = fine;
    sheet(`<h2>Inquadra il codice a barre</h2><video id="scan-v" class="scan-video" playsinline muted></video>
      <label class="f">Oppure scrivilo<input id="scan-man" class="inp" inputmode="numeric" data-nofocus="1" placeholder="8001234567890"></label>
      <div class="grid2"><button class="btn ghost" onclick="S.tmp.scanFine(null)">Annulla</button><button class="btn fill" onclick="S.tmp.scanFine(val('scan-man')||null)">Usa questo</button></div>`);
    const video = $('#scan-v');
    try {
      if ('BarcodeDetector' in window) {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.srcObject = stream; await video.play();
        const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'] });
        const loop = async () => {
          if (stop) return;
          try { const r = await det.detect(video); if (r.length) return fine(r[0].rawValue, { ean_13: 'ean13', upc_a: 'ean13', ean_8: 'ean8', code_128: 'code128', qr_code: 'qr' }[r[0].format] || ''); } catch (e) { /* */ }
          requestAnimationFrame(loop);
        };
        loop();
      } else {
        await loadScript(LIBS.zxing);
        reader = new ZXing.BrowserMultiFormatReader();
        reader.decodeOnceFromVideoDevice(undefined, 'scan-v').then((r) => fine(r.getText(), { EAN_13: 'ean13', UPC_A: 'ean13', EAN_8: 'ean8', CODE_128: 'code128', QR_CODE: 'qr' }[ZXing.BarcodeFormat[r.getBarcodeFormat()]] || '')).catch(() => { /* annullato */ });
      }
    } catch (e) { toast('Fotocamera non disponibile: scrivi il codice a mano', true); }
  });
}
async function cercaProdottoOnline(code) {
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_it,brands,quantity`);
    const j = await r.json();
    if (j.status !== 1) return null;
    const p = j.product;
    return [p.product_name_it || p.product_name, p.brands?.split(',')[0], p.quantity].filter(Boolean).join(' · ');
  } catch (e) { return null; }
}

/* ---------------- allegati ---------------- */
async function caricaAllegato(file) {
  if (!file) return null;
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${S.casaId}/${uid()}.${ext}`;
  await q(sb.storage.from('allegati').upload(path, file, { contentType: file.type || undefined }));
  return path;
}
async function apriAllegato(path) {
  const d = await q(sb.storage.from('allegati').createSignedUrl(path, 600));
  window.open(d.signedUrl, '_blank');
}
const fileDi = (id) => document.getElementById(id)?.files?.[0] || null;

