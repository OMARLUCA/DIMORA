/* =====================================================================
   PROMEMORIA, RICERCA, IMPOSTAZIONI, AMMINISTRAZIONE
   ===================================================================== */

V.promemoria = async () => {
  const r = await q(sb.from('promemoria').select('*').eq('casa_id', S.casaId).eq('completato', false).order('data'));
  S.tmp.prom = r;
  const t = today();
  const riga = (p) => {
    const g = daysBetween(t, p.data), vicino = g <= (p.giorni_avviso || 30);
    const sub = p.tipo === 'garanzia' ? `fino al ${fmtD(p.data)}${g < 0 ? ' · scaduta' : ''}` : `${fmtD(p.data)} · ${g < 0 ? `scaduto da ${-g} giorni` : g === 0 ? 'oggi' : `tra ${g} giorni`}`;
    return swipe(`<div class="pad stack" style="gap:.4rem"><div class="between"><div><div class="bold">${esc(p.titolo)}</div><div class="small ${vicino && p.tipo !== 'garanzia' ? 'warn bold' : 'muted'}">${sub}${p.allegato ? ' · allegato' : ''}</div></div></div>
      <div class="row wrap" style="gap:.35rem">${p.tipo === 'scadenza' ? `<button class="btn sm" onclick="A.promFatto('${p.id}')">Fatto</button>` : ''}<button class="btn sm ghost" onclick="A.promForm('${p.id}')">Modifica</button>${p.allegato ? `<button class="btn sm ghost" onclick="apriAllegato('${esc(p.allegato)}')">Allegato</button>` : ''}</div></div>`,
      [...(p.tipo === 'scadenza' ? [['Fatto', 'verde', `A.promFatto('${p.id}')`]] : []), ['Elimina', 'rosso', `A.promElimina('${p.id}')`]]);
  };
  const sc = r.filter((p) => p.tipo === 'scadenza'), ga = r.filter((p) => p.tipo === 'garanzia');
  return `${topbar('Promemoria', 'mese', 'Scadenze che non sono pagamenti')}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="stack"><h2 class="h2s">In arrivo</h2>${sc.length ? `<div class="card list">${sc.map(riga).join('')}</div>` : '<div class="card empty">Nessun promemoria</div>'}</div>
    <div class="stack"><h2 class="h2s">Garanzie</h2>${ga.length ? `<div class="card list">${ga.map(riga).join('')}</div>` : '<div class="card empty">Nessuna garanzia salvata</div>'}</div>
    <button class="btn primary" onclick="A.promForm()">+ Nuovo promemoria</button></div>`;
};
A.promForm = (id) => {
  if (guard()) return;
  const p = id ? byId(S.tmp.prom, id) : { tipo: 'scadenza', giorni_avviso: 30 };
  S.tmp.promSave = async () => {
    const titolo = val('pf-tit'), data = val('pf-data');
    if (!titolo || !data) return toast('Titolo e data sono obbligatori', true);
    const allegato = (await caricaAllegato(fileDi('pf-file'))) || p.allegato || null;
    const row = { casa_id: S.casaId, tipo: val('pf-tipo'), titolo, data, giorni_avviso: parseInt(val('pf-gg'), 10) || 30, note: val('pf-note') || null, allegato };
    if (id) await q(sb.from('promemoria').update(row).eq('id', id)); else await q(sb.from('promemoria').insert(row));
    closeSheet(); toast('Salvato'); render();
  };
  sheet(`<h2>${id ? 'Modifica promemoria' : 'Nuovo promemoria'}</h2>
    <label class="f">Tipo<select id="pf-tipo" class="inp"><option value="scadenza" ${p.tipo === 'scadenza' ? 'selected' : ''}>Scadenza (revisione, caldaia, documenti…)</option><option value="garanzia" ${p.tipo === 'garanzia' ? 'selected' : ''}>Garanzia di un acquisto</option></select></label>
    <label class="f">Titolo<input id="pf-tit" class="inp" value="${esc(p.titolo || '')}" placeholder="Es. Revisione auto"></label>
    <div class="grid2"><label class="f">Data<input id="pf-data" class="inp" type="date" value="${p.data || ''}"></label><label class="f">Avvisami giorni prima<input id="pf-gg" class="inp" inputmode="numeric" value="${p.giorni_avviso ?? 30}"></label></div>
    <label class="f">Note<input id="pf-note" class="inp" value="${esc(p.note || '')}"></label>
    <label class="btn dashed" style="cursor:pointer">${icon('clip', 18)}<span id="pf-fn">${p.allegato ? 'Sostituisci allegato' : 'Allega scontrino o documento'}</span><input id="pf-file" type="file" accept="image/*,application/pdf" class="sr" onchange="$('#pf-fn').textContent=this.files[0]?.name"></label>
    <div class="grid2"><button class="btn ghost" onclick="closeSheet()">Annulla</button><button class="btn fill" onclick="S.tmp.promSave()">Salva</button></div>`);
};
A.promElimina = async (id) => {
  if (guard()) return;
  if (!(await confirmSheet('Eliminare il promemoria?', 'Verrà tolto anche l\'avviso.', 'Elimina', true))) return;
  await q(sb.from('promemoria').delete().eq('id', id)); toast('Eliminato'); render();
};
A.promFatto = async (id) => { if (guard()) return; await q(sb.from('promemoria').update({ completato: true }).eq('id', id)); toast('Fatto'); render(); };

