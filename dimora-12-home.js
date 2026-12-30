/* =====================================================================
   HOME: saldo, budget totale, riquadri delle categorie, tastierino,
   movimenti raggruppati per giorno
   ===================================================================== */

async function movimentiPeriodo(da, a) {
  return q(sb.from('pagamenti').select('*').eq('casa_id', S.casaId).is('annullato_il', null).gte('data', da).lte('data', a).order('data', { ascending: false }).order('creato_il', { ascending: false }));
}
const nomeMov = (p) => p.descrizione || catName(p.categoria_id);

function meseNav(fn = 'A.mese') {
  const [y, m] = [+S.mese.slice(0, 4), +S.mese.slice(5, 7)];
  return `<div class="mnav"><button class="icon-btn" onclick="${fn}(-1)" aria-label="Mese precedente">${icon('back', 20)}</button>
    <span class="bold">${cap(MESI[m - 1])} ${y}</span><button class="icon-btn" onclick="${fn}(1)" aria-label="Mese successivo">${icon('next', 20)}</button></div>`;
}
const topIcone = () => `<div class="row" style="gap:0;margin-right:-.6rem">
  <a class="icon-btn" href="#/ricerca" aria-label="Cerca">${icon('search')}</a>
  <button class="icon-btn" onclick="A.menu()" aria-label="Menu">${icon('menu')}</button>
  <button class="piu" onclick="A.nuovoMov()" aria-label="Aggiungi una spesa o un'entrata">${icon('plus', 24)}</button></div>`;

const ICO_WALLET = '<svg viewBox="0 0 48 48" width="62" height="62" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 15l22-7a3 3 0 013.8 2.1L36 15"/><rect x="6" y="15" width="34" height="25" rx="5"/><path d="M40 23h-7a4 4 0 000 8h7z"/><circle cx="33.5" cy="27" r=".6" fill="currentColor"/></svg>';
const ICO_BARRE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="3" y="14" width="4" height="7" rx="2" fill="currentColor" opacity=".55"/><rect x="10" y="9" width="4" height="12" rx="2" fill="currentColor" opacity=".8"/><rect x="17" y="3" width="4" height="18" rx="2" fill="currentColor"/></svg>';

