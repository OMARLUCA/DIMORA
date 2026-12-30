/* =====================================================================
   ANNO, BUDGET, CONSUMI, DETRAZIONI
   ===================================================================== */

A.anno = (d) => { S.anno += d; render(); };

/* ---------------- budget ---------------- */
V.budget = async () => {
  const da = S.mese, a = monthEnd(S.mese);
  const [bud, mov] = await Promise.all([q(sb.from('budget').select('*').eq('casa_id', S.casaId)), movimentiPeriodo(da, a)]);
  const speso = {};
  mov.filter((p) => p.tipo === 'uscita').forEach((p) => { const c = catMadre(p.categoria_id)?.nome || 'Senza categoria'; speso[c] = (speso[c] || 0) + Number(p.importo); });
  const soglia = S.imp.soglia_budget || 80;
  const cats = catMadri('uscita');
  const rows = cats.map((c) => ({ c, b: bud.find((x) => x.categoria_id === c.id), s: speso[c.nome] || 0 }));
  const conB = rows.filter((r) => r.b), senzaB = rows.filter((r) => !r.b);
  const totB = sum(conB, (r) => r.b.importo_mensile), totS = sum(conB, (r) => r.s);
  const [y, m] = [+da.slice(0, 4), +da.slice(5, 7)];
  return `${topbar('Budget', 'mese', `${cap(MESI[m - 1])} ${y}`)}
  <div class="stack-l" style="margin-top:.75rem">
    ${(() => { const bt = Number(S.imp.budget_totale), tu = sum(mov.filter((p) => p.tipo === 'uscita'), (p) => p.importo), tetto = bt || totB, spesi = bt ? tu : totS, pct = tetto ? Math.round((spesi / tetto) * 100) : 0;
      return `<div class="hero"><div class="between"><span class="small">${bt ? 'Speso nel mese' : 'Speso nelle categorie con budget'}</span><span class="pill">${tetto ? pct + '% usato' : 'nessun budget'}</span></div>
        <div class="big">${eur(spesi)}</div>${tetto ? `<div class="bar"><div style="width:${Math.min(100, pct)}%"></div></div><div class="small">${spesi <= tetto ? `Restano ${eur(tetto - spesi)}` : `Superato di ${eur(spesi - tetto)}`} su ${eur(tetto)}</div>` : ''}</div>`; })()}
    <button class="card item" onclick="A.budgetTotale()"><span class="cic" style="--c:var(--accent)">${i3d('🎯', 1.6)}</span><span class="grow"><b>Budget totale del mese</b><br><span class="small muted">${S.imp.budget_totale ? eur(S.imp.budget_totale) + ' · compare nella Home' : 'Facoltativo: un tetto unico per tutte le spese'}</span></span><span class="small bold link">${S.imp.budget_totale ? 'Cambia' : 'Imposta'} ›</span></button>
    <div class="stack"><h2>Per categoria</h2>
    ${conB.length ? `<div class="card pad stack">${conB.map((r) => { const pct = Math.round((r.s / r.b.importo_mensile) * 100); const w = pct >= soglia; return `<button class="stack" style="gap:.35rem;background:none;border:0;padding:0;text-align:left;cursor:pointer" onclick="A.budgetImposta('${r.c.id}')">
      <div class="between small" style="width:100%"><span class="bold row" style="gap:.4rem">${i3d(catStile(r.c).icona, 1.3)} ${esc(r.c.nome)}</span><span>${eur(r.s)} / ${eur(r.b.importo_mensile)}</span></div>
      <div class="bar" style="width:100%"><div style="width:${Math.min(100, pct)}%;${w ? 'background:var(--warn-line)' : ''}"></div></div>
      ${w ? `<span class="tiny warn bold">${pct >= 100 ? 'Budget superato' : `Sei al ${pct}%: restano ${eur(r.b.importo_mensile - r.s)}`}</span>` : ''}</button>`; }).join('')}</div>` : '<div class="card empty">Nessun budget impostato</div>'}</div>
    ${senzaB.length ? `<div class="stack"><h2 class="h2s">Senza budget</h2><div class="card list">${senzaB.map((r) => `<button class="item" onclick="A.budgetImposta('${r.c.id}')">${catIco(r.c, 2.1)}<span class="grow">${esc(r.c.nome)}</span><span class="small muted">speso ${eur(r.s)} · imposta ›</span></button>`).join('')}</div></div>` : ''}
    <div class="tiny muted">Ricevi un avviso quando una categoria supera il ${soglia}%. La soglia si cambia nelle impostazioni.</div></div>`;
};
A.budgetImposta = async (catId) => {
  if (guard()) return;
  const b = await q(sb.from('budget').select('*').eq('casa_id', S.casaId).eq('categoria_id', catId));
  const v = await askSheet(`Budget mensile · ${catName(catId)}`, { label: 'Importo al mese (vuoto per toglierlo)', value: b[0] ? moneyStr(b[0].importo_mensile) : '' });
  if (v === null) return;
  const n = num(v);
  if (n == null) { if (b[0]) await q(sb.from('budget').delete().eq('id', b[0].id)); }
  else await q(sb.from('budget').upsert({ casa_id: S.casaId, categoria_id: catId, importo_mensile: n }, { onConflict: 'casa_id,categoria_id' }));
  toast('Budget aggiornato'); render();
};