/* ---------------- ricerca ---------------- */
V.ricerca = async (testo = '') => {
  const qq = testo.trim();
  let res = '';
  if (qq) {
    let words = qq.toLowerCase().split(/\s+/);
    const anno = words.find((w) => /^20\d\d$/.test(w)); words = words.filter((w) => w !== anno);
    const mese = words.map((w) => MESI.findIndex((m) => m.startsWith(w.slice(0, 3)) && w.length >= 3)).find((i) => i >= 0);
    words = words.filter((w) => !(w.length >= 3 && MESI.some((m) => m.startsWith(w.slice(0, 3)))));
    const term = words.join(' ');
    let da = anno ? `${anno}-01-01` : '2000-01-01', a = anno ? `${anno}-12-31` : '2100-12-31';
    if (mese != null && mese >= 0) { const y = anno || today().slice(0, 4); da = `${y}-${String(mese + 1).padStart(2, '0')}-01`; a = monthEnd(da); }
    const like = `%${term}%`;
    const [voci, desc, prod, prom] = await Promise.all([
      term ? q(sb.from('voci').select('id,nome').eq('casa_id', S.casaId).ilike('nome', like)) : [],
      q(sb.from('pagamenti').select('*').eq('casa_id', S.casaId).is('annullato_il', null).gte('data', da).lte('data', a).ilike('descrizione', term ? like : '%').order('data', { ascending: false }).limit(60)),
      term ? q(sb.from('prodotti').select('id,nome').eq('casa_id', S.casaId).ilike('nome', like).limit(10)) : [],
      term ? q(sb.from('promemoria').select('id,titolo,data').eq('casa_id', S.casaId).ilike('titolo', like).limit(10)) : [],
    ]);
    let pag = desc;
    if (voci.length) {
      const pv = await q(sb.from('pagamenti').select('*').in('voce_id', voci.map((v) => v.id)).is('annullato_il', null).gte('data', da).lte('data', a).order('data', { ascending: false }).limit(100));
      const ids = new Set(pag.map((p) => p.id)); pv.forEach((p) => !ids.has(p.id) && pag.push(p));
    }
    pag.sort((x, y) => (x.data < y.data ? 1 : -1));
    const nomeV = (p) => voci.find((v) => v.id === p.voce_id)?.nome || p.descrizione || catName(p.categoria_id);
    res = `${pag.length ? `<div class="note g small">Trovati <b>${pag.length}</b> pagamenti per <b>${eur(sum(pag.filter((p) => p.tipo === 'uscita'), (p) => p.importo))}</b>${anno ? ' nel ' + anno : ''}</div>
      <div class="stack"><h2>Pagamenti</h2><div class="card list">${pag.map((p) => `<a class="item" href="#/pagamento/${p.id}"><span class="grow">${esc(nomeV(p))}<br><span class="tiny muted">${fmtD(p.data)} · ${esc(metName(p.metodo_id) || '')}</span></span><b>${eur(p.importo)}</b></a>`).join('')}</div></div>` : ''}
      ${voci.length ? `<div class="stack"><h2>Voci</h2><div class="card list">${voci.map((v) => `<a class="item" href="#/voce/${v.id}">${esc(v.nome)}</a>`).join('')}</div></div>` : ''}
      ${prod.length ? `<div class="stack"><h2>Cambusa</h2><div class="card list">${prod.map((p) => `<a class="item" href="#/prodotto/${p.id}">${esc(p.nome)}</a>`).join('')}</div></div>` : ''}
      ${prom.length ? `<div class="stack"><h2>Promemoria</h2><div class="card list">${prom.map((p) => `<a class="item" href="#/promemoria">${esc(p.titolo)} · ${fmtD(p.data)}</a>`).join('')}</div></div>` : ''}
      ${!pag.length && !voci.length && !prod.length && !prom.length ? '<div class="card empty">Nessun risultato</div>' : ''}`;
  }
  return `${topbar('Cerca', 'mese')}
  <div class="stack-l" style="margin-top:.75rem">
    <label class="row card" style="padding:0 .75rem;border:1.5px solid var(--accent)">${icon('search', 18)}<span class="sr">Cerca</span><input id="rc-in" class="grow" style="border:0;outline:0;background:transparent;font-size:1rem;min-height:2.9rem" placeholder="Es. gas gennaio 2025" value="${esc(qq)}" onkeydown="if(event.key==='Enter')go('ricerca/'+encodeURIComponent(this.value))"></label>
    <div class="tiny muted">Puoi scrivere il nome di una voce, di un prodotto o di un promemoria, e aggiungere un mese e un anno.</div>
    ${res}</div>`;
};