V.mese = async () => {
  const da = S.mese, a = monthEnd(S.mese), t = today();
  const isNow = da === monthStart(t);
  const prevDa = monthStart(addMonths(da, -1));
  const giorno = isNow ? +t.slice(8, 10) : 31;
  const prevA = iso(new Date(+prevDa.slice(0, 4), +prevDa.slice(5, 7) - 1, Math.min(giorno, +monthEnd(prevDa).slice(8, 10))));
  const [mov, prev, scad, bud, nVoci, avvisi] = await Promise.all([
    movimentiPeriodo(da, a), movimentiPeriodo(prevDa, prevA),
    q(sb.from('v_scadenze').select('*').eq('casa_id', S.casaId).gte('data', da).lte('data', a).is('pagamento_id', null).neq('stato', 'saltata').order('data')),
    q(sb.from('budget').select('*').eq('casa_id', S.casaId)),
    q(sb.from('voci').select('id').eq('casa_id', S.casaId).limit(1)),
    riepilogoOggi(true),
  ]);
  S.tmp.avvisi = avvisi;
  const usc = mov.filter((p) => p.tipo === 'uscita'), ent = mov.filter((p) => p.tipo === 'entrata');
  const totU = sum(usc, (p) => p.importo), totE = sum(ent, (p) => p.importo), saldo = totE - totU;
  const totPrev = sum(prev.filter((p) => p.tipo === 'uscita'), (p) => p.importo);
  const diff = pctTxt(totU, totPrev), prevNome = MESI[+prevDa.slice(5, 7) - 1];
  const scadU = scad.filter((s) => s.tipo === 'uscita'), daPagareTot = sum(scadU, (s) => s.importo_previsto);
  const [y, m] = [+da.slice(0, 4), +da.slice(5, 7)];

  /* testata: menu, mese, avvisi */
  const testata = `<svg class="home-onda" viewBox="0 0 390 260" preserveAspectRatio="none" aria-hidden="true"><path d="M150 0 H390 V200 C340 150 300 120 250 95 C210 75 170 40 150 0Z" fill="var(--onda)"/></svg>
  <div class="topx">
    <button class="icon-btn tx-ico" onclick="A.menu()" aria-label="Menu">${icon('menu', 28)}</button>
    <button class="mese-btn" onclick="A.sceltaMese()" aria-label="Cambia mese"><span>${cap(MESI[m - 1])} ${y} <span class="caret">${icon('chev', 18)}</span></span>
      ${S.case.length > 1 ? `<small>${esc(S.casaNome)}</small>` : ''}</button>
    <button class="icon-btn tx-ico bell" onclick="A.campanella()" aria-label="Avvisi${avvisi.length ? ': ' + avvisi.length : ''}">${icon('bell', 28)}${avvisi.length ? '<i></i>' : ''}</button></div>`;

  /* riquadro del saldo, con il bordo superiore a onda */
  const soldi = (v, cls = '') => { const t = eur(Math.abs(v)).replace(/\s*€$/, ''); return `<span class="${cls}">${v < 0 ? '−' : ''}${t}<span class="eu"> €</span></span>`; };
  const hero = `<div class="hero3">
    <svg class="h3-bg" viewBox="0 0 350 300" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="h3g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4C9F8B"/><stop offset=".45" stop-color="#2F7D6E"/><stop offset="1" stop-color="#1E5D55"/></linearGradient>
        <linearGradient id="h3l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#9FE0CC" stop-opacity=".22"/></linearGradient></defs>
      <path d="M0 32 C0 14 12 4 30 4 C110 2 190 30 262 32 C300 33 322 24 334 24 C344 25 350 34 350 46 L350 274 C350 289 339 300 324 300 L26 300 C11 300 0 289 0 274Z" fill="url(#h3g)"/>
      <path d="M175 300 C250 245 300 160 350 70 L350 274 C350 289 339 300 324 300Z" fill="url(#h3l)"/>
    </svg>
    <div class="h3-in">
      <div class="between" style="align-items:flex-start">
        <div><div class="h-lab">Saldo del mese</div>${soldi(saldo, 'h-big')}</div>
        <span class="h-wallet">${ICO_WALLET}</span></div>
      <div class="h-line"></div>
      <div class="h-io">
        <a href="#/movimenti/entrate"><span class="h-c">${icon('dn', 28)}</span><span><span class="h-lab2">Entrate</span><b>${eur(totE)}</b></span></a>
        <span class="h-vsep"></span>
        <a href="#/movimenti/uscite"><span class="h-c">${icon('up', 28)}</span><span><span class="h-lab2">Uscite</span><b>${eur(totU)}</b></span></a></div>
      <button class="h-pay" onclick="document.getElementById('da-pagare').scrollIntoView({behavior:'smooth'})">${ICO_BARRE}
        <span class="grow">${scadU.length ? `Ancora da pagare: <b>${eur(daPagareTot)}</b> · ${scadU.length} ${scadU.length === 1 ? 'scadenza' : 'scadenze'}` : 'Niente da pagare questo mese'}</span>${icon('next', 20)}</button>
    </div>
  </div>`;

  /* budget */
  const budTot = Number(S.imp.budget_totale) || sum(bud, (b) => b.importo_mensile);
  const giorniFine = isNow ? daysBetween(t, a) + 1 : 0;
  const confronto = diff != null ? `<span class="${diff > 0 ? 'warn' : 'ok'} bold">${diff > 0 ? '▲' : '▼'} ${Math.abs(diff)}%</span> di spese rispetto a ${prevNome}` : '';
  let budHtml;
  if (budTot) {
    const pct = Math.round((totU / budTot) * 100), resta = budTot - totU, soglia = S.imp.soglia_budget || 80;
    const col = pct >= 100 ? 'var(--danger)' : pct >= soglia ? 'var(--warn-line)' : 'var(--accent)';
    budHtml = `<a class="card bud" href="#/budget">
      <div class="row" style="gap:.8rem">${i3d('🎯', 2.4)}<div class="grow"><b>Budget di ${MESI[m - 1]}</b><div class="tiny muted">${isNow ? `ancora ${giorniFine} ${giorniFine === 1 ? 'giorno' : 'giorni'}${resta > 0 ? ` · circa ${eur(resta / giorniFine)} al giorno` : ''}` : 'mese chiuso'}</div></div>
        <span class="small bold" style="color:${col}">${pct}%</span></div>
      <div class="bar thick"><div style="width:${Math.min(100, pct)}%;background:${col}"></div></div>
      <div class="grid3 bud-n"><div><span>Budget</span><b>${eur(budTot)}</b></div><div><span>Speso</span><b>${eur(totU)}</b></div><div><span>${resta >= 0 ? 'Restano' : 'Superato'}</span><b class="${resta >= 0 ? 'pos' : 'danger'}">${eur(Math.abs(resta))}</b></div></div>
      ${confronto ? `<div class="tiny muted">${confronto}</div>` : ''}</a>`;
  } else {
    budHtml = `<a class="card bud-0" href="#/budget"><span class="bud-ico">${i3d('🎯', 2.6)}</span><span class="grow"><b>Imposta un budget mensile</b><br><span class="small muted">Così vedi quanto puoi ancora spendere</span></span>${icon('next', 20)}</a>`;
  }

  /* riquadri delle categorie (le sottocategorie contano nella loro madre) */
  const spesoCat = {}; usc.forEach((p) => { const k = catTop(p.categoria_id) || '-'; spesoCat[k] = (spesoCat[k] || 0) + Number(p.importo); });
  const tile = (c) => {
    const st = catStile(c), sp = spesoCat[c.id] || 0, b = bud.find((x) => x.categoria_id === c.id);
    const pct = b ? Math.min(100, Math.round((sp / b.importo_mensile) * 100)) : null;
    return `<button class="tile" style="--c:${st.colore}" onclick="go('categoria/${c.id}')" aria-label="Vedi ${esc(c.nome)}">
      <span class="cic">${i3d(st.icona, 2.35)}</span><span class="tile-n">${esc(c.nome)}</span><span class="tile-v ${sp ? '' : 'muted'}">${eur(sp)}</span>
      ${pct != null ? `<span class="bar"><span style="width:${pct}%;${pct >= 100 ? 'background:var(--danger)' : ''}"></span></span>` : ''}</button>`;
  };

  const rigaScad = (s) => {
    const dd = daysBetween(t, s.data);
    const when = dd < 0 ? `<span class="warn bold">scaduta da ${-dd} ${-dd === 1 ? 'giorno' : 'giorni'}</span>` : dd === 0 ? '<span class="warn bold">scade oggi</span>' : dd <= (S.imp.giorni_avviso_bollette || 3) ? `<span class="warn bold">tra ${dd} ${dd === 1 ? 'giorno' : 'giorni'}</span>` : `${fmtDs(s.data)}`;
    const rata = s.numero_rata ? ` · rata ${s.numero_rata}${s.numero_rate ? '/' + s.numero_rate : ''}` : '';
    const c = byId(S.cat, s.categoria_id) || S.cat.find((x) => x.nome === s.categoria);
    return swipe(`<div class="item"><a class="row grow" style="color:inherit;text-decoration:none" href="#/paga/${s.id}">${catIco(c, 2.4)}
        <span class="grow"><span class="bold">${esc(s.voce)}</span>${s.tipo === 'entrata' ? ' <span class="tag g">entrata</span>' : ''}<br><span class="small muted">${when}${rata}</span></span></a>
      <span class="bold nowrap">${s.importo_tipo === 'variabile' ? '~' : ''}${eur(s.importo_previsto)}</span>
      <a class="sq ok-sq" href="#/paga/${s.id}" aria-label="Segna ${esc(s.voce)} come ${s.tipo === 'entrata' ? 'incassata' : 'pagata'}">${icon('check', 20)}</a></div>`,
    [['Salta', 'grigio', `A.saltaScadenza('${s.id}')`]]);
  };

  return `${testata}
  <div class="stack-l">
        ${hero}
    ${budHtml}
    <div class="stack" style="gap:.7rem">
      <div class="between"><h2 class="h2b">Spese del mese</h2><span class="small link">tocca per vedere il dettaglio</span></div>
      <div class="tiles">${catMadri('uscita').map(tile).join('')}</div></div>
    <div class="stack" id="da-pagare"><div class="between"><h2 class="h2b">Da pagare</h2><a class="small bold link" href="#/voci">Tutte le voci ›</a></div>
      ${scad.length ? `<div class="card list">${scad.map(rigaScad).join('')}</div><div class="tiny muted">Scorri una riga verso sinistra per saltare la scadenza.</div>` : '<div class="card empty">Niente da pagare in questo mese 🎉</div>'}</div>
    <div class="stack"><div class="between"><h2 class="h2b">Ultimi movimenti</h2><a class="small bold link" href="#/movimenti">Tutti ›</a></div>
      ${mov.length ? `<div class="card list">${mov.slice(0, 4).map(rigaMov).join('')}</div>` : '<div class="card empty">Ancora nessun movimento</div>'}</div>
    <div class="quick">
      <a href="#/carte">${i3d('💳', 1.9)}Carte fedeltà</a><a href="#/collaboratori">${i3d('🍼', 1.9)}Aiuti in casa</a><a href="#/voci">${i3d('📄', 1.9)}Voci</a><a href="#/obiettivi">${i3d('🐷', 1.9)}Obiettivi</a>
      ${modulo('detrazioni') ? `<a href="#/detrazioni">${i3d('🧾', 1.9)}Detrazioni</a>` : ''}<a href="#/promemoria">${i3d('🛡️', 1.9)}Promemoria</a></div>
    <div class="firma"><img src="${LOGO_GL}" alt="Genius Lab"></div>
  </div>
  <button class="fab3" onclick="A.nuovoMov()" aria-label="Aggiungi una spesa o un\'entrata">${icon('plus', 24)}Aggiungi</button>`;
};