/* ---------------- consumi ---------------- */
V.consumi = async (voceId) => {
  const voci = await q(sb.from('voci').select('id,nome,unita_consumo,fine_contratto').eq('casa_id', S.casaId).eq('registra_consumi', true).neq('stato', 'archiviata').order('nome'));
  if (!voci.length) return `${topbar('Consumi', 'anno')}<div class="card empty" style="margin-top:1rem">Nessuna voce con i consumi attivi.<br>Apri una voce (luce, gas, acqua) e attiva «Registra i consumi».</div>`;
  const v = byId(voci, voceId) || voci[0];
  const u = v.unita_consumo || 'kWh';
  const pag = await q(sb.from('pagamenti').select('data,importo,consumo').eq('voce_id', v.id).is('annullato_il', null).not('consumo', 'is', null).order('data'));
  const y = +today().slice(0, 4);
  const stat = (yy) => { const r = pag.filter((p) => +p.data.slice(0, 4) === yy); const c = sum(r, (p) => p.consumo), e = sum(r, (p) => p.importo); return { c, e, p: c ? e / c : null, n: r.length }; };
  const a = stat(y), b = stat(y - 1);
  const dc = b.c ? Math.round(((a.c - b.c) / b.c) * 100) : null, dp = b.p && a.p ? Math.round(((a.p - b.p) / b.p) * 100) : null;
  const ult = pag.slice(-12), maxC = Math.max(1, ...ult.map((p) => Number(p.consumo)));
  let tip = '';
  if (dp != null && dp >= 8 && (dc == null || dc <= 3)) tip = `<div class="note w"><div class="bold small">Consumi ${dc != null && dc < 0 ? 'meno' : 'uguale'}, ma paghi di più</div><div class="small">È salito il prezzo (${dp > 0 ? '+' : ''}${dp}%), non l'uso.${v.fine_contratto ? ` Il contratto scade il ${fmtD(v.fine_contratto)}: confronta le offerte.` : ' Confronta le offerte.'}</div></div>`;
  else if (dc != null && dc >= 10) tip = `<div class="note w"><div class="bold small">Consumi in aumento: +${dc}%</div><div class="small">Rispetto allo stesso periodo dell'anno scorso stai usando di più.</div></div>`;
  return `${topbar('Consumi', 'anno', 'Utenze con lettura')}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="chips">${voci.map((x) => `<a class="chip ${x.id === v.id ? 'on' : ''}" style="display:inline-flex;align-items:center;text-decoration:none" href="#/consumi/${x.id}">${esc(x.nome)}</a>`).join('')}</div>
    <div class="card pad stack">
      <div class="grid2">
        <div><div class="tiny muted">Consumo ${y}</div><div class="big" style="font-size:1.35rem">${n2(a.c)} ${esc(u)}</div>${dc != null ? `<div class="tiny bold ${dc > 0 ? 'warn' : 'ok'}">${dc > 0 ? '+' : ''}${dc}% sul ${y - 1}</div>` : ''}</div>
        <div><div class="tiny muted">Prezzo medio</div><div class="big" style="font-size:1.35rem">${a.p ? n2(a.p.toFixed(3)) + ' €' : '—'}</div>${dp != null ? `<div class="tiny bold ${dp > 0 ? 'warn' : 'ok'}">${dp > 0 ? '+' : ''}${dp}% sul ${y - 1}</div>` : ''}</div></div>
      ${ult.length ? `<div class="chart" role="img" aria-label="Ultime letture">${ult.map((p) => `<div style="height:${Math.round((p.consumo / maxC) * 100)}%" title="${fmtD(p.data)}: ${n2(p.consumo)} ${esc(u)}"></div>`).join('')}</div>` : ''}</div>
    ${tip}
    <div class="stack"><h2>Letture</h2>
      ${pag.length ? `<div class="card list">${pag.slice().reverse().map((p) => `<div class="item"><span class="grow">${fmtD(p.data)} · ${n2(p.consumo)} ${esc(u)}<br><span class="tiny muted">${n2((p.importo / p.consumo).toFixed(3))} €/${esc(u)}</span></span><b>${eur(p.importo)}</b></div>`).join('')}</div>` : '<div class="card empty">Le letture compaiono quando paghi una bolletta e inserisci il consumo.</div>'}</div></div>`;
};

