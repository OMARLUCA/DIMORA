/* =====================================================================
   GRAFICI: ciambella per categoria, calendario, confronto con il mese
   scorso, flusso di cassa dell'anno, consigli, condividi
   ===================================================================== */
S.grafModo = 'mese';

function perCategoria(lista) {
  const m = {};
  lista.forEach((p) => { const k = catTop(p.categoria_id) || '-'; m[k] = (m[k] || 0) + Number(p.importo); });
  return Object.entries(m).map(([id, v]) => ({ c: byId(S.cat, id) || { nome: 'Senza categoria', tipo: 'uscita' }, id, v })).sort((a, b) => b.v - a.v);
}
function legenda(righe, tot, prev = {}) {
  return `<div class="list">${righe.map((r) => {
    const st = catStile(r.c), d = prev[r.id] ? pctTxt(r.v, prev[r.id]) : null;
    return `<a class="item" style="padding:.55rem 0" href="#/movimenti/${r.id === '-' ? 'uscite' : r.id}">${catIco(r.c, 2.1)}
      <span class="grow"><span class="bold">${esc(r.c.nome)}</span><br><span class="tiny muted">${Math.round((r.v / (tot || 1)) * 100)}%${d != null && Math.abs(d) >= 5 ? ` · <span class="${d > 0 ? 'warn' : 'ok'} bold">${d > 0 ? '+' : ''}${d}%</span>` : ''}</span></span>
      <span class="bold nowrap">${eur(r.v)}</span><span class="dot" style="background:${st.colore}"></span></a>`;
  }).join('')}</div>`;
}

V.anno = async () => {
  const seg = `<div class="seg" style="margin:.4rem 0 1rem"><button class="${S.grafModo === 'mese' ? 'on' : ''}" onclick="S.grafModo='mese';render()">Mese</button><button class="${S.grafModo === 'anno' ? 'on' : ''}" onclick="S.grafModo='anno';render()">Anno</button></div>`;
  const corpo = S.grafModo === 'anno' ? await grafAnno() : await grafMese();
  return `${casaHeader(`<button class="icon-btn" style="margin-right:-.6rem" onclick="A.condividi()" aria-label="Condividi il riepilogo">${icon('share')}</button>`)}<h1>Grafici</h1>${seg}${corpo}`;
};

