/* =====================================================================
   CAMBUSA, PRODOTTI, LOTTI, COSA CUCINO
   ===================================================================== */
const unitaBreve = (u) => ({ pezzi: 'pz', pacchi: 'pacchi', confezioni: 'conf.', bottiglie: 'bott.', lattine: 'latt.', grammi: 'g', kg: 'kg', litri: 'l', ml: 'ml' }[u] || u || '');
const passo = (u) => (DISCRETE.includes(u) ? 1 : null);
function quando(d) {
  if (!d) return 'senza scadenza';
  const n = daysBetween(today(), d);
  if (n < 0) return `scaduto da ${-n} ${-n === 1 ? 'giorno' : 'giorni'}`;
  if (n === 0) return 'scade oggi';
  if (n === 1) return 'scade domani';
  if (n <= 14) return `scade tra ${n} giorni`;
  return 'scade ' + fmtD(d);
}

V.cambusa = async (posto = 'tutti') => {
  const [prod, lotti] = await Promise.all([
    q(sb.from('v_scorte').select('*').eq('casa_id', S.casaId).eq('archiviato', false).order('nome')),
    q(sb.from('lotti').select('*').eq('casa_id', S.casaId).eq('stato', 'in_casa').order('scadenza', { ascending: true, nullsFirst: false })),
  ]);
  const t = today(), lim = addDays(t, S.imp.giorni_avviso_cibo ?? 2);
  const presto = lotti.filter((l) => l.scadenza && l.scadenza <= lim && !l.avviso_nascosto);
  const pmap = Object.fromEntries(prod.map((p) => [p.id, p]));
  const filtro = S.tmp.cercaCambusa || '';
  const lista = prod.filter((p) => (posto === 'tutti' || p.posto_id === posto) && (!filtro || p.nome.toLowerCase().includes(filtro.toLowerCase())));
  S.tmp.camb = { prod: pmap, lotti };
  const riga = (p) => {
    const ls = lotti.filter((l) => l.prodotto_id === p.id);
    const sotto = p.scorta_minima > 0 && p.in_casa < p.scorta_minima;
    const sub = [p.posto, `${n2(p.in_casa)} ${esc(unitaBreve(p.unita))}`, sotto ? `<span class="warn bold">sotto scorta (min ${n2(p.scorta_minima)})</span>` : p.prossima_scadenza ? quando(p.prossima_scadenza) : ''].filter(Boolean).join(' · ');
    const chips = ls.length > 1 ? `<div class="row wrap" style="gap:.35rem">${ls.slice(0, 4).map((l, i) => `<span class="tag ${i === 0 ? 'g' : ''}">${n2(l.quantita)} × ${l.scadenza ? fmtD(l.scadenza).slice(3) : 'n.d.'}${i === 0 ? ' · per primo' : ''}</span>`).join('')}</div>` : '';
    return swipe(`<div class="pad stack" style="gap:.45rem"><div class="row">
      <a class="grow" style="color:inherit;text-decoration:none" href="#/prodotto/${p.id}"><div class="bold">${esc(p.nome)}</div><div class="small muted">${sub}</div></a>
      <button class="sq" aria-label="Togli uno" onclick="A.meno('${p.id}')">−</button>
      <button class="sq" aria-label="Aggiungi uno" onclick="A.piu('${p.id}')">+</button></div>${chips}</div>`,
      p.in_casa > 0 ? [['Usato', 'verde', `A.meno('${p.id}','usato')`], ['Buttato', 'rosso', `A.meno('${p.id}','buttato')`]] : []);
  };
  return `${casaHeader()}
  <div class="between" style="margin-bottom:.75rem"><h1>Cambusa</h1>
    <button class="btn primary" style="min-height:2.75rem" onclick="A.scansiona()">${icon('barcode', 18)}Scansiona</button></div>
  <div class="stack-l">
    <label class="row card" style="padding:0 .75rem;min-height:2.75rem">${icon('search', 18)}<span class="sr">Cerca</span><input class="grow" style="border:0;outline:0;background:transparent;font-size:1rem;min-height:2.6rem" placeholder="Cerca un prodotto" value="${esc(filtro)}" oninput="S.tmp.cercaCambusa=this.value;clearTimeout(S.tmp.ct);S.tmp.ct=setTimeout(render,400)"></label>
    <div class="chips"><a class="chip ${posto === 'tutti' ? 'on' : ''}" style="display:inline-flex;align-items:center;text-decoration:none" href="#/cambusa">Tutto</a>${S.posti.filter((x) => !x.archiviato).map((x) => `<a class="chip ${posto === x.id ? 'on' : ''}" style="display:inline-flex;align-items:center;text-decoration:none" href="#/cambusa/${x.id}">${esc(x.nome)}</a>`).join('')}</div>
    ${presto.length ? `<div class="note w"><div class="bold warn">Da usare presto</div>
      ${presto.map((l) => { const p = pmap[l.prodotto_id]; if (!p) return ''; const q1 = passo(p.unita); return `<div class="row card" style="padding:.35rem .35rem .35rem .7rem;gap:.35rem">
        <div class="grow small"><b>${esc(p.nome)}</b>${q1 && l.quantita > 1 ? ` 1 di ${n2(l.quantita)}` : ''} · ${quando(l.scadenza)}${l.aperto_il ? ' · aperto' : ''}</div>
        <button class="btn sm" onclick="A.lotto('${l.id}','usato')">Usato</button><button class="btn sm red" onclick="A.lotto('${l.id}','buttato')">Buttato</button>
        <button class="sq" aria-label="Togli solo l'avviso" onclick="A.nascondi('${l.id}')">${icon('x', 16)}</button></div>`; }).join('')}
      <a class="btn sm" style="align-self:flex-start;border-color:var(--warn);color:var(--warn)" href="#/cucina">Cosa cucino con questi?</a></div>` : ''}
    <div class="between"><h2>In casa</h2><a class="small bold" style="text-decoration:none" href="#/prodotto/nuovo">+ Nuovo prodotto</a></div>
    ${lista.length ? `<div class="card list">${lista.map(riga).join('')}</div>` : `<div class="card empty">${prod.length ? 'Nessun prodotto qui' : 'La cambusa è vuota.<br>Scansiona un prodotto o aggiungilo a mano.'}</div>`}
  </div>`;
};
A.meno = async (id, esito = 'usato') => {
  if (guard()) return;
  const p = S.tmp.camb.prod[id]; if (!p || p.in_casa <= 0) return toast('Non ce n\'è in casa', true);
  let qta = passo(p.unita);
  if (!qta) { const v = await askSheet(`Quanto hai ${esito === 'buttato' ? 'buttato' : 'usato'}? (${p.unita})`, { label: `In casa: ${n2(p.in_casa)}`, value: n2(p.in_casa) }); if (v === null) return; qta = num(v); if (!qta) return; }
  await q(sb.rpc('consuma', { p_prodotto: id, p_quantita: qta, p_esito: esito }));
  if (p.in_casa - qta <= 0 && p.lista_se_finito !== false && S.imp.lista_auto !== false && modulo('spesa')) toast(`${p.nome} è finito: è nella lista della spesa`, false, ['Vedi', () => go('spesa')]);
  else if (esito === 'buttato') toast('Segnato come buttato');
  render();
};
A.piu = async (id) => {
  if (guard()) return;
  const p = S.tmp.camb.prod[id];
  if (!passo(p.unita)) { go('prodotto/' + id); return; }
  await q(sb.from('lotti').insert({ casa_id: S.casaId, prodotto_id: id, quantita: 1, scadenza: p.durata_tipica_giorni ? addDays(today(), p.durata_tipica_giorni) : null }));
  toast(p.durata_tipica_giorni ? 'Aggiunto con la scadenza solita' : 'Aggiunto: apri il prodotto per mettere la scadenza'); render();
};
A.lotto = async (id, esito) => {
  if (guard()) return;
  const l = (S.tmp.camb?.lotti || S.tmp.prodLotti || []).find((x) => x.id === id);
  const p = l && (S.tmp.camb?.prod?.[l.prodotto_id] || S.tmp.prodotto);
  const qta = p && passo(p.unita) ? 1 : null;
  await q(sb.rpc('scarica_lotto', { p_lotto: id, p_quantita: qta, p_esito: esito }));
  toast(esito === 'usato' ? 'Segnato come usato' : 'Segnato come buttato'); render();
};
A.nascondi = async (id) => { if (guard()) return; await q(sb.from('lotti').update({ avviso_nascosto: true }).eq('id', id)); render(); };
A.scansiona = async () => {
  const code = await scansiona(); if (!code) return;
  const ex = await q(sb.from('prodotti').select('id').eq('casa_id', S.casaId).eq('codice_barre', code).limit(1));
  if (ex[0]) { S.tmp.apriLotto = true; go('prodotto/' + ex[0].id); return; }
  toast('Cerco il prodotto…');
  const nome = await cercaProdottoOnline(code);
  S.tmp.nuovoProd = { codice: code, nome: nome || '' };
  go('prodotto/nuovo');
};