/* pulsante +: spesa o entrata */
A.nuovoMov = () => {
  if (guard()) return;
  sheet(`<h2>Cosa vuoi segnare?</h2>
    <div class="grid2"><button class="scelta" onclick="closeSheet();A.tasti(null,'uscita')">${i3d('💳', 2.6)}<b>Spesa</b></button>
      <button class="scelta" onclick="closeSheet();A.tasti(null,'entrata')">${i3d('💰', 2.6)}<b>Entrata</b></button></div>
    <a class="card item" href="#/aggiungi" onclick="closeSheet()">${i3d('🧾', 2)}<span class="grow"><b>Con foto dello scontrino</b><br><span class="small muted">Allegato, detraibile, più dettagli</span></span>›</a>`);
};
/* il pulsante Aggiungi si fa da parte mentre scorri e in fondo alla pagina, così non copre nulla */
(() => {
  let yP = 0, t;
  const agg = () => {
    const f = document.querySelector('.fab3'); if (!f) return;
    const y = window.scrollY, fondo = y + innerHeight > document.documentElement.scrollHeight - 120;
    if (y > yP + 3) f.classList.add('via');
    clearTimeout(t); t = setTimeout(() => f.classList.toggle('via', fondo && y > 40), 450);
    yP = y;
  };
  window.addEventListener('scroll', agg, { passive: true });
})();