/* ---------------- detrazioni ---------------- */
V.detrazioni = async (anno, persona) => {
  const y = +anno || +today().slice(0, 4);
  const pag = await q(sb.from('pagamenti').select('*').eq('casa_id', S.casaId).eq('detraibile', true).is('annullato_il', null).gte('data', `${y}-01-01`).lte('data', `${y}-12-31`).order('data', { ascending: false }));
  const lista = persona ? pag.filter((p) => p.persona_id === persona) : pag;
  const mutui = await q(sb.from('v_scadenze').select('voce,quota_interessi,data_pagamento').eq('casa_id', S.casaId).eq('interessi_detraibili', true).not('pagamento_id', 'is', null).gte('data_pagamento', `${y}-01-01`).lte('data_pagamento', `${y}-12-31`));
  const intMutuo = sum(mutui, (m) => m.quota_interessi);
  S.tmp.det = { y, lista, intMutuo, mutui };
  const tracc = (p) => byId(S.met, p.metodo_id)?.tracciabile;
  const riga = (p) => {
    const tr = tracc(p);
    const bad = tr === false && p.tipo_detrazione !== 'farmaci';
    return `<a class="item" href="#/pagamento/${p.id}" style="flex-direction:column;align-items:stretch;gap:.2rem">
      <div class="between"><b>${esc(p.descrizione || TIPI_DET[p.tipo_detrazione] || 'Spesa')}</b><b>${eur(p.importo)}</b></div>
      <div class="small ${bad ? 'warn bold' : 'muted'}">${fmtDs(p.data)} · ${esc(byId(S.per, p.persona_id)?.nome || '—')} · ${esc(metName(p.metodo_id) || '—')}${tr ? ' <span class="ok bold">· tracciabile</span>' : bad ? ' · non tracciabile, controlla' : ''}</div></a>`;
  };
  return `${casaHeader('<a class="small bold link" href="#/mese">‹ Home</a>')}
  <div class="between" style="margin-bottom:1rem"><a class="icon-btn" href="#/detrazioni/${y - 1}" aria-label="Anno precedente">${icon('back')}</a><h1>Detraibili ${y}</h1><a class="icon-btn" href="#/detrazioni/${y + 1}" aria-label="Anno successivo">${icon('next')}</a></div>
  <div class="stack-l">
    <div class="hero"><div class="between"><span class="big">${eur(sum(lista, (p) => p.importo))}</span><span class="small">${lista.length} spese</span></div>
      <div class="grid2"><a class="btn" style="border-color:#fff;background:#fff" href="#/detrazione">${icon('cam', 18)}Aggiungi</a>
      <button class="btn" style="border-color:#fff;background:transparent;color:#fff" onclick="A.pdfDetrazioni()">${icon('down', 18)}PDF per il 730</button></div></div>
    ${intMutuo ? `<div class="note g"><div class="between"><span class="bold small">Interessi del mutuo pagati nel ${y}</span><b>${eur(intMutuo)}</b></div><div class="tiny">Dal piano delle rate caricato: ${mutui.length} rate pagate.</div></div>` : ''}
    <div class="chips"><a class="chip ${!persona ? 'on' : ''}" style="display:inline-flex;align-items:center;text-decoration:none" href="#/detrazioni/${y}">Tutti</a>${S.per.filter((p) => !p.archiviata).map((p) => `<a class="chip ${persona === p.id ? 'on' : ''}" style="display:inline-flex;align-items:center;text-decoration:none" href="#/detrazioni/${y}/${p.id}">${esc(p.nome)}</a>`).join('')}</div>
    ${lista.length ? `<div class="card list">${lista.map(riga).join('')}</div>` : '<div class="card empty">Nessuna spesa detraibile</div>'}
    <div class="tiny muted">Farmaci e dispositivi medici valgono anche pagati in contanti. Visite e prestazioni private richiedono un pagamento tracciabile.</div></div>`;
};