/* ---------------- prodotto ---------------- */
V.prodotto = async (id) => {
  if (id === 'nuovo') return formProdotto({ nome: S.tmp.nuovoProd?.nome || '', codice_barre: S.tmp.nuovoProd?.codice || '', unita: 'pezzi', scorta_minima: 0 }, true);
  const [p, lotti, prezzi] = await Promise.all([
    q(sb.from('v_scorte').select('*').eq('id', id).single()),
    q(sb.from('lotti').select('*').eq('prodotto_id', id).eq('stato', 'in_casa').order('scadenza', { ascending: true, nullsFirst: false })),
    q(sb.from('v_prezzi').select('*').eq('prodotto_id', id).order('data', { ascending: false }).limit(12)),
  ]);
  S.tmp.prodotto = p; S.tmp.prodLotti = lotti; S.tmp.nl = { q: passo(p.unita) || 1 };
  const minP = prezzi.length ? Math.min(...prezzi.map((x) => Number(x.prezzo_unitario))) : null;
  const negozi = [...new Set(prezzi.map((x) => x.negozio).filter(Boolean))];
  const rigaLotto = (l, i) => `<div class="pad stack" style="gap:.5rem">
    <div class="between"><span><b>${n2(l.quantita)} ${esc(unitaBreve(p.unita))}</b> · ${l.scadenza ? 'scade ' + fmtD(l.scadenza) : 'senza scadenza'}${l.aperto_il ? ` · aperto il ${fmtDs(l.aperto_il)}` : ''}</span>${i === 0 && lotti.length > 1 ? '<span class="tiny ok bold">si usa per primo</span>' : ''}</div>
    <div class="row wrap" style="gap:.35rem">
      <button class="btn sm" onclick="A.lotto('${l.id}','usato')">Usato</button><button class="btn sm red" onclick="A.lotto('${l.id}','buttato')">Buttato</button>
      ${l.aperto_il ? '' : `<button class="btn sm" style="border-color:var(--warn-line);color:var(--warn)" onclick="A.apri('${l.id}')">Aperto</button>`}
      <button class="btn sm ghost" onclick="A.lottoData('${l.id}','${l.scadenza || ''}')">Data</button><button class="btn sm ghost" onclick="A.lottoElimina('${l.id}')">Elimina</button></div></div>`;
  return `${topbar(p.nome, 'cambusa', `${esc(p.posto || 'Senza posto')} · unità: ${esc(p.unita)}${p.scorta_minima > 0 ? ` · minimo ${n2(p.scorta_minima)}` : ''}`)}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="stack"><h2>Lotti in casa</h2>
      ${lotti.length ? `<div class="card list">${lotti.map(rigaLotto).join('')}</div>` : '<div class="card empty">Finito: non ce n\'è in casa</div>'}
      <div class="tiny muted">«−» toglie dal lotto che scade prima. «Buttato» lo conta come spreco. «Aperto» accorcia la scadenza${p.durata_aperto_giorni ? ` a ${p.durata_aperto_giorni} giorni` : ''}.</div></div>
    <details id="nl-box" class="card pad" ${S.tmp.apriLotto || !lotti.length ? 'open' : ''}><summary class="between"><h2>Aggiungi un lotto</h2><span class="small bold ok">${icon('plus', 16)}</span></summary>
      <div class="stack" style="margin-top:.75rem">
        <div class="between"><span class="small">Quantità (${esc(p.unita)})</span><div class="row"><button class="sq" onclick="A.nlQ(-1)" aria-label="Meno">−</button><input id="nl-q" class="inp" style="width:5rem;text-align:center" inputmode="decimal" value="${S.tmp.nl.q}"><button class="sq" onclick="A.nlQ(1)" aria-label="Più">+</button></div></div>
        <span class="small muted">Scadenza</span>
        <div class="grid2"><label class="btn fill" style="cursor:pointer">${icon('cam', 18)}Leggi dalla confezione<input id="nl-foto" type="file" accept="image/*" capture="environment" class="sr" onchange="A.nlFoto()"></label>
          ${microfonoAttivo() ? `<button class="btn" onclick="A.nlVoce()">${icon('mic', 18)}Dilla a voce</button>` : '<span></span>'}</div>
        <div class="chips">${[['+1 settimana', 7], ['+1 mese', 'm1'], ['+6 mesi', 'm6'], ['+1 anno', 'm12']].map(([l, k]) => `<button class="chip" onclick="A.nlRapida('${k}')">${l}</button>`).join('')}
          ${p.durata_tipica_giorni ? `<button class="chip" style="background:var(--accent-soft);border-color:transparent;color:var(--accent-ink);font-weight:600" onclick="A.nlRapida(${p.durata_tipica_giorni})">Come l'ultima volta · ${p.durata_tipica_giorni >= 60 ? Math.round(p.durata_tipica_giorni / 30) + ' mesi' : p.durata_tipica_giorni + ' giorni'}</button>` : ''}</div>
        <label class="f">A mano<input id="nl-data" class="inp" type="date"></label>
        <div id="nl-msg" class="small muted"></div>
        <div class="grid2"><label class="f">Prezzo (per ${esc(unitaBreve(p.unita) || 'unità')})<input id="nl-prezzo" class="inp" inputmode="decimal" placeholder="0,00"></label>
          <label class="f">Negozio<input id="nl-neg" class="inp" list="negozi" value="${esc(negozi[0] || '')}"><datalist id="negozi">${negozi.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></label></div>
        <button class="btn primary" onclick="A.nlSalva()">Salva lotto</button></div></details>
    ${prezzi.length ? `<div class="stack"><h2>Storico prezzi</h2><div class="card list">${prezzi.map((x) => `<div class="item"><span class="grow">${esc(x.negozio || '—')} · ${fmtDs(x.data)}</span><b class="${Number(x.prezzo_unitario) === minP ? 'ok' : ''}">${eur(x.prezzo_unitario)}${Number(x.prezzo_unitario) === minP && prezzi.length > 1 ? ' · il più basso' : ''}</b></div>`).join('')}</div></div>` : ''}
    <details class="card pad"><summary><h2>Impostazioni del prodotto</h2></summary><div style="margin-top:.75rem">${campiProdotto(p)}<div class="grid2" style="margin-top:.75rem"><button class="btn ghost" onclick="A.prodArchivia('${p.id}')">Archivia</button><button class="btn fill" onclick="A.prodSalva('${p.id}')">Salva</button></div></div></details>
  </div>`;
};
function campiProdotto(p) {
  return `<div class="stack">
    <label class="f">Nome<input id="pr-nome" class="inp" value="${esc(p.nome || '')}"></label>
    <div class="grid2"><label class="f">Posto<select id="pr-posto" class="inp"><option value="">—</option>${S.posti.filter((x) => !x.archiviato).map((x) => `<option value="${x.id}" ${x.id === p.posto_id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>
      <label class="f">Unità<select id="pr-unita" class="inp">${UNITA.map((u) => `<option ${u === p.unita ? 'selected' : ''}>${u}</option>`).join('')}</select></label></div>
    <div class="grid2"><label class="f">Scorta minima<input id="pr-min" class="inp" inputmode="decimal" value="${n2(p.scorta_minima || 0)}"></label>
      <label class="f">Dura dopo l'apertura (giorni)<input id="pr-aperto" class="inp" inputmode="numeric" value="${p.durata_aperto_giorni ?? ''}"></label></div>
    <label class="f">Codice a barre<input id="pr-code" class="inp" inputmode="numeric" value="${esc(p.codice_barre || '')}"></label>
    <label class="row" style="gap:.6rem;cursor:pointer"><input id="pr-fin" type="checkbox" ${p.lista_se_finito !== false ? 'checked' : ''} style="width:1.3rem;height:1.3rem;accent-color:var(--accent)"><span class="small">Quando finisce, mettilo nella lista della spesa</span></label></div>`;
}
function formProdotto(p) {
  return `${topbar('Nuovo prodotto', 'cambusa')}<div class="stack-l" style="margin-top:.75rem">${campiProdotto(p)}
    <div class="tiny muted">Con la scorta minima, quando scendi sotto il prodotto finisce da solo nella lista della spesa.</div>
    <button class="btn primary" onclick="A.prodSalva()">Crea e aggiungi il primo lotto</button></div>`;
}
const leggiProdotto = () => ({ nome: val('pr-nome'), posto_id: val('pr-posto') || null, unita: val('pr-unita'), scorta_minima: num(val('pr-min')) || 0, durata_aperto_giorni: parseInt(val('pr-aperto'), 10) || null, codice_barre: val('pr-code') || null, lista_se_finito: $('#pr-fin') ? $('#pr-fin').checked : true });
A.prodSalva = async (id) => {
  if (guard()) return;
  const row = leggiProdotto(); if (!row.nome) return toast('Dai un nome al prodotto', true);
  if (id) { await q(sb.from('prodotti').update(row).eq('id', id)); toast('Prodotto aggiornato'); render(); return; }
  const p = await q(sb.from('prodotti').insert({ ...row, casa_id: S.casaId }).select().single());
  S.tmp.nuovoProd = null; S.tmp.apriLotto = true; go('prodotto/' + p.id);
};
A.prodArchivia = async (id) => {
  if (guard()) return;
  if (!(await confirmSheet('Archiviare il prodotto?', 'Sparisce dalla cambusa e dalla lista automatica. Lo storico resta.', 'Archivia'))) return;
  await q(sb.from('prodotti').update({ archiviato: true }).eq('id', id)); go('cambusa');
};
A.apri = async (id) => { if (guard()) return; await q(sb.rpc('apri_lotto', { p_lotto: id })); toast('Segnato come aperto'); render(); };
A.lottoData = async (id, cur) => {
  if (guard()) return;
  const d = await askSheet('Data di scadenza', { type: 'date', value: cur });
  if (d === null) return;
  await q(sb.from('lotti').update({ scadenza: d || null, avviso_nascosto: false }).eq('id', id)); render();
};
A.lottoElimina = async (id) => {
  if (guard()) return;
  if (!(await confirmSheet('Eliminare il lotto?', 'Usalo se l\'hai inserito per errore. Non conta né come usato né come buttato.', 'Elimina', true))) return;
  await q(sb.from('lotti').update({ stato: 'eliminato', chiuso_il: new Date().toISOString() }).eq('id', id)); render();
};
A.nlQ = (d) => { const e = $('#nl-q'); e.value = Math.max(0, (num(e.value) || 0) + d); };
A.nlRapida = (k) => {
  const t = today(); const d = String(k).startsWith('m') ? addMonths(t, +String(k).slice(1)) : addDays(t, +k);
  $('#nl-data').value = d; $('#nl-msg').innerHTML = `Scadenza: <b>${fmtD(d)}</b>`;
};
A.nlFoto = async () => {
  const f = fileDi('nl-foto'); if (!f) return;
  $('#nl-msg').textContent = 'Leggo la data…';
  try {
    const d = scadenzaDaTesto(await leggiTesto(f));
    if (d) { $('#nl-data').value = d; $('#nl-msg').innerHTML = `<span class="ok bold">Letta: ${fmtD(d)}</span> · controlla che sia giusta`; }
    else $('#nl-msg').textContent = 'Non ho trovato una data: riprova più vicino o inseriscila a mano';
  } catch (e) { $('#nl-msg').textContent = traduciErrore(e); }
};
A.nlVoce = async () => {
  try {
    const t = await ascolta();
    const d = scadenzaDaTesto(t);
    if (d) { $('#nl-data').value = d; $('#nl-msg').innerHTML = `Ho capito «${esc(t)}»: <b>${fmtD(d)}</b>`; }
    else $('#nl-msg').textContent = `Ho capito «${t}» ma non è una data. Prova con «30 aprile 2027» o «tra 2 settimane»`;
  } catch (e) { toast(e.message, true); }
};
A.nlSalva = async () => {
  if (guard()) return;
  const p = S.tmp.prodotto; const qta = num(val('nl-q'));
  if (!qta || qta <= 0) return toast('Quantità non valida', true);
  const sc = val('nl-data') || null;
  await q(sb.from('lotti').insert({ casa_id: S.casaId, prodotto_id: p.id, quantita: qta, scadenza: sc, prezzo_unitario: num(val('nl-prezzo')), negozio: val('nl-neg') || null }));
  if (sc) { const g = daysBetween(today(), sc); if (g > 0) await q(sb.from('prodotti').update({ durata_tipica_giorni: g }).eq('id', p.id)); }
  S.tmp.apriLotto = false; toast('Lotto aggiunto'); render();
};

/* ---------------- cosa cucino ---------------- */
V.cucina = async () => {
  const lim = addDays(today(), Math.max(5, S.imp.giorni_avviso_cibo ?? 2));
  const [lotti, ricette] = await Promise.all([
    q(sb.from('lotti').select('prodotto_id,scadenza').eq('casa_id', S.casaId).eq('stato', 'in_casa').not('scadenza', 'is', null).lte('scadenza', lim)),
    q(sb.from('ricette').select('*').order('nome')),
  ]);
  const ids = [...new Set(lotti.map((l) => l.prodotto_id))];
  const prod = ids.length ? await q(sb.from('prodotti').select('id,nome').in('id', ids)) : [];
  const parole = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z]+/).filter((w) => w.length > 2);
  const scad = prod.map((p) => ({ nome: p.nome, w: parole(p.nome) }));
  const match = (ing) => scad.filter((s) => ing.some((i) => { const iw = parole(i); return s.w.some((w) => iw.some((x) => x.startsWith(w.slice(0, 5)) || w.startsWith(x.slice(0, 5)))); }));
  const scored = ricette.map((r) => ({ r, m: match(r.ingredienti) })).filter((x) => x.m.length).sort((a, b) => b.m.length - a.m.length).slice(0, 10);
  return `${topbar('Cosa cucino?', 'cambusa', 'Con quello che sta per scadere')}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="note n small">${scad.length ? 'Da usare: ' + scad.map((s) => esc(s.nome)).join(', ') : 'Niente in scadenza nei prossimi giorni.'}</div>
    ${scored.length ? scored.map(({ r, m }) => `<details class="card pad"><summary><div class="bold">${esc(r.nome)}</div><div class="small ok">Usa: ${m.map((x) => esc(x.nome)).join(', ')}${r.minuti ? ` · ${r.minuti} min` : ''}</div></summary>
      <div class="stack small" style="margin-top:.6rem"><div><b>Ingredienti:</b> ${r.ingredienti.map(esc).join(', ')}</div>${r.procedimento ? `<div>${esc(r.procedimento)}</div>` : ''}</div></details>`).join('')
      : `<div class="card empty">${ricette.length ? 'Nessuna ricetta trovata con questi prodotti.' : 'Il ricettario è vuoto: l\'amministratore deve caricare le ricette di base.'}</div>`}
  </div>`;
};