/* campanella: avvisi di oggi */
A.campanella = async () => {
  const r = S.tmp.avvisi || (await riepilogoOggi(true));
  sheet(`<h2>Avvisi</h2>
    ${r.length ? `<div class="card list">${r.map((x) => `<div class="item small" onclick="if(event.target.closest('a'))closeSheet()">${x}</div>`).join('')}</div>` : `<div class="empty">${i3d('⭐', 3)}<br>Nessun avviso: tutto sotto controllo.</div>`}
    <a class="btn" href="#/promemoria" onclick="closeSheet()">${icon('bell', 18)}Promemoria e garanzie</a>
    <button class="btn ghost" onclick="closeSheet()">Chiudi</button>`);
};
/* menu */
A.menu = () => {
  const v = (h, e, t) => `<a class="mv" href="#/${h}" onclick="closeSheet()">${i3d(e, 2.1)}<span>${t}</span></a>`;
  sheet(`${S.assistenza ? `<div class="small muted">${esc(S.casaNome)}</div>` : `<button class="card item" onclick="A.sceltaCasa()">${i3d('🏡', 2.2)}<span class="grow"><span class="tiny muted">Casa</span><br><b>${esc(S.casaNome)}</b></span><span class="small link bold">${S.case.length > 1 ? 'Cambia' : 'Le tue case'} ›</span></button>`}
    <div class="menu-g">${v('ricerca', '🌐', 'Cerca')}${v('carte', '💳', 'Carte fedeltà')}${v('importa', '🧾', 'Estratto conto')}${v('collaboratori', '🍼', 'Babysitter e colf')}${v('voci', '📄', 'Le mie voci')}${v('obiettivi', '🐷', 'Obiettivi')}${v('budget', '🎯', 'Budget')}
      ${modulo('detrazioni') ? v('detrazioni', '🧾', 'Detrazioni') : ''}${v('promemoria', '🛡️', 'Promemoria')}${v('consumi', '🔌', 'Consumi')}${v('impostazioni', '🔧', 'Impostazioni')}</div>
    <button class="btn ghost" onclick="closeSheet()">Chiudi</button>`);
};
/* scelta del mese */
A.sceltaMese = (anno) => {
  const y = anno || +S.mese.slice(0, 4), cur = S.mese.slice(0, 7), oggi = today().slice(0, 7);
  sheet(`<div class="between"><button class="icon-btn" onclick="A.sceltaMese(${y - 1})" aria-label="Anno precedente">${icon('back', 20)}</button><h2>${y}</h2><button class="icon-btn" onclick="A.sceltaMese(${y + 1})" aria-label="Anno successivo">${icon('next', 20)}</button></div>
    <div class="mesi-g">${MESI.map((n, i) => { const k = `${y}-${String(i + 1).padStart(2, '0')}`; return `<button class="${k === cur ? 'on' : ''} ${k === oggi ? 'oggi' : ''}" onclick="S.mese='${k}-01';closeSheet();render()">${cap(n.slice(0, 3))}</button>`; }).join('')}</div>
    <button class="btn" onclick="S.mese=monthStart(today());closeSheet();render()">Torna a oggi</button>`);
};

