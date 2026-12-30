/* =====================================================================
   LISTA DELLA SPESA (funziona anche senza connessione)
   ===================================================================== */
const LS_KEY = () => `casa-spesa-${S.casaId}`;
const LS_Q = () => `casa-spesa-coda-${S.casaId}`;
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } };

async function caricaSpesa() {
  if (navigator.onLine) {
    try {
      await syncSpesa();
      const r = await q(sb.from('lista_spesa').select('*').eq('casa_id', S.casaId).order('preso').order('creato_il'));
      lsSet(LS_KEY(), r); return r;
    } catch (e) { /* uso la copia locale */ }
  }
  return lsGet(LS_KEY(), []);
}
/* modifica: online va subito al server, offline finisce in coda */
async function opSpesa(op) {
  const lista = lsGet(LS_KEY(), []);
  if (op.t === 'add') lista.push(op.row);
  if (op.t === 'upd') { const r = lista.find((x) => x.id === op.id); if (r) Object.assign(r, op.patch); }
  if (op.t === 'del') { const i = lista.findIndex((x) => x.id === op.id); if (i >= 0) lista.splice(i, 1); }
  lsSet(LS_KEY(), lista);
  const coda = lsGet(LS_Q(), []); coda.push(op); lsSet(LS_Q(), coda);
  if (navigator.onLine) await syncSpesa();
}
let syncing = false;
async function syncSpesa() {
  if (syncing || !S.casaId || readOnly()) return;
  syncing = true;
  try {
    let coda = lsGet(LS_Q(), []);
    while (coda.length) {
      const op = coda[0];
      let r;
      if (op.t === 'add') r = await sb.from('lista_spesa').upsert(op.row);
      if (op.t === 'upd') r = await sb.from('lista_spesa').update(op.patch).eq('id', op.id);
      if (op.t === 'del') r = await sb.from('lista_spesa').delete().eq('id', op.id);
      if (r?.error && /fetch|network/i.test(r.error.message)) break;
      if (r?.error) console.warn('operazione scartata', r.error);
      coda.shift(); lsSet(LS_Q(), coda);
    }
  } finally { syncing = false; }
}