async function grafMese() {
  const da = S.mese, a = monthEnd(S.mese), t = today(), isNow = da === monthStart(t);
  const prevDa = monthStart(addMonths(da, -1));
  const giorno = isNow ? +t.slice(8, 10) : 31;
  const prevPari = iso(new Date(+prevDa.slice(0, 4), +prevDa.slice(5, 7) - 1, Math.min(giorno, +monthEnd(prevDa).slice(8, 10))));
  const [mov, prev, scad] = await Promise.all([
    movimentiPeriodo(da, a), movimentiPeriodo(prevDa, monthEnd(prevDa)),
    q(sb.from('v_scadenze').select('id,voce,data,importo_previsto,tipo').eq('casa_id', S.casaId).gte('data', da).lte('data', a).is('pagamento_id', null).neq('stato', 'saltata')),
  ]);
  const usc = mov.filter((p) => p.tipo === 'uscita'), totU = sum(usc, (p) => p.importo);
  const prevU = prev.filter((p) => p.tipo === 'uscita'), totPrevPari = sum(prevU.filter((p) => p.data <= prevPari), (p) => p.importo);
  const righe = perCategoria(usc);
  const prevCat = Object.fromEntries(perCategoria(prevU).map((r) => [r.id, r.v]));
  const d = pctTxt(totU, totPrevPari), pn = MESI[+prevDa.slice(5, 7) - 1];
  S.tmp.graf = { mov, scad, righe, totU, totE: sum(mov.filter((p) => p.tipo === 'entrata'), (p) => p.importo) };

  /* calendario */
  const primo = new Date(da + 'T12:00:00'), off = (primo.getDay() + 6) % 7, nG = +a.slice(8, 10);
  const perG = {}; usc.forEach((p) => (perG[p.data] = (perG[p.data] || 0) + Number(p.importo)));
  const scG = {}; scad.forEach((s) => (scG[s.data] = (scG[s.data] || 0) + 1));
  const maxG = Math.max(1, ...Object.values(perG));
  const celle = [];
  for (let i = 0; i < off; i++) celle.push('<span></span>');
  for (let g = 1; g <= nG; g++) {
    const ds = da.slice(0, 8) + String(g).padStart(2, '0'), v = perG[ds] || 0, alpha = v ? 0.18 + 0.62 * (v / maxG) : 0;
    celle.push(`<button class="cal-d ${ds === t ? 'oggi' : ''}" style="${v ? `background:rgba(31,111,106,${alpha.toFixed(2)});${alpha > 0.5 ? 'color:#fff' : ''}` : ''}" onclick="A.giorno('${ds}')">
      <span>${g}</span>${v ? `<small>${v >= 1000 ? Math.round(v / 100) / 10 + 'k' : Math.round(v)}</small>` : ''}${scG[ds] ? '<i></i>' : ''}</button>`);
  }

  return `${meseNav()}
  <div class="stack-l">
    <div class="card pad stack" style="align-items:center">
      ${righe.length ? ciambella(righe.map((r) => ({ v: r.v, colore: catStile(r.c).colore })), eur(totU), 'uscite del mese') : '<div class="empty">Nessuna spesa in questo mese</div>'}
      ${righe.length ? `<div style="width:100%">${legenda(righe, totU, prevCat)}</div>` : ''}
    </div>
    <div class="card pad stack">
      <div class="between"><span class="h2s">Rispetto a ${pn}</span>${d != null ? `<span class="bold ${d > 0 ? 'warn' : 'ok'}" style="font-size:1.35rem">${d > 0 ? '+' : ''}${d}%</span>` : ''}</div>
      ${(() => { const mx = Math.max(totU, totPrevPari, 1); return `
        <div class="cmp"><span class="small">${cap(MESI[+da.slice(5, 7) - 1])}</span><div class="bar thick"><div style="width:${(totU / mx) * 100}%"></div></div><b class="small nowrap">${eur(totU)}</b></div>
        <div class="cmp"><span class="small">${cap(pn)}</span><div class="bar thick"><div style="width:${(totPrevPari / mx) * 100}%;background:var(--accent-light)"></div></div><b class="small nowrap">${eur(totPrevPari)}</b></div>`; })()}
      <div class="tiny muted">${isNow ? `Confronto fino al giorno ${giorno} di entrambi i mesi.` : 'Mesi interi.'}</div></div>
    <div class="card pad stack">
      <div class="between"><span class="h2s">Calendario</span><span class="tiny muted">● scadenze da pagare</span></div>
      <div class="cal">${['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((x) => `<b>${x}</b>`).join('')}${celle.join('')}</div>
      <div class="tiny muted">Più il giorno è scuro, più hai speso. Toccalo per vedere i dettagli.</div></div>
    <div class="grid2"><a class="btn" href="#/budget">🎯 Budget</a><a class="btn" href="#/consumi">⚡ Consumi</a></div>
    <button class="btn primary" onclick="A.condividi()">${icon('share', 18)}Condividi il riepilogo</button>
  </div>`;
}
A.giorno = (d) => {
  const { mov, scad } = S.tmp.graf;
  const m = mov.filter((p) => p.data === d), s = scad.filter((x) => x.data === d);
  sheet(`<h2>${nomeGiorno(d)}</h2>
    ${m.length ? `<div class="card list">${m.map(rigaMov).join('')}</div>` : '<div class="small muted">Nessun movimento.</div>'}
    ${s.length ? `<span class="h2s">Da pagare</span><div class="card list">${s.map((x) => `<a class="item" href="#/paga/${x.id}" onclick="closeSheet()"><span class="grow">${esc(x.voce)}</span><b>${eur(x.importo_previsto)}</b></a>`).join('')}</div>` : ''}
    <button class="btn fill" onclick="closeSheet();A.tasti(null);S.tmp.k.data='${d}';kDisegna()">+ Spesa in questo giorno</button>
    <button class="btn ghost" onclick="closeSheet()">Chiudi</button>`);
};