/* riga di un movimento, con lo swipe per annullarlo */
function rigaMov(p) {
  const c = byId(S.cat, p.categoria_id) || (p.tipo === 'entrata' ? { nome: 'Entrata', tipo: 'entrata', icona: '💰', colore: '#2E9E5B' } : null);
  const sub = [p.descrizione && p.descrizione !== catName(p.categoria_id) ? catName(p.categoria_id) : '', metName(p.metodo_id), p.detraibile ? 'detraibile' : '', p.allegato ? '📎' : ''].filter(Boolean).join(' · ');
  return swipe(`<a class="item" href="#/pagamento/${p.id}">${catIco(c, 2.3)}<span class="grow"><span class="bold">${esc(nomeMov(p))}</span>${sub ? `<br><span class="small muted">${esc(sub)}</span>` : ''}</span>
      <span class="bold nowrap ${p.tipo === 'entrata' ? 'pos' : ''}">${segno(p.importo, p.tipo)}</span></a>`,
  [['Modifica', 'blu', `go('pagamento/${p.id}')`], ['Annulla', 'rosso', `A.movAnnulla('${p.id}')`]]);
}
A.movAnnulla = async (id) => {
  if (guard()) return;
  await q(sb.from('pagamenti').update({ annullato_il: new Date().toISOString() }).eq('id', id));
  toast('Movimento annullato', false, ['Ripristina', async () => { await q(sb.from('pagamenti').update({ annullato_il: null }).eq('id', id)); toast('Ripristinato'); render(); }]);
  render();
};