V.detrazione = async () => {
  S.tmp.dn = { met: null };
  return `${topbar('Spesa detraibile', 'detrazioni')}
  <div class="stack-l" style="margin-top:.75rem">
    <label class="btn fill block" style="cursor:pointer">${icon('cam', 18)}Fotografa lo scontrino<input id="dn-file" type="file" accept="image/*" capture="environment" class="sr" onchange="A.dnLeggi()"></label>
    <div id="dn-ocr" class="small muted"></div>
    <label class="f">Importo<input id="dn-imp" class="inp money" inputmode="decimal" placeholder="0,00"></label>
    <label class="f">Data<input id="dn-data" class="inp" type="date" value="${today()}"></label>
    <div class="grid2">
      <label class="f">Tipo<select id="dn-tipo" class="inp">${Object.entries(TIPI_DET).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
      <label class="f">Per chi<select id="dn-per" class="inp">${S.per.filter((p) => !p.archiviata).map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select></label></div>
    <label class="f">Descrizione<input id="dn-desc" class="inp" placeholder="Es. Farmacia comunale"></label>
    <div class="stack"><span class="small muted">Pagato con</span><div class="chips" id="dn-met">${S.met.filter((m) => !m.archiviato).map((m) => `<button class="chip" data-id="${m.id}" onclick="A.dnMet('${m.id}')">${esc(m.nome)}${m.tracciabile ? '' : ' (non tracciabile)'}</button>`).join('')}</div></div>
    <button class="btn primary" onclick="A.dnSalva()">Salva</button></div>`;
};
A.dnMet = (id) => { S.tmp.dn.met = id; document.querySelectorAll('#dn-met .chip').forEach((c) => c.classList.toggle('on', c.dataset.id === id)); };
A.dnLeggi = async () => {
  const f = fileDi('dn-file'); if (!f) return;
  $('#dn-ocr').textContent = 'Leggo lo scontrino…';
  try {
    const txt = await leggiTesto(f);
    const tot = totaleDaTesto(txt), d = dataScontrino(txt);
    if (tot) $('#dn-imp').value = moneyStr(tot);
    if (d) $('#dn-data').value = d;
    if (/farmac/i.test(txt)) { $('#dn-tipo').value = 'farmaci'; if (!val('dn-desc')) $('#dn-desc').value = 'Farmacia'; }
    $('#dn-ocr').innerHTML = tot || d ? '<span class="ok bold">Letto: controlla importo e data</span>' : 'Non sono riuscito a leggere: inserisci a mano';
  } catch (e) { $('#dn-ocr').textContent = traduciErrore(e); }
};
A.dnSalva = async () => {
  if (guard()) return;
  const importo = num(val('dn-imp')); if (!importo) return toast('Inserisci l\'importo', true);
  const allegato = await caricaAllegato(fileDi('dn-file'));
  const salute = S.cat.find((c) => c.nome === 'Salute');
  await q(sb.from('pagamenti').insert({ casa_id: S.casaId, tipo: 'uscita', categoria_id: salute?.id || null, importo, data: val('dn-data') || today(), metodo_id: S.tmp.dn.met, detraibile: true, persona_id: val('dn-per') || null, tipo_detrazione: val('dn-tipo'), descrizione: val('dn-desc') || TIPI_DET[val('dn-tipo')], allegato }));
  toast('Spesa detraibile salvata'); go('detrazioni');
};

