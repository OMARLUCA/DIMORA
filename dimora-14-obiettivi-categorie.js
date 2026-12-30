/* =====================================================================
   OBIETTIVI DI RISPARMIO, ICONE E COLORI DELLE CATEGORIE
   ===================================================================== */

V.obiettivi = async () => {
  const ob = await q(sb.from('obiettivi').select('*').eq('casa_id', S.casaId).order('completato').order('creato_il'));
  S.tmp.ob = ob;
  const t = today();
  const card = (o) => {
    const pct = o.accantonato / o.traguardo, manca = Math.max(0, o.traguardo - o.accantonato);
    const mesi = o.data_obiettivo ? Math.max(1, Math.ceil(daysBetween(t, o.data_obiettivo) / 30.4)) : null;
    const col = o.colore || '#1F6F6A';
    return swipe(`<div class="pad row" style="gap:.9rem;align-items:center">
      <button class="ring-b" onclick="A.obForm('${o.id}')" aria-label="Modifica ${esc(o.nome)}">${anello(pct, col, 64, Math.round(pct * 100) + '%')}</button>
      <div class="grow stack" style="gap:.15rem"><div class="bold"><span class="row" style="gap:.4rem">${i3d(o.icona || '🐷', 1.5)}${esc(o.nome)}</span></div>
        <div class="small"><b>${eur(o.accantonato)}</b> <span class="muted">su ${eur(o.traguardo)}</span></div>
        <div class="tiny muted">${pct >= 1 ? '🎉 Obiettivo raggiunto!' : `Mancano ${eur(manca)}${mesi ? ` · circa ${eur(manca / mesi)} al mese fino al ${fmtD(o.data_obiettivo)}` : ''}`}</div></div>
      <div class="stack" style="gap:.35rem"><button class="sq ok-sq" onclick="A.obMuovi('${o.id}',1)" aria-label="Metti da parte">${icon('plus', 18)}</button>
        <button class="sq" onclick="A.obMuovi('${o.id}',-1)" aria-label="Preleva">−</button></div></div>`,
    [['Modifica', 'blu', `A.obForm('${o.id}')`], ['Elimina', 'rosso', `A.obElimina('${o.id}')`]]);
  };
  const tot = sum(ob, (o) => o.accantonato);
  return `${topbar('Obiettivi di risparmio', 'mese', ob.length ? `Messi da parte in tutto: ${eur(tot)}` : 'Vacanze, auto nuova, fondo emergenze…')}
  <div class="stack-l" style="margin-top:.75rem">
    ${ob.length ? `<div class="card list">${ob.map(card).join('')}</div><div class="tiny muted">Tocca + quando metti da parte dei soldi, − quando li usi. Scorri a sinistra per eliminare.</div>`
      : '<div class="card empty">🐷<br>Nessun obiettivo.<br>Crea il primo: per esempio «Vacanze estate», 1.500 € entro giugno.</div>'}
    <button class="btn primary" onclick="A.obForm()">+ Nuovo obiettivo</button></div>`;
};
A.obForm = (id) => {
  if (guard()) return;
  const o = id ? byId(S.tmp.ob, id) : { icona: '🐷', colore: '#1F6F6A' };
  S.tmp.obSel = { icona: o.icona || '🐷', colore: o.colore || '#1F6F6A' };
  S.tmp.obSave = async () => {
    const nome = val('ob-nome'), traguardo = num(val('ob-tr'));
    if (!nome || !(traguardo > 0)) return toast('Nome e cifra da raggiungere sono obbligatori', true);
    const row = { casa_id: S.casaId, nome, traguardo, data_obiettivo: val('ob-data') || null, ...S.tmp.obSel };
    if (!id) row.accantonato = num(val('ob-gia')) || 0;
    if (id) await q(sb.from('obiettivi').update(row).eq('id', id)); else await q(sb.from('obiettivi').insert(row));
    closeSheet(); toast('Obiettivo salvato'); render();
  };
  sheet(`<h2>${id ? 'Modifica obiettivo' : 'Nuovo obiettivo'}</h2>
    <label class="f">Per cosa risparmi<input id="ob-nome" class="inp" value="${esc(o.nome || '')}" placeholder="Es. Vacanze estate"></label>
    <div class="grid2"><label class="f">Cifra da raggiungere<input id="ob-tr" class="inp" inputmode="decimal" value="${moneyStr(o.traguardo)}" placeholder="1500"></label>
      <label class="f">Entro il (facoltativo)<input id="ob-data" class="inp" type="date" value="${o.data_obiettivo || ''}"></label></div>
    ${id ? '' : '<label class="f">Hai già messo da parte (facoltativo)<input id="ob-gia" class="inp" inputmode="decimal" placeholder="0"></label>'}
    ${sceltaStile('obSel')}
    <div class="grid2"><button class="btn ghost" onclick="closeSheet()">Annulla</button><button class="btn fill" onclick="S.tmp.obSave()">Salva</button></div>`);
};
A.obMuovi = async (id, verso) => {
  if (guard()) return;
  const o = byId(S.tmp.ob, id);
  const v = await askSheet(verso > 0 ? `Metti da parte · ${o.nome}` : `Preleva · ${o.nome}`, { label: 'Importo', type: 'text', placeholder: '0,00' });
  const n = num(v); if (!n) return;
  const nuovo = Math.max(0, Number(o.accantonato) + verso * n);
  await q(sb.from('obiettivi').update({ accantonato: nuovo, completato: nuovo >= o.traguardo }).eq('id', id));
  toast(nuovo >= o.traguardo && verso > 0 ? '🎉 Obiettivo raggiunto!' : verso > 0 ? `Messi da parte ${eur(n)}` : `Prelevati ${eur(n)}`); render();
};
A.obElimina = async (id) => {
  if (guard()) return;
  if (!(await confirmSheet('Eliminare l\'obiettivo?', 'Si cancella solo il contatore: i tuoi soldi non vengono toccati.', 'Elimina', true))) return;
  await q(sb.from('obiettivi').delete().eq('id', id)); toast('Obiettivo eliminato'); render();
};