/* ---------------- una categoria: pagamenti fissi + movimenti del mese ---------------- */
V.categoria = async (id) => {
  const c = byId(S.cat, id);
  if (!c) return `${topbar('Categoria', 'mese')}<div class="card empty">Categoria non trovata</div>`;
  const da = S.mese, a = monthEnd(S.mese), ids = [c.id, ...catFigli(c.id).map((f) => f.id)];
  const [mov, voci] = await Promise.all([movimentiPeriodo(da, a),
    q(sb.from('voci').select('*').eq('casa_id', S.casaId).in('categoria_id', ids).neq('stato', 'archiviata').order('nome'))]);
  const lista = mov.filter((p) => ids.includes(p.categoria_id));
  const scad = voci.length ? await q(sb.from('scadenze').select('voce_id,data,importo_previsto').in('voce_id', voci.map((v) => v.id)).eq('stato', 'da_pagare').gte('data', today()).order('data')) : [];
  const prossima = (v) => scad.find((x) => x.voce_id === v.id);
  const tot = sum(lista.filter((p) => p.tipo === 'uscita'), (p) => p.importo), totE = sum(lista.filter((p) => p.tipo === 'entrata'), (p) => p.importo);
  const rigaVoce = (v) => { const n = prossima(v); return `<a class="item" href="#/voce/${v.id}">${catIco(byId(S.cat, v.categoria_id), 2.1)}<span class="grow"><span class="bold">${esc(v.nome)}</span>${v.stato === 'pausa' ? ' <span class="tag">in pausa</span>' : ''}<br><span class="small muted">${esc(FREQ[v.frequenza] || '')}${n ? ' · prossima ' + fmtD(n.data) : ''}</span></span><span class="bold nowrap">${eur(v.importo_stimato)}</span></a>`; };
  return `${topbar(c.nome, 'mese', `${eur(tot)} spesi in ${MESI[+da.slice(5, 7) - 1]}`)}
  ${meseNav()}
  <div class="stack-l">
    ${voci.length ? `<div class="stack"><h2 class="h2s">Pagamenti fissi</h2><div class="card list">${voci.map(rigaVoce).join('')}</div></div>` : ''}
    <div class="stack"><h2 class="h2s">Questo mese</h2>
      ${lista.length ? `<div class="card list">${lista.map(rigaMov).join('')}</div>${totE ? `<div class="tiny muted" style="text-align:right">Entrate: ${eur(totE)}</div>` : ''}` : '<div class="card empty">Ancora niente in questo mese</div>'}</div>
  </div>`;
};

/* ---------------- movimenti raggruppati per giorno ---------------- */
V.movimenti = async (filtro = 'tutti') => {
  const da = S.mese, a = monthEnd(S.mese);
  const mov = await movimentiPeriodo(da, a);
  const lista = mov.filter((p) => filtro === 'tutti' || (filtro === 'uscite' ? p.tipo === 'uscita' : filtro === 'entrate' ? p.tipo === 'entrata' : catTop(p.categoria_id) === filtro));
  const totE = sum(mov.filter((p) => p.tipo === 'entrata'), (p) => p.importo), totU = sum(mov.filter((p) => p.tipo === 'uscita'), (p) => p.importo);
  const giorni = {};
  lista.forEach((p) => (giorni[p.data] ||= []).push(p));
  const usate = [...new Set(mov.map((p) => catTop(p.categoria_id)).filter(Boolean))].map((id) => byId(S.cat, id)).filter(Boolean);
  const chip = (k, l) => `<a class="chip ${k === filtro ? 'on' : ''}" href="#/movimenti/${k}">${l}</a>`;
  return `${casaHeader(topIcone())}
  <h1>Movimenti</h1>
  ${meseNav()}
  <div class="stack-l">
    <div class="card pad grid3">
      <div><div class="tiny muted">Entrate</div><div class="bold pos">${eur(totE)}</div></div>
      <div><div class="tiny muted">Uscite</div><div class="bold">${eur(totU)}</div></div>
      <div><div class="tiny muted">Saldo</div><div class="bold ${totE - totU >= 0 ? 'pos' : 'danger'}">${eur(totE - totU)}</div></div></div>
    <div class="chips scroll">${chip('tutti', 'Tutti')}${chip('uscite', 'Uscite')}${chip('entrate', 'Entrate')}${usate.map((c) => chip(c.id, i3d(catStile(c).icona, 1.1) + '&nbsp;' + esc(c.nome))).join('')}</div>
    ${Object.keys(giorni).length ? Object.entries(giorni).map(([d, ps]) => {
      const tu = sum(ps.filter((p) => p.tipo === 'uscita'), (p) => p.importo), te = sum(ps.filter((p) => p.tipo === 'entrata'), (p) => p.importo);
      return `<div class="stack" style="gap:.4rem"><div class="between day-h"><span>${nomeGiorno(d)}</span><span>${te ? `<span class="pos">+${eur(te)}</span> ` : ''}${tu ? '−' + eur(tu) : ''}</span></div>
        <div class="card list">${ps.map(rigaMov).join('')}</div></div>`;
    }).join('') + '<div class="tiny muted" style="text-align:center">Scorri un movimento verso sinistra per modificarlo o annullarlo.</div>'
      : '<div class="card empty">Nessun movimento in questo mese</div>'}
  </div>`;
};