async function grafAnno() {
  const y = S.anno, t = today();
  const [cur, prev, voci, spreco] = await Promise.all([
    datiPeriodo(`${y}-01-01`, `${y}-12-31`), datiPeriodo(`${y - 1}-01-01`, `${y - 1}-12-31`),
    q(sb.from('voci').select('*').eq('casa_id', S.casaId).eq('stato', 'attiva')),
    q(sb.from('movimenti_cambusa').select('valore').eq('casa_id', S.casaId).eq('esito', 'buttato').gte('il', `${y}-01-01`).lte('il', `${y}-12-31T23:59:59`)),
  ]);
  const topNome = (n) => { const c = S.cat.find((x) => x.nome === n); return c ? catMadre(c.id).nome : n; };
  const flussi = (d) => [
    ...d.scad.map((s) => ({ data: s.data, imp: impScad(s), cat: topNome(s.categoria), tipo: s.tipo, pagato: !!s.pagamento_id })),
    ...d.extra.map((p) => ({ data: p.data, imp: Number(p.importo), cat: catMadre(p.categoria_id)?.nome || 'Senza categoria', catId: p.categoria_id, tipo: p.tipo, pagato: true })),
  ];
  const F = flussi(cur), FP = flussi(prev);
  const U = F.filter((x) => x.tipo === 'uscita'), E = F.filter((x) => x.tipo === 'entrata'), P = FP.filter((x) => x.tipo === 'uscita');
  const tot = sum(U, (x) => x.imp), totE = sum(E, (x) => x.imp), totPrev = sum(P, (x) => x.imp);
  const mesi = Array.from({ length: 12 }, (_, i) => {
    const mm = String(i + 1).padStart(2, '0'), f = (arr) => sum(arr.filter((x) => x.data.slice(5, 7) === mm), (x) => x.imp);
    return { u: f(U), e: f(E), fut: `${y}-${mm}` > t.slice(0, 7) };
  });
  const max = Math.max(1, ...mesi.map((m) => Math.max(m.u, m.e)));
  const perCat = {}; U.forEach((x) => (perCat[x.cat || 'Senza categoria'] = (perCat[x.cat || 'Senza categoria'] || 0) + x.imp));
  const perCatP = {}; P.forEach((x) => (perCatP[x.cat || 'Senza categoria'] = (perCatP[x.cat || 'Senza categoria'] || 0) + x.imp));
  const righe = Object.entries(perCat).sort((a, b) => b[1] - a[1]).map(([nome, v]) => { const c = S.cat.find((x) => x.nome === nome) || { nome, tipo: 'uscita' }; return { c, id: c.id || '-', v }; });
  const prevById = Object.fromEntries(righe.map((r) => [r.id, perCatP[r.c.nome]]));
  const varTot = pctTxt(tot, totPrev);

  /* consigli */
  const tips = [];
  const annuali = voci.filter((v) => v.tipo === 'uscita' && ['annuale', 'semestrale', 'quadrimestrale', 'trimestrale'].includes(v.frequenza));
  const accant = sum(annuali, (v) => v.importo_stimato * FREQ_N[v.frequenza]) / 12;
  if (accant > 0) tips.push(['g', `Metti da parte ${eur(Math.ceil(accant))} al mese`, `Copre ${annuali.slice(0, 3).map((v) => v.nome).join(', ')}${annuali.length > 3 ? ' e altre' : ''} senza sorprese.`]);
  voci.filter((v) => v.fine_contratto && daysBetween(t, v.fine_contratto) >= 0 && daysBetween(t, v.fine_contratto) <= 90)
    .forEach((v) => tips.push(['w', `${v.nome}: contratto in scadenza il ${fmtD(v.fine_contratto)}`, 'È il momento di confrontare le offerte.']));
  Object.entries(perCat).forEach(([c, v]) => { const p = perCatP[c]; if (p > 100) { const d = Math.round(((v - p) / p) * 100); if (d >= 15) tips.push(['w', `${c}: +${d}% sull'anno prima`, 'Controlla nei consumi se è aumentato il prezzo o l\'uso.']); } });
  const sp = sum(spreco, (s) => s.valore);
  if (sp > 0) tips.push(['w', `Cibo buttato: ${eur(sp)}`, 'Il valore dei prodotti segnati come «Buttato» quest\'anno.']);

  return `<div class="mnav"><button class="icon-btn" onclick="A.anno(-1)" aria-label="Anno precedente">${icon('back', 20)}</button><span class="bold">${y}</span><button class="icon-btn" onclick="A.anno(1)" aria-label="Anno successivo">${icon('next', 20)}</button></div>
  <div class="stack-l">
    <div class="card pad stack">
      <div class="between"><span class="h2s">Flusso di cassa</span>${varTot != null ? `<span class="small bold ${varTot > 0 ? 'warn' : 'ok'}">spese ${varTot > 0 ? '+' : ''}${varTot}% sul ${y - 1}</span>` : ''}</div>
      <div class="grid3"><div><div class="tiny muted">Entrate</div><b class="pos">${eur(totE)}</b></div><div><div class="tiny muted">Uscite</div><b>${eur(tot)}</b></div><div><div class="tiny muted">Saldo</div><b class="${totE - tot >= 0 ? 'pos' : 'danger'}">${eur(totE - tot)}</b></div></div>
      <div class="chart2" role="img" aria-label="Entrate e uscite mese per mese">${mesi.map((m) => `<div class="${m.fut ? 'fut' : ''}"><span class="e" style="height:${Math.round((m.e / max) * 100)}%" title="Entrate ${eur(m.e)}"></span><span class="u" style="height:${Math.round((m.u / max) * 100)}%" title="Uscite ${eur(m.u)}"></span></div>`).join('')}</div>
      <div class="chart-l">${MESI3.map((m) => `<span>${m[0].toUpperCase()}</span>`).join('')}</div>
      <div class="row tiny muted" style="gap:1rem"><span><span class="dot" style="background:var(--pos)"></span> entrate</span><span><span class="dot" style="background:#E8845C"></span> uscite</span><span>chiari = previsti</span></div></div>
    <div class="card pad stack" style="align-items:center">
      ${righe.length ? ciambella(righe.map((r) => ({ v: r.v, colore: catStile(r.c).colore })), eur(tot), 'spese ' + y) : '<div class="empty">Nessuna spesa</div>'}
      ${righe.length ? `<div style="width:100%">${legenda(righe, tot, prevById)}</div>` : ''}</div>
    ${tips.length ? `<div class="stack"><h2>Dove risparmiare</h2>${tips.map(([k, a, b]) => `<div class="note ${k}"><div class="bold small">${esc(a)}</div><div class="small">${esc(b)}</div></div>`).join('')}</div>` : ''}
    <div class="grid2"><a class="btn" href="#/budget">🎯 Budget</a><a class="btn" href="#/consumi">⚡ Consumi</a></div>
    <button class="btn ghost" onclick="A.esportaExcel(${y})">${icon('down', 18)}Esporta l'anno in Excel</button>
  </div>`;
}