/* scelta di icona e colore (usata per obiettivi e categorie) */
function sceltaStile(chiave) {
  const s = S.tmp[chiave];
  return `<div class="stack" style="gap:.4rem"><span class="small muted">Icona</span>
    <div class="emoji-grid" id="st-ico">${I3D.map(([e, n]) => `<button class="${e === s.icona ? 'on' : ''}" data-e="${e}" aria-label="${n}" title="${n}" onclick="S.tmp['${chiave}'].icona='${e}';document.querySelectorAll('#st-ico button').forEach(b=>b.classList.toggle('on',b.dataset.e==='${e}'))">${i3d(e, 1.7)}</button>`).join('')}</div>
    <span class="small muted">Colore</span>
    <div class="row wrap" id="st-col" style="gap:.5rem">${PALETTE.map((c) => `<button class="swatch ${c === s.colore ? 'on' : ''}" style="background:${c}" aria-label="Colore ${c}" onclick="S.tmp['${chiave}'].colore='${c}';document.querySelectorAll('#st-col button').forEach(b=>b.classList.toggle('on',b.getAttribute('aria-label')==='Colore ${c}'))"></button>`).join('')}</div></div>`;
}

/* ---------------- categorie e sottocategorie ---------------- */
S.catTipo = 'uscita';
V.categorie = async () => {
  const tipo = S.catTipo;
  const madri = S.cat.filter((c) => !c.padre_id && c.tipo === tipo).sort((x, y) => (x.ordine || 0) - (y.ordine || 0));
  const att = madri.filter((c) => !c.archiviata), arc = S.cat.filter((c) => c.tipo === tipo && c.archiviata);
  const riga = (c) => {
    const figli = catFigli(c.id);
    return swipe(`<div class="pad stack" style="gap:.5rem"><button class="row" style="background:none;border:0;padding:0;text-align:left;cursor:pointer;color:inherit;width:100%" onclick="A.catForm('${c.id}')">
      ${catIco(c, 2.6)}<span class="grow"><b>${esc(c.nome)}</b><br><span class="tiny muted">${figli.length ? figli.length + (figli.length === 1 ? ' sottocategoria' : ' sottocategorie') : 'nessuna sottocategoria'}</span></span>${icon('next', 18)}</button>
      ${figli.length ? `<div class="chips" style="padding-left:3.4rem">${figli.map((f) => `<span class="chip sm">${esc(f.nome)}</span>`).join('')}</div>` : ''}</div>`,
    [['Archivia', 'rosso', `A.catArchivia('${c.id}',true)`]]);
  };
  return `${topbar('Categorie', 'impostazioni', 'Icone, colori e sottocategorie')}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="seg"><button class="${tipo === 'uscita' ? 'on' : ''}" onclick="S.catTipo='uscita';render()">Uscite</button><button class="${tipo === 'entrata' ? 'on' : ''}" onclick="S.catTipo='entrata';render()">Entrate</button></div>
    ${att.length ? `<div class="card list">${att.map(riga).join('')}</div>` : '<div class="card empty">Nessuna categoria</div>'}
    <div class="tiny muted">Tocca una categoria per cambiare nome, icona e colore e per aggiungere le sottocategorie (es. Auto › Carburante, Bollo, Tagliando). Scorri a sinistra per archiviarla.</div>
    <button class="btn primary" onclick="A.catForm()">+ Nuova categoria</button>
    ${arc.length ? `<div class="stack"><h2 class="h2s">Archiviate</h2><div class="card list">${arc.map((c) => `<div class="item">${catIco(c, 2.1)}<span class="grow muted">${esc(catName(c.id))}</span><button class="btn sm ghost" onclick="A.catArchivia('${c.id}',false)">Ripristina</button></div>`).join('')}</div></div>` : ''}
  </div>`;
};
A.catArchivia = async (id, si) => {
  if (guard()) return;
  await q(sb.from('categorie').update({ archiviata: si }).eq('id', id));
  await caricaCasa();
  toast(si ? 'Categoria archiviata' : 'Categoria ripristinata', false, si ? ['Annulla', () => A.catArchivia(id, false)] : null);
  render();
};