/* ---------------- tastierino "tocca e fatto" ---------------- */
A.tasti = (catId, tipo = 'uscita') => {
  if (guard()) return;
  const c = catId ? byId(S.cat, catId) : catMadri(tipo)[0];
  const metUlt = localStorage.getItem('metodo-' + S.casaId);
  S.tmp.k = { expr: '', cat: c?.id || null, tipo: c?.tipo || tipo, data: today(), rip: '', met: S.met.some((m) => m.id === metUlt && !m.archiviato) ? metUlt : null };
  sheet(`<div id="k-head"></div><div id="k-sub"></div>
    <div class="k-disp k-row"><div id="k-rip" class="k-rip"></div><div style="min-width:0"><div id="k-expr" class="tiny muted"></div><div id="k-val" class="k-val">0 €</div></div></div>
    <input id="k-desc" class="inp" placeholder="Nota (facoltativa): es. pizzeria" data-nofocus="1">
    <div class="chips scroll" id="k-met"></div>
    <div class="chips" id="k-data"></div>
    <div class="keys">${['7', '8', '9', '⌫', '4', '5', '6', '+', '1', '2', '3', '−', ',', '0', '00', 'ok'].map((k) => k === 'ok'
      ? `<button class="key key-ok" onclick="A.kSalva()" aria-label="Salva">${icon('check', 26)}</button>`
      : `<button class="key ${/[⌫+−]/.test(k) ? 'key-op' : ''}" onclick="A.k('${k}')">${k}</button>`).join('')}</div>`);
  kDisegna();
  if (!catId) A.kCat(); /* dal pulsante Aggiungi si parte scegliendo la categoria */
};
function kCalcola() {
  const e = S.tmp.k.expr.replace(/[+−]$/, '');
  if (!e) return 0;
  let tot = 0;
  e.replace(/−/g, '+−').split('+').forEach((t) => { if (!t) return; const neg = t.startsWith('−'); const n = num(t.replace('−', '')) || 0; tot += neg ? -n : n; });
  return Math.round(tot * 100) / 100;
}
function kDisegna() {
  const k = S.tmp.k, c = byId(S.cat, k.cat), madre = catMadre(k.cat);
  const st = catStile(c), entr = k.tipo === 'entrata', figli = madre ? catFigli(madre.id) : [];
  $('#k-sub').innerHTML = figli.length ? `<div class="chips scroll"><button class="chip ${k.cat === madre.id ? 'on' : ''}" onclick="S.tmp.k.cat='${madre.id}';kDisegna()">${esc(madre.nome)}</button>${figli.map((f) => `<button class="chip ${k.cat === f.id ? 'on' : ''}" onclick="S.tmp.k.cat='${f.id}';kDisegna()">${esc(f.nome)}</button>`).join('')}</div>` : '';
  $('#k-head').innerHTML = `<button class="row k-cat" onclick="A.kCat()" style="--c:${st.colore}">${catIco(c, 2.6)}<span class="grow" style="text-align:left"><span class="tiny muted">${entr ? 'Entrata' : 'Spesa'} in</span><br><b>${esc(madre?.nome || 'Scegli la categoria')}</b>${c?.padre_id ? ` <span class="small muted">· ${esc(c.nome)}</span>` : ''}</span><span class="small muted">cambia ▾</span></button>`;
  const v = kCalcola();
  $('#k-val').textContent = eur(v);
  $('#k-val').style.color = entr ? 'var(--pos)' : '';
  $('#k-expr').textContent = /[+−]/.test(k.expr) ? k.expr : '';
  $('#k-met').innerHTML = S.met.filter((m) => !m.archiviato).map((m) => `<button class="chip ${m.id === k.met ? 'on' : ''}" onclick="S.tmp.k.met=S.tmp.k.met==='${m.id}'?null:'${m.id}';kDisegna()">${esc(m.nome)}</button>`).join('');
  $('#k-rip').innerHTML = ripBox(k.rip, 'A.kRipOn', 'A.kRip');
  const ieri = addDays(today(), -1), altra = k.data !== today() && k.data !== ieri;
  $('#k-data').innerHTML = `<button class="chip ${k.data === today() ? 'on' : ''}" onclick="S.tmp.k.data=today();kDisegna()">Oggi</button>
    <button class="chip ${k.data === ieri ? 'on' : ''}" onclick="S.tmp.k.data='${ieri}';kDisegna()">Ieri</button>
    <label class="chip ${altra ? 'on' : ''}" style="position:relative;display:inline-flex;align-items:center">${icon('cal', 16)}&nbsp;${altra ? fmtD(k.data) : 'Altro giorno'}<input type="date" value="${k.data}" style="position:absolute;inset:0;opacity:0" onchange="if(this.value){S.tmp.k.data=this.value;kDisegna()}"></label>`;
}
A.kRipOn = (on) => { S.tmp.k.rip = on ? 'mensile' : ''; kDisegna(); };
A.kRip = (f) => { S.tmp.k.rip = f; kDisegna(); };
A.k = (t) => {
  const k = S.tmp.k;
  if (t === '⌫') k.expr = k.expr.slice(0, -1);
  else if (t === '+' || t === '−') { if (k.expr && !/[+−]$/.test(k.expr)) k.expr += t; }
  else {
    const ult = k.expr.split(/[+−]/).pop();
    if (t === ',' && ult.includes(',')) return;
    if (/,\d\d$/.test(ult)) return;
    if (ult.replace(',', '').length >= 7) return;
    k.expr += t === ',' && !ult ? '0,' : t;
  }
  if (navigator.vibrate) navigator.vibrate(8);
  kDisegna();
};
A.kCat = () => {
  const k = S.tmp.k;
  $('#k-sub').innerHTML = '';
  $('#k-head').innerHTML = `<div class="seg" style="margin-bottom:.5rem"><button class="${k.tipo === 'uscita' ? 'on' : ''}" onclick="S.tmp.k.tipo='uscita';A.kCat()">Spesa</button><button class="${k.tipo === 'entrata' ? 'on' : ''}" onclick="S.tmp.k.tipo='entrata';A.kCat()">Entrata</button></div>
    <div class="tiles small-tiles">${catMadri(k.tipo).map((c) => { const st = catStile(c); return `<button class="tile" style="--c:${st.colore}" onclick="S.tmp.k.cat='${c.id}';kDisegna()"><span class="cic">${i3d(st.icona, 1.7)}</span><span class="tile-n">${esc(c.nome)}</span></button>`; }).join('')}</div>`;
};
A.kSalva = async () => {
  if (guard()) return;
  const k = S.tmp.k, importo = kCalcola();
  if (!(importo > 0)) return toast('Scrivi l\'importo', true);
  if (!k.cat) return toast('Scegli la categoria', true);
  if (k.met) localStorage.setItem('metodo-' + S.casaId, k.met);
  const desc = val('k-desc');
  let voceId = null, soloVoce = false;
  if (k.rip) {
    /* la spesa che si ripete diventa una voce: da lì nascono le scadenze */
    const pagata = k.data <= today();
    const v = await q(sb.from('voci').insert({ casa_id: S.casaId, tipo: k.tipo, nome: desc || catName(k.cat), categoria_id: k.cat, importo_tipo: 'fisso', importo_stimato: importo, frequenza: k.rip, prima_scadenza: pagata ? dopoPeriodo(k.data, k.rip) : k.data, metodo_id: k.met }).select().single());
    voceId = v.id; soloVoce = !pagata;
  }
  if (soloVoce) { closeSheet(); toast('Spesa ricorrente creata'); return render(); }
  const r = await q(sb.from('pagamenti').insert({ casa_id: S.casaId, tipo: k.tipo, categoria_id: k.cat, importo, metodo_id: k.met, data: k.data, descrizione: desc || null, voce_id: voceId }).select().single());
  closeSheet();
  toast(`${k.tipo === 'entrata' ? 'Entrata' : 'Spesa'} di ${eur(importo)} salvata`, false, ['Annulla', async () => { await q(sb.from('pagamenti').update({ annullato_il: new Date().toISOString() }).eq('id', r.id)); if (voceId) await q(sb.from('voci').update({ stato: 'archiviata' }).eq('id', voceId)); toast('Annullata'); render(); }]);
  render();
};

