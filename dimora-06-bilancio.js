/* =====================================================================
   BILANCIO: mese, pagamenti, voci, spesa veloce, prima configurazione
   ===================================================================== */

async function datiPeriodo(da, a) {
  const [scad, extra] = await Promise.all([
    q(sb.from('v_scadenze').select('*').eq('casa_id', S.casaId).gte('data', da).lte('data', a).order('data')),
    q(sb.from('pagamenti').select('*').eq('casa_id', S.casaId).is('scadenza_id', null).is('annullato_il', null).gte('data', da).lte('data', a).order('data')),
  ]);
  return { scad: scad.filter((s) => s.stato !== 'saltata'), extra };
}
const impScad = (s) => (s.pagamento_id ? Number(s.importo_pagato) : Number(s.importo_previsto));

A.mese = (d) => { S.mese = monthStart(addMonths(S.mese, d)); render(); };

/* riepilogo del giorno: bollette, cibo, contratti, promemoria */
async function riepilogoOggi(grezzo = false) {
  const t = today(), nb = S.imp.giorni_avviso_bollette ?? 3, nc = S.imp.giorni_avviso_cibo ?? 2;
  const [bol, cibo, contr, prom] = await Promise.all([
    q(sb.from('v_scadenze').select('id,voce,data,importo_previsto,tipo').eq('casa_id', S.casaId).eq('stato', 'da_pagare').is('pagamento_id', null).lte('data', addDays(t, nb)).order('data').limit(20)),
    modulo('cambusa') ? q(sb.from('lotti').select('id').eq('casa_id', S.casaId).eq('stato', 'in_casa').eq('avviso_nascosto', false).not('scadenza', 'is', null).lte('scadenza', addDays(t, nc))) : [],
    q(sb.from('voci').select('id,nome,fine_contratto,giorni_avviso_contratto').eq('casa_id', S.casaId).eq('stato', 'attiva').eq('avviso_contratto', true).not('fine_contratto', 'is', null).gte('fine_contratto', t).lte('fine_contratto', addDays(t, 120))),
    q(sb.from('promemoria').select('id,titolo,data,giorni_avviso').eq('casa_id', S.casaId).eq('completato', false).eq('tipo', 'scadenza').lte('data', addDays(t, 365))),
  ]);
  const righe = [];
  const bu = bol.filter((b) => b.tipo === 'uscita');
  if (bu.length) righe.push(`<a href="#/mese" style="color:inherit">${bu.length} ${bu.length === 1 ? 'pagamento' : 'pagamenti'} entro ${nb} giorni o scaduti: ${eur(sum(bu, (b) => b.importo_previsto))}</a>`);
  if (cibo.length) righe.push(`<a href="#/cambusa" style="color:inherit">${cibo.length} ${cibo.length === 1 ? 'prodotto' : 'prodotti'} da usare presto in cambusa</a>`);
  contr.filter((c) => daysBetween(t, c.fine_contratto) <= (c.giorni_avviso_contratto || 30)).forEach((c) => righe.push(`<a href="#/voce/${c.id}" style="color:inherit">Contratto ${esc(c.nome)} in scadenza il ${fmtD(c.fine_contratto)}: confronta le offerte</a>`));
  prom.filter((p) => daysBetween(t, p.data) <= (p.giorni_avviso || 30)).forEach((p) => righe.push(`<a href="#/promemoria" style="color:inherit">${esc(p.titolo)}: ${fmtD(p.data)}</a>`));
  righe.push(...(await avvisiCollab()));
  const altre = S.assistenza ? [] : S.case.filter((c) => c.id !== S.casaId);
  if (altre.length) {
    const ab = await q(sb.from('v_scadenze').select('casa_id,tipo').in('casa_id', altre.map((c) => c.id)).eq('stato', 'da_pagare').is('pagamento_id', null).lte('data', addDays(t, nb)));
    altre.forEach((c) => { const n = ab.filter((x) => x.casa_id === c.id && x.tipo === 'uscita').length; if (n) righe.push(`<a href="javascript:void 0" onclick="cambiaCasa('${c.id}')" style="color:inherit">${esc(c.nome)}: ${n} ${n === 1 ? 'pagamento' : 'pagamenti'} in scadenza ›</a>`); });
  }
  if (grezzo) return righe;
  if (!righe.length) return '';
  return `<div class="note w"><div class="bold warn">Oggi</div>${righe.map((r) => `<div class="small">• ${r}</div>`).join('')}</div>`;
}