V.spesa = async () => {
  const lista = await caricaSpesa();
  S.tmp.spesa = lista;
  const auto = lista.filter((x) => !x.preso && (x.origine === 'auto' || x.origine === 'finito')).sort((a, b) => (a.origine === 'finito' ? 0 : 1) - (b.origine === 'finito' ? 0 : 1)), mano = lista.filter((x) => !x.preso && x.origine !== 'auto' && x.origine !== 'finito'), presi = lista.filter((x) => x.preso);
  const coda = lsGet(LS_Q(), []).length;
  const riga = (x) => swipe(`<div class="item"><label class="row grow" style="cursor:pointer"><input type="checkbox" ${x.preso ? 'checked' : ''} style="width:1.4rem;height:1.4rem;accent-color:var(--accent)" onchange="A.spToggle('${x.id}',this.checked)">
      <span class="grow ${x.preso ? 'strike' : ''}">${esc(x.nome)}${x.origine === 'finito' ? '<br><span class="tag r">Finito in cambusa</span>' : x.origine === 'auto' ? '<br><span class="tag w">Sotto la scorta minima</span>' : ''}</span>${x.quantita ? `<span class="small muted">${n2(x.quantita)} ${esc(unitaBreve(x.unita))}</span>` : ''}</label>
      <button class="sq" style="border:0" aria-label="Togli ${esc(x.nome)}" onclick="A.spDel('${x.id}')">${icon('x', 16)}</button></div>`, [['Togli', 'rosso', `A.spDel('${x.id}')`]]);
  const sez = (t, arr, hint = '') => (arr.length ? `<div class="stack"><div class="between"><h2 ${t === 'Nel carrello' ? 'class="muted"' : ''}>${t}</h2><span class="tiny muted">${hint}</span></div><div class="card list">${arr.map(riga).join('')}</div></div>` : '');
  return `${casaHeader()}
  <h1 style="margin-bottom:.75rem">Lista della spesa</h1>
  <div class="stack-l">
    ${!navigator.onLine || coda ? `<div class="note n small row">${icon('wifi', 16)}${!navigator.onLine ? 'Senza connessione · le modifiche si sincronizzano appena torna la rete' : `${coda} modifiche in attesa di sincronizzazione`}</div>` : ''}
    <div class="row card" style="padding:.3rem .3rem .3rem .8rem">
      <input id="sp-in" class="grow" style="border:0;outline:0;background:transparent;font-size:1rem;min-height:2.6rem" placeholder="Aggiungi qualcosa…" onkeydown="if(event.key==='Enter')A.spAdd()">
      ${microfonoAttivo() ? `<button class="sq" aria-label="Detta a voce" onclick="A.spVoce()">${icon('mic', 18)}</button>` : ''}
      <button class="sq" style="background:var(--accent);border-color:var(--accent);color:#fff" aria-label="Aggiungi" onclick="A.spAdd()">${icon('plus', 18)}</button></div>
    ${sez('Dalla cambusa', auto, 'aggiunti da soli')}${sez('Aggiunti a mano', mano)}${sez('Nel carrello', presi)}
    ${!lista.length ? '<div class="card empty">La lista è vuota</div>' : ''}
    <div class="row"><label class="btn dark" style="cursor:pointer;min-height:3.2rem">${icon('cam', 18)}Scontrino<input id="sp-scontrino" type="file" accept="image/*" capture="environment" class="sr" onchange="A.spScontrino()"></label>
      <button class="btn primary grow" onclick="A.spFine()" ${presi.length ? '' : 'disabled'}>Fine spesa · in cambusa</button></div>
  </div>`;
};
async function aggiungiVoci(testo) {
  const nomi = testo.split(/,|\s+e\s+|\n/i).map((s) => s.trim()).filter(Boolean);
  for (const nome of nomi) {
    const m = /^(\d+)\s+(.+)$/.exec(nome);
    await opSpesa({ t: 'add', row: { id: uid(), casa_id: S.casaId, nome: cap(m ? m[2] : nome), quantita: m ? +m[1] : null, origine: 'manuale', preso: false, creato_il: new Date().toISOString() } });
  }
  return nomi.length;
}
A.spAdd = async () => { if (guard()) return; const t = val('sp-in'); if (!t) return; await aggiungiVoci(t); render(); };
A.spVoce = async () => {
  if (guard()) return;
  try { const t = await ascolta(); const n = await aggiungiVoci(t); toast(`Aggiunti ${n}: ${t}`); render(); } catch (e) { toast(e.message, true); }
};
A.spToggle = async (id, v) => { if (guard()) return; await opSpesa({ t: 'upd', id, patch: { preso: v, preso_il: v ? new Date().toISOString() : null } }); render(); };
A.spDel = async (id) => { if (guard()) return; await opSpesa({ t: 'del', id }); render(); };
A.spFine = async () => {
  if (guard()) return;
  if (!navigator.onLine) return toast('Per mettere in cambusa serve la connessione: la lista resta salvata', true);
  const presi = S.tmp.spesa.filter((x) => x.preso);
  let n = 0;
  for (const x of presi) {
    if (x.prodotto_id) {
      const p = await q(sb.from('prodotti').select('durata_tipica_giorni').eq('id', x.prodotto_id).single());
      await q(sb.from('lotti').insert({ casa_id: S.casaId, prodotto_id: x.prodotto_id, quantita: x.quantita || 1, scadenza: p.durata_tipica_giorni ? addDays(today(), p.durata_tipica_giorni) : null }));
      n++;
    }
    await opSpesa({ t: 'del', id: x.id });
  }
  toast(n ? `${n} prodotti messi in cambusa: controlla le scadenze` : 'Spesa chiusa'); render();
};
A.spScontrino = async () => {
  const f = fileDi('sp-scontrino'); if (!f) return;
  let tot = null, d = null;
  try { const txt = await leggiTesto(f); tot = totaleDaTesto(txt); d = dataScontrino(txt); } catch (e) { toast(traduciErrore(e), true); }
  S.tmp.scontrino = f;
  S.tmp.scSave = async () => {
    if (guard()) return;
    const importo = num(val('sc-imp')); if (!importo) return toast('Inserisci il totale', true);
    const allegato = await caricaAllegato(S.tmp.scontrino);
    const cat = S.cat.find((c) => c.nome === 'Spesa alimentare');
    await q(sb.from('pagamenti').insert({ casa_id: S.casaId, tipo: 'uscita', categoria_id: cat?.id || null, importo, data: val('sc-data') || today(), descrizione: val('sc-neg') ? 'Spesa · ' + val('sc-neg') : 'Spesa', metodo_id: val('sc-met') || null, allegato }));
    closeSheet(); toast('Spesa registrata nel bilancio');
  };
  sheet(`<h2>Scontrino</h2><div class="small muted">${tot ? 'Ho letto il totale: controllalo.' : 'Non ho trovato il totale: inseriscilo a mano.'}</div>
    <label class="f">Totale<input id="sc-imp" class="inp money" inputmode="decimal" value="${moneyStr(tot)}"></label>
    <div class="grid2"><label class="f">Data<input id="sc-data" class="inp" type="date" value="${d || today()}"></label><label class="f">Negozio<input id="sc-neg" class="inp"></label></div>
    <label class="f">Pagato con<select id="sc-met" class="inp"><option value="">—</option>${S.met.filter((m) => !m.archiviato).map((m) => `<option value="${m.id}">${esc(m.nome)}</option>`).join('')}</select></label>
    <div class="grid2"><button class="btn ghost" onclick="closeSheet()">Annulla</button><button class="btn fill" onclick="S.tmp.scSave()">Salva nel bilancio</button></div>`);
};