/* ---------------- condividi il riepilogo come immagine ---------------- */
A.condividi = async () => {
  const da = S.mese, a = monthEnd(S.mese);
  const mov = await movimentiPeriodo(da, a);
  const usc = mov.filter((p) => p.tipo === 'uscita'), totU = sum(usc, (p) => p.importo), totE = sum(mov.filter((p) => p.tipo === 'entrata'), (p) => p.importo);
  const righe = perCategoria(usc).slice(0, 7);
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), F = 'Inter, system-ui, -apple-system, sans-serif';
  g.fillStyle = '#F6F5F1'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#1F6F6A'; roundRect(g, 60, 60, W - 120, 380, 40); g.fill();
  g.fillStyle = '#fff'; g.font = `600 40px ${F}`; g.fillText(`${S.casaNome} · ${cap(MESI[+da.slice(5, 7) - 1])} ${da.slice(0, 4)}`, 110, 140);
  g.font = `500 34px ${F}`; g.globalAlpha = 0.85; g.fillText('Saldo del mese', 110, 215); g.globalAlpha = 1;
  g.font = `700 100px ${F}`; g.fillText(eur(totE - totU), 110, 315);
  g.font = `500 36px ${F}`; g.fillText(`Entrate ${eur(totE)}`, 110, 395); g.fillText(`Uscite ${eur(totU)}`, 600, 395);
  /* ciambella */
  let ang = -Math.PI / 2; const cx = 300, cy = 760, r = 190;
  g.lineWidth = 70;
  if (!righe.length) { g.strokeStyle = '#E8E5DE'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
  righe.forEach((x) => { const l = (x.v / (totU || 1)) * Math.PI * 2; g.strokeStyle = catStile(x.c).colore; g.beginPath(); g.arc(cx, cy, r, ang, ang + l - 0.02); g.stroke(); ang += l; });
  g.fillStyle = '#1C1B19'; g.textAlign = 'center'; g.font = `700 44px ${F}`; g.fillText(eur(totU), cx, cy + 10); g.font = `500 28px ${F}`; g.fillStyle = '#5E5B55'; g.fillText('uscite', cx, cy + 52); g.textAlign = 'left';
  righe.forEach((x, i) => {
    const yy = 560 + i * 62;
    g.fillStyle = catStile(x.c).colore; g.beginPath(); g.arc(590, yy - 12, 14, 0, 7); g.fill();
    g.fillStyle = '#1C1B19'; g.font = `500 32px ${F}`; g.fillText(x.c.nome.slice(0, 16), 620, yy);
    g.textAlign = 'right'; g.font = `700 32px ${F}`; g.fillText(eur(x.v), W - 70, yy); g.textAlign = 'left';
  });
  g.fillStyle = '#5E5B55'; g.font = `500 28px ${F}`; g.fillText('Dimora', 70, H - 70);
  const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
  const nome = `riepilogo-${da.slice(0, 7)}.png`, file = new File([blob], nome, { type: 'image/png' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Riepilogo del mese' }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = nome; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000);
  toast('Immagine scaricata');
};
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