/* ---------------- pagare una scadenza ---------------- */
V.paga = async (id) => {
  const s = await q(sb.from('v_scadenze').select('*').eq('id', id).single());
  if (s.pagamento_id) { go('pagamento/' + s.pagamento_id); return null; }
  const v = await q(sb.from('voci').select('*').eq('id', s.voce_id).single());
  S.tmp.paga = { s, v, metodo: v.metodo_id };
  let ultimo = null;
  if (v.registra_consumi) {
    const p = await q(sb.from('pagamenti').select('importo,consumo').eq('voce_id', v.id).is('annullato_il', null).not('consumo', 'is', null).order('data', { ascending: false }).limit(1));
    if (p[0] && Number(p[0].consumo)) ultimo = Number(p[0].importo) / Number(p[0].consumo);
  }
  S.tmp.paga.ultimo = ultimo;
  const entr = v.tipo === 'entrata';
  return `${topbar((entr ? 'Incassa · ' : 'Paga · ') + v.nome, 'mese', `Scadenza del ${fmtD(s.data)}${s.numero_rata ? ` · rata ${s.numero_rata} di ${v.numero_rate}` : ''}`)}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="card pad stack">
      <label class="f">Importo ${entr ? 'incassato' : 'pagato'}<input id="pg-imp" class="inp money" inputmode="decimal" value="${moneyStr(s.importo_previsto)}" oninput="A.pagaCalcola()"></label>
      <div id="pg-diff" class="small"></div></div>
    <label class="f">Data<input id="pg-data" class="inp" type="date" value="${today()}"></label>
    <div class="stack"><span class="small muted">${entr ? 'Ricevuto con' : 'Pagato con'}</span><div class="chips" id="pg-met">${S.met.filter((m) => !m.archiviato).map((m) => `<button class="chip ${m.id === v.metodo_id ? 'on' : ''}" onclick="A.pagaMetodo('${m.id}')">${esc(m.nome)}</button>`).join('')}</div></div>
    ${v.registra_consumi ? `<div class="card pad stack"><label class="f">Consumo del periodo (${esc(v.unita_consumo || 'kWh')})<input id="pg-cons" class="inp" inputmode="decimal" oninput="A.pagaCalcola()"></label><div id="pg-prezzo" class="small muted"></div></div>` : ''}
    ${v.detraibile ? `<label class="f">Per chi (detrazioni)<select id="pg-per" class="inp">${S.per.filter((p) => !p.archiviata).map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select></label>` : ''}
    <label class="btn dashed block" style="cursor:pointer">${icon('cam', 18)}<span id="pg-fname">Foto della bolletta o PDF</span><input id="pg-file" type="file" accept="image/*,application/pdf" class="sr" onchange="$('#pg-fname').textContent=this.files[0]?.name||'Foto della bolletta o PDF'"></label>
    <button class="btn primary" onclick="A.pagaSalva()">${entr ? 'Segna come incassata' : 'Segna come pagata'}</button>
    <button class="btn ghost" onclick="A.saltaScadenza('${s.id}')">Salta questa scadenza</button>
  </div>`;
};
A.pagaMetodo = (id) => { S.tmp.paga.metodo = id; document.querySelectorAll('#pg-met .chip').forEach((c) => c.classList.toggle('on', c.getAttribute('onclick').includes(id))); };
A.pagaCalcola = () => {
  const { s, ultimo } = S.tmp.paga; const imp = num(val('pg-imp'));
  const d = imp == null ? 0 : imp - Number(s.importo_previsto);
  $('#pg-diff').innerHTML = imp == null || Math.abs(d) < 0.01 ? '' : `<span class="${d > 0 ? 'warn' : 'ok'} bold">${eur(Math.abs(d))} ${d > 0 ? 'più' : 'meno'} della stima</span>`;
  const c = num(val('pg-cons'));
  if ($('#pg-prezzo')) $('#pg-prezzo').innerHTML = imp && c ? `Prezzo medio <b>${n2((imp / c).toFixed(3))} €/${esc(S.tmp.paga.v.unita_consumo || 'kWh')}</b>${ultimo ? ` · la volta scorsa ${n2(ultimo.toFixed(3))}` : ''}` : '';
};
A.pagaSalva = async () => {
  if (guard()) return;
  const { s, v, metodo } = S.tmp.paga;
  const importo = num(val('pg-imp'));
  if (importo == null) return toast('Inserisci l\'importo', true);
  const allegato = await caricaAllegato(fileDi('pg-file'));
  await q(sb.from('pagamenti').insert({
    casa_id: S.casaId, tipo: v.tipo, scadenza_id: s.id, voce_id: v.id, categoria_id: v.categoria_id, importo,
    data: val('pg-data') || today(), metodo_id: metodo || null, consumo: num(val('pg-cons')), allegato,
    detraibile: v.detraibile, persona_id: v.detraibile ? val('pg-per') || null : null, descrizione: v.nome,
  }));
  toast(v.tipo === 'entrata' ? 'Incasso registrato' : 'Pagamento registrato'); go('mese');
};
A.saltaScadenza = async (id) => {
  if (guard()) return;
  if (!(await confirmSheet('Saltare questa scadenza?', 'Non verrà più mostrata tra quelle da pagare. Utile se un mese la bolletta non arriva.'))) return;
  await q(sb.from('scadenze').update({ stato: 'saltata' }).eq('id', id));
  toast('Scadenza saltata'); go('mese');
};

/* ---------------- pagamento registrato ---------------- */
V.pagamento = async (id) => {
  const p = await q(sb.from('pagamenti').select('*').eq('id', id).single());
  const v = p.voce_id ? await q(sb.from('voci').select('nome,unita_consumo').eq('id', p.voce_id).single()) : null;
  S.tmp.pag = p;
  const nome = v?.nome || p.descrizione || catName(p.categoria_id);
  const annullato = !!p.annullato_il;
  return `${topbar(nome, 'mese', p.tipo === 'entrata' ? 'Incasso' : 'Pagamento')}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="card pad stack" style="gap:.2rem"><span class="small muted">${p.tipo === 'entrata' ? 'Incassato' : 'Pagato'}</span><span class="big">${eur(p.importo)}</span>
      ${annullato ? '<span class="small danger bold">Annullato</span>' : `<span class="small ok bold">Registrato il ${fmtD(p.creato_il.slice(0, 10))}</span>`}</div>
    <div class="card list">
      ${p.descrizione ? `<div class="item"><span class="grow">Descrizione</span><b>${esc(p.descrizione)}</b></div>` : ''}
      <div class="item"><span class="grow">Data</span><b>${fmtD(p.data)}</b></div>
      <div class="item"><span class="grow">Metodo</span><b>${esc(metName(p.metodo_id) || '—')}</b></div>
      <div class="item"><span class="grow">Categoria</span><b>${esc(catName(p.categoria_id))}</b></div>
      ${p.consumo ? `<div class="item"><span class="grow">Consumo</span><b>${n2(p.consumo)} ${esc(v?.unita_consumo || '')}</b></div>` : ''}
      ${p.detraibile ? `<div class="item"><span class="grow">Detraibile</span><b>${esc(byId(S.per, p.persona_id)?.nome || 'sì')}</b></div>` : ''}
      <div class="item"><span class="grow">Allegato</span>${p.allegato ? `<button class="btn sm" onclick="apriAllegato('${esc(p.allegato)}')">Apri</button>` : '<span class="muted small">nessuno</span>'}</div>
    </div>
    ${annullato ? '' : `<button class="btn" onclick="A.pagModifica()">Modifica</button>
    <button class="btn red" onclick="A.pagAnnulla()">Annulla pagamento</button>
    <div class="tiny muted">Se annulli, la scadenza torna tra quelle da pagare. La modifica resta nel registro.</div>`}
  </div>`;
};
A.pagModifica = async () => {
  if (guard()) return;
  const p = S.tmp.pag, perVoce = !!(p.voce_id || p.scadenza_id);
  S.tmp.pm = { tipo: p.tipo, cat: p.categoria_id, met: p.metodo_id };
  const catHtml = () => { $('#pm-cat').innerHTML = chipCategorie(S.tmp.pm.tipo, S.tmp.pm.cat, 'A.pmCat'); };
  S.tmp.pmCatHtml = catHtml;
  S.tmp.pagSave = async () => {
    const importo = num(val('pm-imp'));
    if (!(importo > 0)) return toast('Inserisci un importo valido', true);
    const det = modulo('detrazioni') && checked('pm-det');
    const row = { tipo: S.tmp.pm.tipo, importo, data: val('pm-data') || p.data, categoria_id: S.tmp.pm.cat || null, metodo_id: S.tmp.pm.met || null,
      descrizione: val('pm-desc').trim() || null, detraibile: det, persona_id: det ? val('pm-per') || null : null };
    if (p.consumo != null) row.consumo = num(val('pm-cons'));
    const f = fileDi('pm-file'); if (f) row.allegato = await caricaAllegato(f);
    await q(sb.from('pagamenti').update(row).eq('id', p.id));
    closeSheet(); toast('Pagamento aggiornato'); render();
  };
  sheet(`<h2>Modifica ${p.tipo === 'entrata' ? 'incasso' : 'pagamento'}</h2>
    ${perVoce ? '' : `<div class="seg" id="pm-tipo"><button class="${p.tipo === 'uscita' ? 'on' : ''}" onclick="A.pmTipo('uscita')">Spesa</button><button class="${p.tipo === 'entrata' ? 'on' : ''}" onclick="A.pmTipo('entrata')">Entrata</button></div>`}
    <label class="f">Importo<input id="pm-imp" class="inp money" inputmode="decimal" value="${moneyStr(p.importo)}"></label>
    <label class="f">Cosa<input id="pm-desc" class="inp" value="${esc(p.descrizione || '')}" placeholder="Es. idraulico"></label>
    <div class="stack"><span class="small muted">Categoria</span><div id="pm-cat"></div></div>
    <div class="stack"><span class="small muted">Pagato con</span><div class="chips" id="pm-met">${S.met.filter((m) => !m.archiviato || m.id === p.metodo_id).map((m) => `<button class="chip ${m.id === p.metodo_id ? 'on' : ''}" data-id="${m.id}" onclick="A.pmMet('${m.id}')">${esc(m.nome)}</button>`).join('')}</div></div>
    <label class="f">Data<input id="pm-data" class="inp" type="date" value="${p.data}"></label>
    ${p.consumo != null ? `<label class="f">Consumo<input id="pm-cons" class="inp" inputmode="decimal" value="${n2(p.consumo)}"></label>` : ''}
    ${modulo('detrazioni') ? `<label class="check">Spesa detraibile<input id="pm-det" type="checkbox" ${p.detraibile ? 'checked' : ''}></label>
      <label class="f">Per chi (detrazioni)<select id="pm-per" class="inp">${S.per.filter((x) => !x.archiviata || x.id === p.persona_id).map((x) => `<option value="${x.id}" ${x.id === p.persona_id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>` : ''}
    <label class="btn dashed" style="cursor:pointer">${icon('clip', 18)}<span id="pm-fname">${p.allegato ? 'Sostituisci lo scontrino' : 'Allega scontrino (facoltativo)'}</span><input id="pm-file" type="file" accept="image/*,application/pdf" class="sr" onchange="$('#pm-fname').textContent=this.files[0]?.name||'Allega scontrino (facoltativo)'"></label>
    <div class="grid2"><button class="btn ghost" onclick="closeSheet()">Annulla</button><button class="btn fill" onclick="S.tmp.pagSave()">Salva</button></div>`);
  catHtml();
};
A.pmTipo = (t) => {
  S.tmp.pm.tipo = t; S.tmp.pm.cat = null;
  document.querySelectorAll('#pm-tipo button').forEach((b, i) => b.classList.toggle('on', (i === 0) === (t === 'uscita')));
  S.tmp.pmCatHtml();
};
A.pmCat = (id) => { S.tmp.pm.cat = id; S.tmp.pmCatHtml(); };
A.pmMet = (id) => { S.tmp.pm.met = id; document.querySelectorAll('#pm-met .chip').forEach((c) => c.classList.toggle('on', c.dataset.id === id)); };
A.pagAnnulla = async () => {
  if (guard()) return;
  if (!(await confirmSheet('Annullare il pagamento?', 'La scadenza tornerà tra quelle da pagare.', 'Annulla pagamento', true))) return;
  await q(sb.from('pagamenti').update({ annullato_il: new Date().toISOString() }).eq('id', S.tmp.pag.id));
  toast('Pagamento annullato'); go('mese');
};

/* ---------------- aggiungi / spesa veloce ---------------- */
V.aggiungi = async () => {
  S.tmp.sv = { tipo: 'uscita', cat: null, met: null, rip: '' };
  S.tmp.after = () => { A.svTipo('uscita'); svRipDisegna(); };
  return `${topbar('Aggiungi', 'mese')}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="card pad stack">
      <div class="seg" id="sv-tipo"><button class="on" onclick="A.svTipo('uscita')">Spesa veloce</button><button onclick="A.svTipo('entrata')">Entrata veloce</button></div>
      <div class="small muted" id="sv-hint">Scrivi importo e categoria. Se si ripete (bolletta, abbonamento, rata) scegli ogni quanto.</div>
      <label class="f">Importo<input id="sv-imp" class="inp money" inputmode="decimal" placeholder="0,00"></label>
      <div class="row" id="sv-rip" style="gap:.6rem"></div>
      <label class="f">Cosa<input id="sv-desc" class="inp" placeholder="Es. idraulico"></label>
      <div class="stack"><span class="small muted">Categoria</span><div id="sv-cat"></div></div>
      <div class="stack"><span class="small muted">Pagato con</span><div class="chips" id="sv-met">${S.met.filter((m) => !m.archiviato).map((m) => `<button class="chip" data-id="${m.id}" onclick="A.svPick('met','${m.id}')">${esc(m.nome)}</button>`).join('')}</div></div>
      <label class="f">Data<input id="sv-data" class="inp" type="date" value="${today()}" onchange="svRip()"></label>
      <div class="tiny muted" id="sv-rip-i"></div>
      <label class="btn dashed" style="cursor:pointer">${icon('clip', 18)}<span id="sv-fname">Allega scontrino (facoltativo)</span><input id="sv-file" type="file" accept="image/*,application/pdf" class="sr" onchange="$('#sv-fname').textContent=this.files[0]?.name||'Allega scontrino'"></label>
      <button class="btn primary" onclick="A.svSalva()">Salva</button>
    </div>
    <div class="stack"><h2 class="h2s">Oppure</h2>
      <a class="card item" href="#/voce/nuova"><span class="grow"><b>Voce ricorrente</b><br><span class="small muted">Bollette, mutuo, abbonamenti, rate</span></span>›</a>
      <a class="card item" href="#/voce/nuova/entrata"><span class="grow"><b>Entrata ricorrente</b><br><span class="small muted">Stipendio, affitti, altri incassi</span></span>›</a>
      ${modulo('detrazioni') ? '<a class="card item" href="#/detrazione"><span class="grow"><b>Spesa detraibile</b><br><span class="small muted">Farmacia, medico, veterinario</span></span>›</a>' : ''}
    </div></div>`;
};
A.svTipo = (t) => {
  S.tmp.sv.tipo = t; S.tmp.sv.cat = null;
  document.querySelectorAll('#sv-tipo button').forEach((b, i) => b.classList.toggle('on', (i === 0) === (t === 'uscita')));
  $('#sv-hint').textContent = t === 'uscita' ? 'Scrivi importo e categoria. Se si ripete (bolletta, abbonamento, rata) scegli ogni quanto.' : 'Scrivi importo e categoria. Se si ripete (stipendio, affitto) scegli ogni quanto.';
  svCategorie();
};
function svCategorie() { $('#sv-cat').innerHTML = chipCategorie(S.tmp.sv.tipo, S.tmp.sv.cat, 'A.svCat'); }
A.svCat = (id) => { S.tmp.sv.cat = id; svCategorie(); };
const RIP_OPZ = [['giornaliera', 'Ogni giorno'], ['settimanale', 'Ogni settimana'], ['mensile', 'Ogni mese'], ['bimestrale', 'Ogni bimestre'], ['trimestrale', 'Ogni trimestre'], ['quadrimestrale', 'Ogni quadrimestre'], ['semestrale', 'Ogni semestre'], ['annuale', 'Ogni anno']];
/* casella "Si ripete" con il menu a tendina accanto: on = funzione per il cambio della casella, sel = per il menu */
const ripBox = (rip, on, sel) => `<label class="row" style="gap:.45rem;white-space:nowrap"><input type="checkbox" ${rip ? 'checked' : ''} style="width:1.3rem;height:1.3rem;accent-color:var(--accent)" onchange="${on}(this.checked)"><span class="small bold">Si ripete</span></label>${rip ? `<select class="inp" style="flex:1;min-width:0" onchange="${sel}(this.value)" aria-label="Ogni quanto si ripete">${RIP_OPZ.map(([k, l]) => `<option value="${k}" ${k === rip ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}`;
const FREQ_MESI = { mensile: 1, bimestrale: 2, trimestrale: 3, quadrimestrale: 4, semestrale: 6, annuale: 12 };
function dopoPeriodo(d, f) { return f === 'giornaliera' ? addDays(d, 1) : f === 'settimanale' ? addDays(d, 7) : addMonths(d, FREQ_MESI[f] || 1); }
function svRip() {
  const f = S.tmp.sv.rip, d = val('sv-data') || today(), el = $('#sv-rip-i'); if (!el) return;
  el.textContent = !f ? '' : d > today() ? 'Prima scadenza il ' + fmtD(d) + ', poi si ripete da sola.' : 'Questa la segno subito. Prossima: ' + fmtD(dopoPeriodo(d, f)) + '.';
}
function svRipDisegna() { $('#sv-rip').innerHTML = ripBox(S.tmp.sv.rip, 'A.svRipOn', 'A.svRip'); svRip(); }
A.svRipOn = (on) => { S.tmp.sv.rip = on ? 'mensile' : ''; svRipDisegna(); };
A.svRip = (f) => { S.tmp.sv.rip = f; svRip(); };
A.svPick = (k, id) => { S.tmp.sv[k] = id; document.querySelectorAll(`#sv-${k} .chip`).forEach((c) => c.classList.toggle('on', c.dataset.id === id)); };
A.svSalva = async () => {
  if (guard()) return;
  const importo = num(val('sv-imp'));
  if (!importo) return toast('Inserisci l\'importo', true);
  const { tipo, cat, met, rip } = S.tmp.sv;
  const data = val('sv-data') || today(), desc = val('sv-desc');
  const nome = desc || catName(cat);
  if (rip && !desc && !cat) return toast('Scrivi cosa è o scegli la categoria', true);
  const allegato = await caricaAllegato(fileDi('sv-file'));
  let voceId = null;
  if (rip) {
    /* la spesa che si ripete diventa una voce: da lì nascono le scadenze */
    const pagata = data <= today();
    const v = await q(sb.from('voci').insert({ casa_id: S.casaId, tipo, nome, categoria_id: cat, importo_tipo: 'fisso', importo_stimato: importo, frequenza: rip, prima_scadenza: pagata ? dopoPeriodo(data, rip) : data, metodo_id: met }).select().single());
    voceId = v.id;
    if (!pagata) { toast('Spesa ricorrente creata'); return go('mese'); }
  }
  await q(sb.from('pagamenti').insert({ casa_id: S.casaId, tipo, categoria_id: cat, metodo_id: met, importo, descrizione: desc || null, data, allegato, voce_id: voceId }));
  toast(rip ? 'Salvata, e si ripeterà' : 'Salvato'); go('mese');
};

/* ---------------- elenco voci ---------------- */
V.voci = async (filtro = 'tutte') => {
  const voci = await q(sb.from('voci').select('*').eq('casa_id', S.casaId).order('nome'));
  const rate = voci.filter((v) => v.numero_rate);
  const scadR = rate.length ? await q(sb.from('scadenze').select('voce_id,stato').in('voce_id', rate.map((v) => v.id))) : [];
  const F = {
    tutte: (v) => v.stato !== 'archiviata', fisse: (v) => v.stato !== 'archiviata' && v.importo_tipo === 'fisso' && v.tipo === 'uscita',
    variabili: (v) => v.stato !== 'archiviata' && v.importo_tipo === 'variabile', rate: (v) => v.stato !== 'archiviata' && v.numero_rate,
    entrate: (v) => v.stato !== 'archiviata' && v.tipo === 'entrata', archiviate: (v) => v.stato === 'archiviata',
  };
  const lista = voci.filter(F[filtro] || F.tutte);
  const gruppi = {};
  lista.forEach((v) => { const k = v.stato === 'pausa' ? 'In pausa' : catName(v.categoria_id); (gruppi[k] ||= []).push(v); });
  const att = voci.filter((v) => v.stato === 'attiva').length, pau = voci.filter((v) => v.stato === 'pausa').length;
  const riga = (v) => {
    let extra = '';
    if (v.numero_rate) {
      const pag = scadR.filter((s) => s.voce_id === v.id && s.stato === 'pagata').length;
      const pct = Math.round((pag / v.numero_rate) * 100);
      extra = `<div class="stack" style="gap:.25rem"><div class="bar"><div style="width:${pct}%"></div></div><span class="small muted">Rata ${pag} di ${v.numero_rate} · restano ${eur((v.numero_rate - pag) * v.importo_stimato)}</span></div>`;
    }
    const sub = [FREQ[v.frequenza], v.prima_scadenza && v.frequenza !== 'una_tantum' ? 'dal ' + fmtD(v.prima_scadenza) : fmtD(v.prima_scadenza), metName(v.metodo_id)].filter(Boolean).join(' · ');
    return swipe(`<div class="pad stack" style="gap:.5rem">
      <a class="row" style="color:inherit;text-decoration:none" href="#/voce/${v.id}">${catIco(byId(S.cat, v.categoria_id), 2.3)}<div class="grow"><div class="bold">${esc(v.nome)}${v.tipo === 'entrata' ? ' <span class="tag g">entrata</span>' : ''}</div><div class="small muted">${esc(sub)}</div></div><b class="nowrap">${v.importo_tipo === 'variabile' ? '~' : ''}${eur(v.importo_stimato)}</b></a>${extra}</div>`,
      [v.stato === 'attiva' ? ['Pausa', 'grigio', `A.voceStato('${v.id}','pausa')`] : ['Riattiva', 'verde', `A.voceStato('${v.id}','attiva')`],
       ...(v.stato !== 'archiviata' ? [['Archivia', 'blu', `A.voceStato('${v.id}','archiviata')`]] : []),
       ['Elimina', 'rosso', `A.voceElimina('${v.id}')`]]);
  };
  return `${topbar('Le mie voci', 'mese', `${att} attive${pau ? ` · ${pau} in pausa` : ''}`)}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="chips">${[['tutte', 'Tutte'], ['fisse', 'Fisse'], ['variabili', 'Variabili'], ['rate', 'A rate'], ['entrate', 'Entrate'], ['archiviate', 'Archiviate']].map(([k, l]) => `<a class="chip ${k === filtro ? 'on' : ''}" style="display:inline-flex;align-items:center;text-decoration:none" href="#/voci/${k}">${l}</a>`).join('')}</div>
    ${Object.keys(gruppi).length ? Object.entries(gruppi).map(([k, vs]) => `<div class="stack"><h2 class="h2s">${esc(k)}</h2><div class="card list">${vs.map(riga).join('')}</div></div>`).join('') : '<div class="card empty">Nessuna voce qui</div>'}
    <div class="tiny muted" style="text-align:center">Tocca una voce per modificarla. Scorri a sinistra per metterla in pausa, archiviarla o eliminarla.</div>
    <a class="btn primary" href="#/voce/nuova">+ Nuova voce</a></div>`;
};
A.voceElimina = async (id, dalPagina) => {
  if (guard()) return;
  if (!(await confirmSheet('Eliminare la voce?', 'La voce e le sue scadenze spariscono del tutto. I pagamenti già fatti restano nello storico. Se vuoi solo fermarla, usa Archivia.', 'Elimina'))) return;
  await q(sb.from('pagamenti').update({ voce_id: null, scadenza_id: null }).eq('voce_id', id));
  await q(sb.from('promemoria').update({ voce_id: null }).eq('voce_id', id));
  await q(sb.from('voci').delete().eq('id', id));
  toast('Voce eliminata'); dalPagina ? go('voci') : render();
};
A.voceStato = async (id, stato) => {
  if (guard()) return;
  if (stato === 'archiviata' && !(await confirmSheet('Archiviare la voce?', 'Non genererà più scadenze. Lo storico dei pagamenti resta.', 'Archivia'))) return;
  await q(sb.from('voci').update({ stato }).eq('id', id));
  toast(stato === 'pausa' ? 'Voce in pausa' : stato === 'attiva' ? 'Voce riattivata' : 'Voce archiviata'); render();
};

/* ---------------- nuova voce / modifica ---------------- */
V.voce = async (id, tipoNuova) => {
  const nuova = id === 'nuova';
  const v = nuova ? { tipo: tipoNuova === 'entrata' ? 'entrata' : 'uscita', importo_tipo: 'fisso', frequenza: 'mensile', avviso_contratto: true, giorni_avviso_contratto: 30, importo_stimato: '' } : await q(sb.from('voci').select('*').eq('id', id).single());
  S.tmp.voce = { id: nuova ? null : id, tipo: v.tipo, importo_tipo: v.importo_tipo, cat: v.categoria_id || null };
  const piano = nuova ? '' : await riepilogoPiano(v);
  S.tmp.after = vfCategorie;
  const opt = (o, sel) => o.map(([k, l]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(l)}</option>`).join('');
  return `${topbar(nuova ? (v.tipo === 'entrata' ? 'Nuova entrata' : 'Nuova voce') : 'Modifica voce', nuova ? 'aggiungi' : 'voci')}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="seg" id="vf-tipo"><button class="${v.tipo === 'uscita' ? 'on' : ''}" onclick="A.vfTipo('uscita')">Uscita</button><button class="${v.tipo === 'entrata' ? 'on' : ''}" onclick="A.vfTipo('entrata')">Entrata</button></div>
    <label class="f">Nome<input id="vf-nome" class="inp" value="${esc(v.nome || '')}" placeholder="Es. Luce"></label>
    <div class="stack"><span class="small muted">Categoria</span><div id="vf-cat"></div></div>
    <div class="stack"><span class="small muted">Tipo di importo</span><div class="seg" id="vf-it"><button class="${v.importo_tipo === 'fisso' ? 'on' : ''}" onclick="A.vfIt('fisso')">Fisso</button><button class="${v.importo_tipo === 'variabile' ? 'on' : ''}" onclick="A.vfIt('variabile')">Variabile</button></div></div>
    <label class="f"><span id="vf-imp-l">${v.importo_tipo === 'variabile' ? 'Importo stimato' : 'Importo'}${v.numero_rate ? ' di ogni rata' : ''}</span><input id="vf-imp" class="inp money" inputmode="decimal" value="${moneyStr(v.importo_stimato)}" placeholder="0,00"></label>
    <div class="grid2">
      <label class="f">Ogni quanto<select id="vf-freq" class="inp">${opt(Object.entries(FREQ), v.frequenza)}</select></label>
      <label class="f">Prima scadenza<input id="vf-data" class="inp" type="date" value="${v.prima_scadenza || ''}"></label></div>
    <div class="grid2">
      <label class="f">Metodo<select id="vf-met" class="inp"><option value="">—</option>${opt(S.met.filter((m) => !m.archiviato).map((m) => [m.id, m.nome]), v.metodo_id)}</select></label>
      <label class="f">Fornitore<input id="vf-forn" class="inp" value="${esc(v.fornitore || '')}"></label></div>
    <div class="card list">
      <label class="check">Pagamento a rate<input id="vf-rate" type="checkbox" ${v.numero_rate ? 'checked' : ''} onchange="$('#vf-rate-box').style.display=this.checked?'':'none'"></label>
      <div id="vf-rate-box" class="pad" style="${v.numero_rate ? '' : 'display:none'}"><label class="f">Numero di rate<input id="vf-nrate" class="inp" inputmode="numeric" value="${v.numero_rate || ''}"></label></div>
      <div class="pad grid2"><label class="f">Fine contratto<input id="vf-fine" class="inp" type="date" value="${v.fine_contratto || ''}"></label>
        <label class="f">Avvisami giorni prima<input id="vf-gav" class="inp" inputmode="numeric" value="${v.giorni_avviso_contratto ?? 30}"></label></div>
      <label class="check">Avviso fine contratto<input id="vf-av" type="checkbox" ${v.avviso_contratto !== false ? 'checked' : ''}></label>
      <label class="check">Registra i consumi<input id="vf-cons" type="checkbox" ${v.registra_consumi ? 'checked' : ''} onchange="$('#vf-un-box').style.display=this.checked?'':'none'"></label>
      <div id="vf-un-box" class="pad" style="${v.registra_consumi ? '' : 'display:none'}"><label class="f">Unità<select id="vf-un" class="inp">${opt([['kWh', 'kWh (luce)'], ['Smc', 'Smc (gas)'], ['m³', 'm³ (acqua)'], ['litri', 'litri']], v.unita_consumo || 'kWh')}</select></label></div>
      <label class="check">Spesa detraibile<input id="vf-det" type="checkbox" ${v.detraibile ? 'checked' : ''}></label>
      <label class="check"><span>Interessi detraibili<br><span class="tiny muted">mutuo per la prima casa</span></span><input id="vf-intdet" type="checkbox" ${v.interessi_detraibili ? 'checked' : ''}></label>
    </div>
    ${nuova ? '<div class="tiny muted">Dopo aver salvato potrai caricare il piano delle rate da PDF o foto (mutuo, finanziamenti, TARI a rate).</div>'
      : piano || `<a class="btn" href="#/importa/${v.id}">${icon('clip', 18)}Carica il piano delle rate (PDF o foto)</a><div class="tiny muted" style="margin-top:-.6rem">Per mutuo, finanziamenti e rate fisse. Non serve per le bollette che cambiano ogni volta.</div>`}
    <label class="f">Note<textarea id="vf-note" class="inp">${esc(v.note || '')}</textarea></label>
    <button class="btn primary" onclick="A.vfSalva()">Salva</button>
    ${nuova ? '' : `<button class="btn ghost" style="color:var(--neg,#c0392b)" onclick="A.voceElimina('${v.id}', true)">Elimina questa voce</button>`}</div>`;
};
function vfCategorie() {
  const { tipo, cat } = S.tmp.voce;
  $('#vf-cat').innerHTML = chipCategorie(tipo, cat, 'A.vfCat', '<button class="chip" onclick="A.vfNuovaCat()">+ Nuova</button>');
}
A.vfTipo = (t) => { S.tmp.voce.tipo = t; S.tmp.voce.cat = null; document.querySelectorAll('#vf-tipo button').forEach((b, i) => b.classList.toggle('on', (i === 0) === (t === 'uscita'))); vfCategorie(); };
A.vfIt = (t) => { S.tmp.voce.importo_tipo = t; document.querySelectorAll('#vf-it button').forEach((b, i) => b.classList.toggle('on', (i === 0) === (t === 'fisso'))); $('#vf-imp-l').textContent = t === 'variabile' ? 'Importo stimato' : 'Importo'; };
A.vfCat = (id) => { S.tmp.voce.cat = id; vfCategorie(); };
A.vfNuovaCat = async () => {
  if (guard()) return;
  const nome = await askSheet('Nuova categoria', { label: 'Nome' });
  if (!nome) return;
  const c = await q(sb.from('categorie').insert({ casa_id: S.casaId, nome, tipo: S.tmp.voce.tipo, ordine: 50 }).select().single());
  S.cat.push(c); S.tmp.voce.cat = c.id; vfCategorie();
};
A.vfSalva = async () => {
  if (guard()) return;
  const t = S.tmp.voce;
  const nome = val('vf-nome'); if (!nome) return toast('Dai un nome alla voce', true);
  const importo = num(val('vf-imp')) ?? 0;
  const freq = val('vf-freq'); const data = val('vf-data');
  if (!data) return toast('Inserisci la data della prima scadenza', true);
  const nrate = checked('vf-rate') ? parseInt(val('vf-nrate'), 10) || null : null;
  const row = {
    casa_id: S.casaId, tipo: t.tipo, nome, categoria_id: t.cat, importo_tipo: t.importo_tipo, importo_stimato: importo, frequenza: freq,
    prima_scadenza: data, metodo_id: val('vf-met') || null, fornitore: val('vf-forn') || null, fine_contratto: val('vf-fine') || null,
    avviso_contratto: checked('vf-av'), giorni_avviso_contratto: parseInt(val('vf-gav'), 10) || 30, registra_consumi: checked('vf-cons'),
    unita_consumo: checked('vf-cons') ? val('vf-un') : null, detraibile: checked('vf-det'), interessi_detraibili: checked('vf-intdet'), numero_rate: nrate, totale_rate: nrate ? nrate * importo : null, note: val('vf-note') || null,
  };
  if (t.id) await q(sb.from('voci').update(row).eq('id', t.id));
  else await q(sb.from('voci').insert(row));
  toast('Voce salvata'); go('voci');
};

/* ---------------- prima configurazione ---------------- */
const VOCI_BASE = [
  ['Mutuo o affitto', 'Casa', 'mensile', 'fisso'], ['Luce', 'Utenze', 'bimestrale', 'variabile'], ['Gas', 'Utenze', 'bimestrale', 'variabile'],
  ['Acqua', 'Utenze', 'trimestrale', 'variabile'], ['TARI', 'Tasse e assicurazioni', 'annuale', 'fisso'], ['Internet e telefono', 'Utenze', 'mensile', 'fisso'],
  ['Spese condominiali', 'Casa', 'trimestrale', 'fisso'], ['Assicurazione casa', 'Tasse e assicurazioni', 'annuale', 'fisso'],
  ['Assicurazione auto', 'Auto', 'annuale', 'fisso'], ['Bollo auto', 'Auto', 'annuale', 'fisso'], ['Abbonamenti TV e streaming', 'Abbonamenti', 'mensile', 'fisso'],
  ['Stipendio', 'Stipendio', 'mensile', 'fisso', 'entrata'],
];
V.benvenuto = async () => `
  <div class="stack-l">
    <div class="row" style="gap:6px"><div class="grow bar" style="height:6px"><div style="width:100%"></div></div><div class="grow bar" style="height:6px"><div style="width:0"></div></div></div>
    <div class="stack" style="gap:.3rem"><span class="small muted">Prima configurazione</span><h1>Quali spese hai?</h1>
      <span class="muted small">Spunta quelle che hai, metti un importo indicativo e la prossima data. I dettagli li sistemi dopo con calma.</span></div>
    <div class="card list">${VOCI_BASE.map((b, i) => `<div class="pad stack" style="gap:.5rem">
      <label class="row"><input type="checkbox" id="bv-c${i}" style="width:1.35rem;height:1.35rem;accent-color:var(--accent)" onchange="$('#bv-x${i}').style.display=this.checked?'':'none'"><span class="grow">${esc(b[0])}</span><span class="tiny muted">${FREQ[b[2]]}</span></label>
      <div id="bv-x${i}" class="grid2" style="display:none"><input id="bv-i${i}" class="inp" inputmode="decimal" placeholder="Importo €" aria-label="Importo ${esc(b[0])}"><input id="bv-d${i}" class="inp" type="date" value="${addDays(today(), 7)}" aria-label="Prossima scadenza ${esc(b[0])}"></div></div>`).join('')}</div>
    <a class="btn dashed" href="#/voce/nuova">+ Aggiungi un'altra voce</a>
    <div class="grid2"><a class="btn dark" href="#/mese">Più tardi</a><button class="btn primary" onclick="A.bvSalva()">Crea le voci</button></div></div>`;
A.bvSalva = async () => {
  if (guard()) return;
  const rows = [];
  VOCI_BASE.forEach((b, i) => {
    if (!checked('bv-c' + i)) return;
    const cat = S.cat.find((c) => c.nome === b[1]);
    rows.push({ casa_id: S.casaId, nome: b[0], categoria_id: cat?.id || null, frequenza: b[2], importo_tipo: b[3], tipo: b[4] || 'uscita', importo_stimato: num(val('bv-i' + i)) ?? 0, prima_scadenza: val('bv-d' + i) || addDays(today(), 7), registra_consumi: ['Luce', 'Gas', 'Acqua'].includes(b[0]), unita_consumo: { Luce: 'kWh', Gas: 'Smc', Acqua: 'm³' }[b[0]] || null });
  });
  if (!rows.length) return toast('Spunta almeno una voce', true);
  await q(sb.from('voci').insert(rows));
  toast(`${rows.length} voci create`); go('mese');
};