const peur = (n) => eur(n).replace(/[\u00a0\u202f]/g, ' ');
A.pdfDetrazioni = async () => {
  const { y, lista } = S.tmp.det;
  if (!lista.length && !S.tmp.det.intMutuo) return toast('Nessuna spesa da esportare', true);
  toast('Preparo il PDF…');
  await loadScript(LIBS.jspdf);
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 18; let yy = 22;
  const nuovaPagina = () => { doc.addPage(); yy = 20; };
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text(`Spese detraibili ${y}`, M, yy); yy += 10;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  const perPersona = {};
  lista.forEach((p) => { const k = byId(S.per, p.persona_id)?.nome || 'Non indicato'; (perPersona[k] ||= []).push(p); });
  for (const [nome, rows] of Object.entries(perPersona)) {
    if (yy > 260) nuovaPagina();
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(nome, M, yy); yy += 6;
    doc.setFontSize(9); doc.text('Data', M, yy); doc.text('Descrizione', M + 22, yy); doc.text('Tipo', M + 85, yy); doc.text('Pagamento', M + 120, yy); doc.text('Importo', W - M, yy, { align: 'right' }); yy += 2;
    doc.line(M, yy, W - M, yy); yy += 5; doc.setFont('helvetica', 'normal');
    for (const p of rows.slice().sort((a, b) => (a.data < b.data ? -1 : 1))) {
      if (yy > 275) nuovaPagina();
      const met = byId(S.met, p.metodo_id);
      doc.text(fmtD(p.data), M, yy); doc.text(String(p.descrizione || '').slice(0, 34), M + 22, yy); doc.text(TIPI_DET[p.tipo_detrazione] || '', M + 85, yy);
      doc.text(met ? `${met.nome}${met.tracciabile ? ' (tracciabile)' : ''}` : '-', M + 120, yy); doc.text(peur(p.importo), W - M, yy, { align: 'right' }); yy += 6;
    }
    doc.setFont('helvetica', 'bold'); doc.text(`Totale ${nome}: ${peur(sum(rows, (p) => p.importo))}`, W - M, yy, { align: 'right' }); yy += 10;
  }
  doc.setFontSize(12); doc.text(`Totale generale: ${peur(sum(lista, (p) => p.importo))}`, W - M, yy, { align: 'right' }); yy += 12;
  if (S.tmp.det.intMutuo) { if (yy > 270) nuovaPagina(); doc.setFont('helvetica', 'bold'); doc.text(`Interessi passivi mutuo pagati nel ${y}: ${peur(S.tmp.det.intMutuo)}`, M, yy); }
  const conFoto = lista.filter((p) => p.allegato && /\.(jpe?g|png|webp)$/i.test(p.allegato));
  for (const p of conFoto) {
    try {
      const d = await q(sb.storage.from('allegati').createSignedUrl(p.allegato, 300));
      const blob = await (await fetch(d.signedUrl)).blob();
      const url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      const img = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = url; });
      doc.addPage(); doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
      doc.text(`${fmtD(p.data)} · ${p.descrizione || ''} · ${peur(p.importo)}`, M, 15);
      const maxW = W - 2 * M, maxH = 260; const r = Math.min(maxW / img.width, maxH / img.height);
      doc.addImage(url, /png/i.test(blob.type) ? 'PNG' : 'JPEG', M, 20, img.width * r, img.height * r);
    } catch (e) { console.warn('allegato non incluso', e); }
  }
  doc.save(`spese-detraibili-${y}.pdf`);
};

/* ---------------- esportazioni ---------------- */
A.esportaExcel = async (y) => {
  toast('Preparo il file…');
  const [d, voci] = await Promise.all([datiPeriodo(`${y}-01-01`, `${y}-12-31`), q(sb.from('voci').select('*').eq('casa_id', S.casaId))]);
  await loadScript(LIBS.xlsx);
  const righe = [
    ...d.scad.map((s) => ({ Data: s.data, Voce: s.voce, Tipo: s.tipo, Categoria: s.categoria || '', Previsto: Number(s.importo_previsto), Pagato: s.pagamento_id ? Number(s.importo_pagato) : null, 'Data pagamento': s.data_pagamento || '', Metodo: s.metodo || '', Stato: s.pagamento_id ? 'pagata' : s.stato })),
    ...d.extra.map((p) => ({ Data: p.data, Voce: p.descrizione || '', Tipo: p.tipo, Categoria: catName(p.categoria_id), Previsto: null, Pagato: Number(p.importo), 'Data pagamento': p.data, Metodo: metName(p.metodo_id), Stato: p.detraibile ? 'detraibile' : 'spesa veloce' })),
  ].sort((a, b) => (a.Data < b.Data ? -1 : 1));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(righe), `Movimenti ${y}`);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(voci.map((v) => ({ Voce: v.nome, Tipo: v.tipo, Categoria: catName(v.categoria_id), Importo: Number(v.importo_stimato), Frequenza: FREQ[v.frequenza], 'Prima scadenza': v.prima_scadenza, Fornitore: v.fornitore || '', 'Fine contratto': v.fine_contratto || '', Stato: v.stato }))), 'Voci');
  XLSX.writeFile(wb, `casa-${y}.xlsx`);
};