/* ---------------- impostazioni ---------------- */
V.impostazioni = async () => {
  const [segr] = await Promise.all([q(sb.from('segreti_utente').select('chiave_ai').eq('utente_id', S.user.id))]);
  const im = S.imp, mod = im.moduli || {};
  const sw = (id, on, fn, label) => `<label class="check">${label}<input id="${id}" type="checkbox" role="switch" ${on ? 'checked' : ''} onchange="${fn}"></label>`;
  const link = (href, l, r = '') => `<a class="item" href="#/${href}"><span class="grow">${l}</span><span class="small muted">${r} ›</span></a>`;
  return `${topbar('Impostazioni', 'mese')}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="stack"><h2 class="h2s">Sezioni attive</h2><div class="card list">
      ${[['bilancio', 'Bilancio di casa'], ['cambusa', 'Cambusa'], ['spesa', 'Lista della spesa'], ['detrazioni', 'Spese detraibili']].map(([k, l]) => sw('mod-' + k, mod[k] !== false, `A.impModulo('${k}',this.checked)`, l)).join('')}</div></div>
    <div class="stack"><h2 class="h2s">Casa</h2><div class="card list">
      <button class="item" onclick="A.casaNome()"><span class="grow">Nome di questa casa</span><span class="small muted">${esc(S.casaNome)} ›</span></button>
      ${S.assistenza ? '' : link('case', 'Le mie case', S.case.length)}
      ${link('voci', 'Le mie voci')}${link('obiettivi', 'Obiettivi di risparmio')}<button class="item" onclick="A.budgetTotale()"><span class="grow">Budget totale del mese</span><span class="small muted">${S.imp.budget_totale ? eur(S.imp.budget_totale) : 'non impostato'} ›</span></button>${link('gestisci/metodi_pagamento', 'Metodi di pagamento', 'scegli i tracciabili')}${link('gestisci/categorie', 'Categorie, icone e colori', S.cat.filter((c) => !c.archiviata).length)}
      ${link('gestisci/persone', 'Persone (per le detrazioni)', S.per.filter((p) => !p.archiviata).map((p) => esc(p.nome)).join(', '))}${link('gestisci/posti', 'Posti della cambusa', S.posti.filter((p) => !p.archiviato).map((p) => esc(p.nome)).join(', '))}</div></div>
    <div class="stack"><h2 class="h2s">Avvisi</h2><div class="card pad stack">
      <div class="tiny muted">Il riepilogo compare in cima alla schermata Home ogni volta che apri l'app.</div>
      <div class="grid2"><label class="f">Bollette: giorni prima<input class="inp" inputmode="numeric" value="${im.giorni_avviso_bollette}" onchange="A.impSet('giorni_avviso_bollette',parseInt(this.value)||3)"></label>
        <label class="f">Cibo: giorni prima<input class="inp" inputmode="numeric" value="${im.giorni_avviso_cibo}" onchange="A.impSet('giorni_avviso_cibo',parseInt(this.value)||2)"></label></div>
      <label class="f">Avviso budget al (%)<input class="inp" inputmode="numeric" value="${im.soglia_budget}" onchange="A.impSet('soglia_budget',parseInt(this.value)||80)"></label></div></div>
    <div class="stack"><h2 class="h2s">Cambusa e spesa</h2><div class="card list">
      ${sw('i-auto', im.lista_auto, "A.impSet('lista_auto',this.checked)", 'Lista spesa dalla scorta minima')}${sw('i-mic', im.microfono, "A.impSet('microfono',this.checked)", 'Microfono per dettare')}</div></div>
    <div class="stack"><h2 class="h2s">Aspetto</h2><div class="card pad grid2">
      <label class="f">Testo<select class="inp" onchange="A.impSet('dimensione_testo',this.value)">${[['normale', 'Normale'], ['grande', 'Grande'], ['molto_grande', 'Molto grande']].map(([k, l]) => `<option value="${k}" ${im.dimensione_testo === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f">Tema<select class="inp" onchange="A.impSet('tema',this.value)">${[['auto', 'Automatico'], ['chiaro', 'Chiaro'], ['scuro', 'Scuro']].map(([k, l]) => `<option value="${k}" ${im.tema === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div></div>
    <div class="stack"><h2 class="h2s">Intelligenza artificiale · facoltativa</h2><div class="card pad stack">
      <div class="small muted">L'app funziona tutta anche senza. La chiave la vedi solo tu, nemmeno l'amministratore.</div>
      <label class="f">La tua chiave API<input id="ai-key" class="inp" type="password" placeholder="Nessuna chiave inserita" value="${esc(segr[0]?.chiave_ai || '')}" onchange="A.salvaChiave(this.value)"></label></div></div>
    <div class="stack"><h2 class="h2s">Dati</h2><div class="card list">
      <button class="item" onclick="A.esportaExcel(${+today().slice(0, 4)})"><span class="grow">Esporta l'anno in Excel</span>›</button>
      <button class="item" onclick="A.esportaExcel(${+today().slice(0, 4) - 1})"><span class="grow">Esporta l'anno scorso in Excel</span>›</button></div>
      <div class="tiny muted">I dati sono salvati su Supabase, che ne fa una copia ogni giorno.</div></div>
    <div class="stack"><h2 class="h2s">Account</h2><div class="card list">
      ${S.profilo.is_admin ? link('admin', 'Amministrazione', 'solo amministratore') : ''}
      ${link('accessi', 'Registro accessi alla mia casa')}
      <button class="item" onclick="A.cambiaPassword()"><span class="grow">Cambia password</span>›</button>
      <button class="item bold" onclick="A.esci()">Esci</button>
      <button class="item danger bold" onclick="A.eliminaAccount()">Elimina account e tutti i dati</button></div></div>
    <div class="tiny muted" style="text-align:center">${esc(S.user.email)}</div></div>`;
};
A.impSet = async (k, v) => {
  if (guard()) return;
  await q(sb.from('impostazioni').update({ [k]: v }).eq('casa_id', S.casaId));
  S.imp[k] = v; applicaAspetto(); toast('Salvato');
  if (k === 'budget_totale') render();
};
A.impModulo = (k, on) => A.impSet('moduli', { ...(S.imp.moduli || {}), [k]: on });
A.casaNome = async () => {
  if (guard()) return;
  const n = await askSheet('Nome della casa', { value: S.casaNome }); if (!n) return;
  await q(sb.from('abitazioni').update({ nome: n }).eq('id', S.casaId)); S.casaNome = n; await caricaCase(); render();
};

/* ---------------- più case ---------------- */
V.case = async () => {
  await caricaCase();
  return `${topbar('Le mie case', 'impostazioni', 'Ogni casa ha conti, cambusa e spesa separati')}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="card list">${S.case.map((c) => `<div class="pad stack" style="gap:.5rem"><div class="between"><div><div class="bold">${esc(c.nome)}${c.id === S.casaId ? ' <span class="tag g">aperta ora</span>' : ''}</div><div class="tiny muted">creata il ${fmtD(c.creata_il.slice(0, 10))}</div></div></div>
      <div class="row wrap" style="gap:.35rem">${c.id === S.casaId ? '' : `<button class="btn sm" onclick="cambiaCasa('${c.id}')">Apri</button>`}
        <button class="btn sm ghost" onclick="A.rinominaCasa('${c.id}')">Rinomina</button>
        ${c.ruolo === 'titolare' && S.case.length > 1 ? `<button class="btn sm red" onclick="A.eliminaCasa('${c.id}')">Elimina</button>` : ''}</div></div>`).join('')}</div>
    <button class="btn primary" onclick="A.nuovaCasa()">+ Aggiungi una casa</button>
    <div class="tiny muted">Per passare da una casa all'altra tocca il nome della casa in alto nelle schermate principali.</div></div>`;
};
A.rinominaCasa = async (id) => {
  const c = byId(S.case, id); const n = await askSheet('Rinomina casa', { value: c.nome }); if (!n) return;
  await q(sb.from('abitazioni').update({ nome: n }).eq('id', id));
  if (id === S.casaId) S.casaNome = n; render();
};
A.eliminaCasa = async (id) => {
  const c = byId(S.case, id);
  if (!(await confirmSheet(`Eliminare «${c.nome}»?`, 'Verranno cancellati per sempre voci, pagamenti, cambusa, lista della spesa e allegati di questa casa. Le altre case non vengono toccate.', 'Elimina', true))) return;
  const conf = await askSheet('Conferma', { label: `Scrivi il nome della casa: ${c.nome}` });
  if (conf !== c.nome) return toast('Eliminazione annullata');
  try {
    const files = await q(sb.storage.from('allegati').list(id, { limit: 1000 }));
    if (files.length) await q(sb.storage.from('allegati').remove(files.map((x) => `${id}/${x.name}`)));
  } catch (e) { /* gli allegati rimasti non sono visibili a nessuno */ }
  await q(sb.rpc('elimina_casa', { p_casa: id }));
  localStorage.removeItem(`casa-spesa-${id}`); localStorage.removeItem(`casa-spesa-coda-${id}`);
  await caricaCase();
  if (id === S.casaId) await cambiaCasa(S.case[0].id); else render();
  toast('Casa eliminata');
};
A.salvaChiave = async (v) => {
  if (S.assistenza) return toast('Non disponibile in assistenza', true);
  await q(sb.from('segreti_utente').upsert({ utente_id: S.user.id, chiave_ai: v || null })); toast('Chiave salvata');
};
A.cambiaPassword = async () => {
  const p = await askSheet('Nuova password', { type: 'password', label: 'Almeno 8 caratteri' });
  if (!p) return; if (p.length < 8) return toast('Almeno 8 caratteri', true);
  await q(sb.auth.updateUser({ password: p })); toast('Password cambiata');
};
async function chiamaAdmin(body) {
  const { data, error } = await sb.functions.invoke('admin', { body });
  if (error) {
    let msg = error.message; try { msg = (await error.context.json()).error || msg; } catch (e) { /* */ }
    toast(msg, true); throw error;
  }
  return data;
}
A.eliminaAccount = async () => {
  if (S.assistenza) return toast('Esci dall\'assistenza prima', true);
  if (!(await confirmSheet('Eliminare account e dati?', 'Verranno cancellati per sempre la tua casa, tutte le voci, i pagamenti, la cambusa e gli allegati. Non si può annullare.', 'Elimina tutto', true))) return;
  const conf = await askSheet('Conferma', { label: 'Scrivi ELIMINA per confermare' });
  if (conf !== 'ELIMINA') return toast('Eliminazione annullata');
  await chiamaAdmin({ action: 'delete_me' });
  await sb.auth.signOut(); localStorage.clear(); S.user = null; history.replaceState(null, '', location.pathname); render();
  toast('Account eliminato');
};

/* liste semplici: metodi, categorie, persone, posti */
const GEST = {
  metodi_pagamento: { t: 'Metodi di pagamento', arch: 'archiviato', s: () => S.met, extra: (r) => `<label class="row small muted">tracciabile<input type="checkbox" ${r.tracciabile ? 'checked' : ''} style="width:1.3rem;height:1.3rem;accent-color:var(--accent)" onchange="A.gSet('metodi_pagamento','${r.id}',{tracciabile:this.checked})"></label>` },
  categorie: { t: 'Categorie', arch: 'archiviata', s: () => S.cat, extra: (r) => `<span class="tag ${r.tipo === 'entrata' ? 'g' : ''}">${r.tipo}</span>`, ico: (r) => catIco(r, 2.2) },
  persone: { t: 'Persone', arch: 'archiviata', s: () => S.per, extra: () => '' },
  posti: { t: 'Posti della cambusa', arch: 'archiviato', s: () => S.posti, extra: () => '' },
};
V.gestisci = async (tab) => {
  if (tab === 'categorie') return V.categorie();
  const g = GEST[tab]; if (!g) { go('impostazioni'); return null; }
  const rows = g.s();
  const att = rows.filter((r) => !r[g.arch]), arc = rows.filter((r) => r[g.arch]);
  return `${topbar(g.t, 'impostazioni')}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="card list">${att.map((r) => `<div class="item">${g.ico ? g.ico(r) : ''}<button class="grow" style="background:none;border:0;text-align:left;padding:0;cursor:pointer" onclick="${tab === 'categorie' ? `A.catForm('${r.id}')` : `A.gRinomina('${tab}','${r.id}')`}">${esc(r.nome)}</button>${g.extra(r)}<button class="btn sm ghost" onclick="A.gSet('${tab}','${r.id}',{${g.arch}:true})">Archivia</button></div>`).join('') || '<div class="empty">Vuoto</div>'}</div>
    <button class="btn primary" onclick="${tab === 'categorie' ? 'A.catForm()' : `A.gNuovo('${tab}')`}">+ Aggiungi</button>
    ${arc.length ? `<div class="stack"><h2 class="h2s">Archiviati</h2><div class="card list">${arc.map((r) => `<div class="item"><span class="grow muted">${esc(r.nome)}</span><button class="btn sm" onclick="A.gSet('${tab}','${r.id}',{${g.arch}:false})">Ripristina</button></div>`).join('')}</div></div>` : ''}
    <div class="tiny muted">${tab === 'categorie' ? 'Tocca una categoria per cambiare nome, icona e colore.' : 'Tocca un nome per rinominarlo.'}</div></div>`;
};
A.gSet = async (tab, id, patch) => { if (guard()) return; await q(sb.from(tab).update(patch).eq('id', id)); await caricaCasa(); render(); };
A.gRinomina = async (tab, id) => {
  if (guard()) return;
  const r = byId(GEST[tab].s(), id); const n = await askSheet('Rinomina', { value: r.nome }); if (!n) return;
  await A.gSet(tab, id, { nome: n });
};
A.gNuovo = async (tab) => {
  if (guard()) return;
  const nome = await askSheet('Aggiungi', { label: 'Nome' }); if (!nome) return;
  const row = { casa_id: S.casaId, nome, ordine: 99 };
  if (tab === 'categorie') { const i = await chooseSheet('È una categoria di…', ['Uscite', 'Entrate']); if (i === null) return; row.tipo = i === 1 ? 'entrata' : 'uscita'; }
  if (tab === 'metodi_pagamento') { const i = await chooseSheet('È tracciabile?', ['Sì (carta, bonifico, bancomat…)', 'No (contanti)']); if (i === null) return; row.tracciabile = i === 0; }
  await q(sb.from(tab).insert(row)); await caricaCasa(); render();
};

/* registro accessi dell'amministratore alla propria casa */
V.accessi = async () => {
  const r = await q(sb.from('accessi_assistenza').select('*').eq('casa_id', S.casaId).order('aperto_il', { ascending: false }).limit(50));
  return `${topbar('Registro accessi', 'impostazioni', 'Quando l\'amministratore è entrato nei tuoi dati')}
  <div class="stack-l" style="margin-top:.75rem">${r.length ? `<div class="card list">${r.map((a) => `<div class="pad"><div class="bold small">${a.modalita === 'lettura' ? 'Sola lettura' : 'Con modifica'}${a.motivo ? ' · ' + esc(a.motivo) : ''}</div><div class="tiny muted">${new Date(a.aperto_il).toLocaleString('it-IT')}${a.chiuso_il ? ' → ' + new Date(a.chiuso_il).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : ''}</div></div>`).join('')}</div>` : '<div class="card empty">L\'amministratore non è mai entrato nei tuoi dati</div>'}</div>`;
};

/* ---------------- amministrazione ---------------- */
V.admin = async () => {
  if (!S.profilo.is_admin) { go('impostazioni'); return null; }
  const [utenti, log] = await Promise.all([
    q(sb.rpc('elenco_utenti')),
    q(sb.from('accessi_assistenza').select('*').eq('admin_id', S.user.id).order('aperto_il', { ascending: false }).limit(20)),
  ]);
  const casaDi = (id) => { const u = utenti.find((x) => x.casa_id === id); return u ? `${u.email} · ${u.casa_nome}` : '—'; };
  const gruppi = {}; utenti.forEach((u) => (gruppi[u.utente_id] ||= { ...u, case: [] }).case.push(...(u.casa_id ? [{ id: u.casa_id, nome: u.casa_nome }] : [])));
  const riga = (u) => {
    const me = u.utente_id === S.user.id;
    const nome = esc(u.nome || u.email);
    const sub = me ? 'Amministratore' : `${u.attivo ? 'Attivo' : '<span class="danger bold">Disattivato</span>'} · ultimo accesso ${u.ultimo_accesso ? new Date(u.ultimo_accesso).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'mai'}`;
    return `<div class="pad stack" style="gap:.5rem"><div><div class="bold">${nome}${me ? ' (tu)' : ''}</div><div class="small muted">${esc(u.email)} · ${sub} · ${u.case.length} ${u.case.length === 1 ? 'casa' : 'case'}</div></div>
      ${me ? '' : `${u.case.map((c) => `<div class="row wrap" style="gap:.35rem;padding-left:.6rem;border-left:3px solid var(--line)"><span class="small grow">${esc(c.nome)}</span>
        <button class="btn sm" onclick="A.apriAssistenza('${c.id}','lettura','${nome} · ${esc(c.nome)}')">Assistenza</button>
        <button class="btn sm dark" onclick="A.apriAssistenza('${c.id}','modifica','${nome} · ${esc(c.nome)}')">Correggi</button></div>`).join('')}
        <div class="row wrap" style="gap:.35rem"><button class="btn sm ghost" onclick="A.adminReset('${esc(u.email)}')">Reimposta accesso</button>
        <button class="btn sm ${u.attivo ? 'red' : ''}" onclick="A.adminAttivo('${u.utente_id}',${!u.attivo})">${u.attivo ? 'Disattiva' : 'Riattiva'}</button></div>`}</div>`;
  };
  return `${topbar('Amministrazione', 'impostazioni', 'Visibile solo a te')}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="stack"><h2 class="h2s">Utenti</h2><div class="card list">${Object.values(gruppi).map(riga).join('')}</div></div>
    <div class="stack"><h2 class="h2s">Invita un nuovo utente</h2><div class="card pad stack">
      <label class="f">Email<input id="adm-email" class="inp" type="email" placeholder="nome@email.it"></label>
      <button class="btn primary" onclick="A.adminInvita()">Invia invito</button>
      <div class="tiny muted">Riceve una email per scegliere la password. Avrà una casa tutta sua, vuota e separata dalle altre, e potrà aggiungerne altre.</div></div></div>
    <div class="stack"><h2 class="h2s">I tuoi accessi in assistenza</h2>${log.length ? `<div class="card list">${log.map((a) => `<div class="pad"><div class="small bold">${esc(casaDi(a.casa_id))} · ${a.modalita === 'lettura' ? 'sola lettura' : 'modifica'}</div><div class="tiny muted">${new Date(a.aperto_il).toLocaleString('it-IT')}${a.motivo ? ' · ' + esc(a.motivo) : ''}</div></div>`).join('')}</div>` : '<div class="card empty">Nessun accesso</div>'}</div>
    <div class="tiny muted">Ogni utente vede nella sua app quando e perché sei entrato nei suoi dati. L'assistenza dura al massimo 2 ore.</div></div>`;
};
A.adminInvita = async () => {
  const email = val('adm-email'); if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Email non valida', true);
  await chiamaAdmin({ action: 'invite', email, redirectTo: location.origin + location.pathname + '?pw=1' });
  toast('Invito inviato a ' + email); render();
};
A.adminReset = async (email) => {
  if (!(await confirmSheet('Reimpostare l\'accesso?', `${email} riceverà una email per scegliere una nuova password.`))) return;
  await q(sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname + '?pw=1' })); toast('Email inviata');
};
A.adminAttivo = async (id, attivo) => {
  if (!attivo && !(await confirmSheet('Disattivare l\'utente?', 'Non potrà più entrare finché non lo riattivi. I suoi dati restano.', 'Disattiva', true))) return;
  await chiamaAdmin({ action: 'set_active', userId: id, attivo });
  toast(attivo ? 'Utente riattivato' : 'Utente disattivato'); render();
};