/* modifica di una categoria: nome, icona, colore, sottocategorie */
A.catForm = (id, padre = null) => {
  if (guard()) return;
  const c = id ? byId(S.cat, id) : { tipo: padre ? byId(S.cat, padre).tipo : S.catTipo || 'uscita', nome: '', padre_id: padre };
  const st = catStile(c), sub = !!c.padre_id;
  S.tmp.catSel = { icona: st.icona, colore: st.colore };
  S.tmp.catTipo = c.tipo;
  S.tmp.catSave = async () => {
    const nome = val('cf-nome'); if (!nome) return toast('Scrivi il nome', true);
    const row = { nome, icona: S.tmp.catSel.icona, colore: S.tmp.catSel.colore };
    if (id) await q(sb.from('categorie').update(row).eq('id', id));
    else await q(sb.from('categorie').insert({ ...row, casa_id: S.casaId, tipo: S.tmp.catTipo, padre_id: c.padre_id || null, ordine: 50 }));
    closeSheet(); await caricaCasa(); toast('Salvato'); render();
  };
  const figli = id && !sub ? catFigli(id) : [];
  sheet(`<h2>${id ? (sub ? 'Modifica sottocategoria' : 'Modifica categoria') : sub ? `Nuova sottocategoria di ${esc(byId(S.cat, c.padre_id).nome)}` : 'Nuova categoria'}</h2>
    ${!id && !sub ? `<div class="seg"><button class="${c.tipo === 'uscita' ? 'on' : ''}" onclick="S.tmp.catTipo='uscita';this.classList.add('on');this.nextElementSibling.classList.remove('on')">Uscite</button><button class="${c.tipo === 'entrata' ? 'on' : ''}" onclick="S.tmp.catTipo='entrata';this.classList.add('on');this.previousElementSibling.classList.remove('on')">Entrate</button></div>` : ''}
    <label class="f">Nome<input id="cf-nome" class="inp" value="${esc(c.nome)}" placeholder="${sub ? 'Es. Carburante' : 'Es. Animali'}"></label>
    ${id && !sub ? `<div class="stack" style="gap:.4rem"><span class="small muted">Sottocategorie</span>
      ${figli.length ? `<div class="card list">${figli.map((f) => `<div class="item"><button class="grow" style="background:none;border:0;text-align:left;padding:0;cursor:pointer;color:inherit" onclick="A.catForm('${f.id}')">${esc(f.nome)}</button>
        <button class="sq" aria-label="Archivia ${esc(f.nome)}" onclick="closeSheet();A.catArchivia('${f.id}',true)">${icon('x', 16)}</button></div>`).join('')}</div>` : '<div class="tiny muted">Nessuna. Servono per dividere meglio le spese, per esempio Auto › Carburante, Bollo, Tagliando.</div>'}
      <button class="btn sm" onclick="A.subNuova('${id}')">+ Aggiungi sottocategoria</button></div>` : ''}
    ${sceltaStile('catSel')}
    <div class="grid2"><button class="btn ghost" onclick="closeSheet()">Annulla</button><button class="btn fill" onclick="S.tmp.catSave()">Salva</button></div>`);
};
A.subNuova = async (padre) => {
  const nome = await askSheet(`Nuova sottocategoria di ${byId(S.cat, padre).nome}`, { label: 'Nome', placeholder: 'Es. Carburante' });
  if (!nome) return A.catForm(padre);
  await q(sb.from('categorie').insert({ casa_id: S.casaId, nome, padre_id: padre, tipo: byId(S.cat, padre).tipo, ordine: 50 }));
  await caricaCasa(); toast('Sottocategoria aggiunta'); A.catForm(padre); if (location.hash.includes('categorie')) render();
};

/* budget totale del mese */
A.budgetTotale = async () => {
  if (guard()) return;
  const v = await askSheet('Budget totale del mese', { label: 'Quanto vuoi spendere al massimo ogni mese (vuoto per toglierlo)', value: S.imp.budget_totale ? moneyStr(S.imp.budget_totale) : '' });
  if (v === null) return;
  await A.impSet('budget_totale', num(v));
};

