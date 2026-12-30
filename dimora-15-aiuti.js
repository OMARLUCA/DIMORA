/* =====================================================================
   AIUTI IN CASA: babysitter, collaboratori domestici.
   Giornate lavorate, raggruppate per giorno / settimana / mese,
   segnate come pagate quando le paghi davvero.
   ===================================================================== */

const giornoLungo = (d) => { const dt = new Date(d + 'T12:00:00'); return cap(`${GIORNI[dt.getDay()]} ${dt.getDate()} ${MESI[dt.getMonth()]}`); };
const RUOLI = [['Babysitter', '🍼', 'Famiglia'], ['Collaboratore domestico', '🧹', 'Casa']];
const FREQ_TXT = { giorno: 'ogni giorno', settimana: 'ogni settimana', mese: 'ogni mese' };
const ruoloIco = (r) => (RUOLI.find((x) => x[0] === r) || [0, '👥'])[1];
const tariffaTxt = (c) => `${eur(c.tariffa)} ${c.tipo_paga === 'ora' ? "all'ora" : 'a giornata'}`;
const lunedi = (d) => { const dt = new Date(d + 'T12:00:00'); return addDays(d, -((dt.getDay() + 6) % 7)); };
const periodo = (d, f) => (f === 'giorno' ? d : f === 'settimana' ? lunedi(d) : d.slice(0, 7) + '-01');
function nomePeriodo(k, f) {
  if (f === 'giorno') return giornoLungo(k);
  if (f === 'mese') return `${cap(MESI[+k.slice(5, 7) - 1])} ${k.slice(0, 4)}`;
  const fine = addDays(k, 6), a = new Date(k + 'T12:00:00'), b = new Date(fine + 'T12:00:00');
  return `Settimana ${a.getDate()}${a.getMonth() !== b.getMonth() ? ' ' + MESI[a.getMonth()] : ''}–${b.getDate()} ${MESI[b.getMonth()]}`;
}
/* periodo già chiuso (la settimana o il mese sono finiti) */
const periodoChiuso = (k, f) => (f === 'giorno' ? k <= today() : f === 'settimana' ? addDays(k, 6) < today() : monthEnd(k) < today());

/* avvisi per la campanella: giornate di periodi chiusi ancora da pagare */
async function avvisiCollab() {
  try {
    const [cs, gs] = await Promise.all([
      q(sb.from('collaboratori').select('*').eq('casa_id', S.casaId).eq('attivo', true)),
      q(sb.from('v_giornate').select('collaboratore_id,data,importo').eq('casa_id', S.casaId).eq('pagata', false)),
    ]);
    return cs.map((c) => {
      const g = gs.filter((x) => x.collaboratore_id === c.id && periodoChiuso(periodo(x.data, c.frequenza), c.frequenza));
      return g.length ? `<a href="#/collab/${c.id}" style="color:inherit">${esc(c.ruolo)} ${esc(c.nome)}: ${eur(sum(g, (x) => x.importo))} da pagare (${g.length} ${g.length === 1 ? 'giornata' : 'giornate'})</a>` : null;
    }).filter(Boolean);
  } catch (e) { return []; }
}

/* ---------------- elenco ---------------- */
V.collaboratori = async () => {
  const [cs, gs] = await Promise.all([
    q(sb.from('collaboratori').select('*').eq('casa_id', S.casaId).order('attivo', { ascending: false }).order('nome')),
    q(sb.from('v_giornate').select('collaboratore_id,importo,pagata').eq('casa_id', S.casaId).eq('pagata', false)),
  ]);
  const card = (c) => {
    const g = gs.filter((x) => x.collaboratore_id === c.id), tot = sum(g, (x) => x.importo);
    return `<a class="card pad row" style="gap:.9rem;color:inherit;text-decoration:none;${c.attivo ? '' : 'opacity:.55'}" href="#/collab/${c.id}">
      <span class="cic" style="width:3.2rem;height:3.2rem">${i3d(ruoloIco(c.ruolo), 2.1)}</span>
      <span class="grow"><b>${esc(c.nome)}</b><br><span class="small muted">${esc(c.ruolo)} · ${tariffaTxt(c)}</span></span>
      <span style="text-align:right">${tot ? `<b class="c-ko">${eur(tot)}</b><br><span class="tiny c-ko bold">da pagare</span>` : '<span class="tiny c-ok bold">✓ tutto pagato</span>'}</span></a>`;
  };
  return `${topbar('Aiuti in casa', 'mese', 'Babysitter, collaboratori domestici')}
  <div class="stack-l" style="margin-top:.75rem">
    ${cs.length ? cs.map(card).join('') : `<div class="card empty">${i3d('🍼', 3)}<br>Aggiungi la babysitter o il collaboratore domestico:<br>segni le giornate e le paghi quando vuoi.</div>`}
    <button class="btn primary" onclick="A.collabForm()">+ Aggiungi persona</button></div>`;
};

/* ---------------- scheda di una persona ---------------- */
/* i dati della persona: telefono e email si toccano per chiamare/scrivere, il resto si copia */
function anagrafica(c) {
  const r = (et, v, ex = '') => (v ? `<div class="between" style="gap:.8rem"><span class="small muted">${et}</span>${ex || `<button class="small bold" style="background:none;border:0;color:inherit;text-align:right;cursor:pointer" onclick="A.copia('${esc(v).replace(/'/g, '')}')">${esc(v)}</button>`}</div>` : '');
  const righe = [
    r('Telefono', c.telefono, c.telefono ? `<a class="small bold" href="tel:${esc(c.telefono).replace(/[^\d+]/g, '')}">${esc(c.telefono)}</a>` : ''),
    r('Email', c.email, c.email ? `<a class="small bold" href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''),
    r('Codice fiscale', c.codice_fiscale), r('Partita IVA', c.partita_iva),
    r('Dove vive', c.indirizzo, c.indirizzo ? `<a class="small bold" style="text-align:right" href="https://maps.apple.com/?q=${encodeURIComponent(c.indirizzo)}">${esc(c.indirizzo)}</a>` : ''),
  ].join('');
  return righe ? `<div class="card pad stack" style="gap:.5rem"><div class="between"><b>Dati di ${esc(c.nome)}</b><button class="small bold link" style="background:none;border:0" onclick="A.collabForm('${c.id}')">Modifica</button></div>${righe}</div>`
    : `<button class="btn ghost" onclick="A.collabForm('${c.id}')">+ Aggiungi codice fiscale, telefono, indirizzo</button>`;
}
A.copia = async (t) => { try { await navigator.clipboard.writeText(t); toast('Copiato'); } catch (e) { toast(t); } };
V.collab = async (id) => {
  const c = (await q(sb.from('collaboratori').select('*').eq('id', id)))[0];
  if (!c) return go('collaboratori');
  S.tmp.collab = c;
  if (!S.collMese) S.collMese = monthStart(today());
  const da = S.collMese, a = monthEnd(da), anno = today().slice(0, 4);
  const [gs, pagAnno] = await Promise.all([
    q(sb.from('v_giornate').select('*').eq('collaboratore_id', id).order('data', { ascending: false }).limit(400)),
    q(sb.from('v_giornate').select('importo').eq('collaboratore_id', id).eq('pagata', true).gte('data', anno + '-01-01')),
  ]);
  S.tmp.giornate = gs;
  const daPag = gs.filter((g) => !g.pagata), totDa = sum(daPag, (g) => g.importo);

  /* calendario del mese */
  const perG = Object.fromEntries(gs.filter((g) => g.data >= da && g.data <= a).map((g) => [g.data, g]));
  const off = (new Date(da + 'T12:00:00').getDay() + 6) % 7, nG = +a.slice(8, 10), t = today();
  const celle = Array.from({ length: off }, () => '<span></span>');
  for (let i = 1; i <= nG; i++) {
    const ds = da.slice(0, 8) + String(i).padStart(2, '0'), g = perG[ds];
    celle.push(`<button class="cal-d ${ds === t ? 'oggi' : ''} ${g ? (g.pagata ? 'g-pag' : 'g-da') : ''}" onclick="A.giornata('${ds}')" aria-label="${fmtD(ds)}${g ? (g.pagata ? ', pagata' : ', da pagare') : ''}">
      <span>${i}</span>${g ? `<small>${c.tipo_paga === 'ora' && g.ore ? n2(g.ore) + 'h' : Math.round(g.importo) + '€'}</small>` : ''}</button>`);
  }

  /* gruppi: periodo + pagamento */
  const gruppi = {};
  gs.forEach((g) => { const k = periodo(g.data, c.frequenza) + '|' + (g.pagata ? g.pagamento_id : 'da'); (gruppi[k] ||= []).push(g); });
  const lista = Object.entries(gruppi).sort((x, y) => (x[1][0].pagata - y[1][0].pagata) || (x[0] < y[0] ? 1 : -1)).slice(0, 24);
  const blocco = ([k, arr]) => {
    const [per, pag] = k.split('|'), pagata = pag !== 'da', tot = sum(arr, (g) => g.importo), ore = sum(arr, (g) => g.ore || 0);
    const chiuso = periodoChiuso(per, c.frequenza);
    return `<div class="card pad stack gruppo ${pagata ? 'gr-ok' : 'gr-ko'}" style="gap:.55rem">
      <div class="between"><b>${nomePeriodo(per, c.frequenza)}</b>${pagata ? '<span class="tag gg">✓ Pagato</span>' : `<span class="tag rr">Da pagare${chiuso ? '' : ' · in corso'}</span>`}</div>
      <div class="list">${arr.slice().sort((x, y) => (x.data < y.data ? -1 : 1)).map((g) => swipe(`<button class="item" style="width:100%;background:none;border:0;text-align:left;color:inherit;cursor:pointer;padding:.45rem 0" onclick="A.giornata('${g.data}')">
          <span class="grow">${giornoLungo((g.data))}${g.note ? `<br><span class="tiny muted">${esc(g.note)}</span>` : ''}</span>
          ${g.ore ? `<span class="small muted">${n2(g.ore)} ore</span>` : ''}<b class="nowrap ${g.pagata ? 'c-ok' : 'c-ko'}" style="min-width:5rem;text-align:right">${eur(g.importo)}</b></button>`,
          g.pagata ? [] : [['Elimina', 'rosso', `A.giornataElimina('${g.id}')`]])).join('')}</div>
      <div class="between" style="border-top:1px solid var(--line2);padding-top:.55rem">
        <span class="small muted">${arr.length} ${arr.length === 1 ? 'giornata' : 'giornate'}${ore ? ` · ${n2(ore)} ore` : ''}</span><b style="font-size:1.15rem">${eur(tot)}</b></div>
      ${pagata ? `<div class="between small"><span class="ok bold">✓ Pagato il ${fmtD(arr[0].pagata_il)}${arr[0].pagata_con ? ' · ' + esc(metName(arr[0].pagata_con)) : ''}</span>
          <button class="btn sm ghost" onclick="A.collabAnnullaPag('${pag}')">Annulla</button></div>`
        : `<button class="btn fill" onclick="A.collabPaga('${per}')">Segna come pagato · ${eur(tot)}</button>`}
      <button class="btn sm ghost" onclick="A.collabRiepilogo('${k}')">${icon('share', 16)}Invia il riepilogo</button>
    </div>`;
  };

  return `${topbar(c.nome, 'collaboratori', `${esc(c.ruolo)} · ${tariffaTxt(c)} · paga ${FREQ_TXT[c.frequenza]}`)}
  <div class="stack-l" style="margin-top:.75rem">
    <div class="grid2">
      <div class="card pad"><div class="tiny muted">Da pagare</div><div class="bold ${totDa ? 'c-ko' : 'c-ok'}" style="font-size:1.35rem">${eur(totDa)}</div><div class="tiny muted">${daPag.length} ${daPag.length === 1 ? 'giornata' : 'giornate'}</div></div>
      <div class="card pad"><div class="tiny muted">Pagato nel ${anno}</div><div class="bold c-ok" style="font-size:1.35rem">${eur(sum(pagAnno, (g) => g.importo))}</div><div class="tiny muted">${pagAnno.length} giornate</div></div></div>
    ${anagrafica(c)}
    ${perG[t] ? '' : `<button class="btn primary" onclick="A.giornata('${t}')">${icon('plus', 18)}Segna oggi</button>`}
    <div class="card pad stack">
      <div class="mnav" style="margin:0;box-shadow:none;border:0"><button class="icon-btn" onclick="S.collMese=monthStart(addMonths(S.collMese,-1));render()" aria-label="Mese precedente">${icon('back', 20)}</button>
        <span class="bold">${cap(MESI[+da.slice(5, 7) - 1])} ${da.slice(0, 4)}</span><button class="icon-btn" onclick="S.collMese=monthStart(addMonths(S.collMese,1));render()" aria-label="Mese successivo">${icon('next', 20)}</button></div>
      <div class="cal">${['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((x) => `<b>${x}</b>`).join('')}${celle.join('')}</div>
      <div class="row tiny muted" style="gap:1rem;flex-wrap:wrap"><span><span class="dot" style="background:#D64545"></span> da pagare</span><span><span class="dot" style="background:#2E9E5B"></span> pagata</span><span>tocca un giorno per segnarlo</span></div></div>
    ${lista.length ? lista.map(blocco).join('') : ''}
    <div class="grid2"><button class="btn" onclick="A.collabPdfScelta()">${icon('down', 18)}PDF conteggi</button>
      <button class="btn ghost" onclick="A.collabForm('${c.id}')">${icon('gear', 18)}Tariffa e dati</button></div>
  </div>`;
};

/* ---------------- giornata: aggiungi o modifica ---------------- */
A.giornata = (data) => {
  if (guard()) return;
  const c = S.tmp.collab, g = S.tmp.giornate.find((x) => x.data === data);
  const ora = c.tipo_paga === 'ora';
  const calc = () => { if (!ora) return; const o = num(val('gi-ore')) || 0; $('#gi-imp').value = moneyStr(Math.round(o * c.tariffa * 100) / 100); };
  S.tmp.giCalc = calc;
  S.tmp.giSalva = async () => {
    const row = { casa_id: S.casaId, collaboratore_id: c.id, data: val('gi-data') || data, ore: ora ? num(val('gi-ore')) || null : null, importo: num(val('gi-imp')) || 0, note: val('gi-note') || null };
    if (!row.importo) return toast('Scrivi l\'importo', true);
    if (g) await q(sb.from('giornate').update(row).eq('id', g.id)); else await q(sb.from('giornate').insert(row));
    closeSheet(); toast(g ? 'Giornata aggiornata' : 'Giornata segnata'); render();
  };
  if (g && g.pagata) {
    return sheet(`<h2>${giornoLungo((data))}</h2>
      <div class="note g small">Pagata il ${fmtD(g.pagata_il)}. Per cambiarla annulla prima il pagamento.</div>
      <div class="between"><span>${g.ore ? n2(g.ore) + ' ore' : 'Giornata'}</span><b>${eur(g.importo)}</b></div>${g.note ? `<div class="small muted">${esc(g.note)}</div>` : ''}
      <button class="btn ghost" onclick="closeSheet()">Chiudi</button>`);
  }
  const ore = g?.ore ?? c.ore_abituali ?? '';
  const imp = g ? g.importo : ora ? (Number(ore) || 0) * c.tariffa : c.tariffa;
  sheet(`<h2>${g ? 'Modifica giornata' : 'Segna giornata'}</h2>
    <label class="f">Giorno<input id="gi-data" class="inp" type="date" value="${data}"></label>
    <div class="grid2">${ora ? `<label class="f">Ore<input id="gi-ore" class="inp" inputmode="decimal" value="${ore === '' ? '' : n2(ore)}" oninput="S.tmp.giCalc()"></label>` : ''}
      <label class="f">Importo<input id="gi-imp" class="inp money" inputmode="decimal" value="${moneyStr(imp)}"></label></div>
    ${ora ? `<div class="tiny muted">Calcolato con ${eur(c.tariffa)} all'ora: puoi cambiarlo (es. extra, spese).</div>` : ''}
    <label class="f">Nota (facoltativa)<input id="gi-note" class="inp" value="${esc(g?.note || '')}" placeholder="Es. anche la cena, rientro tardi"></label>
    <div class="grid2">${g ? `<button class="btn ghost danger" onclick="closeSheet();A.giornataElimina('${g.id}')">Elimina</button>` : '<button class="btn ghost" onclick="closeSheet()">Annulla</button>'}
      <button class="btn fill" onclick="S.tmp.giSalva()">Salva</button></div>`);
};
A.giornataElimina = async (id) => {
  if (guard()) return;
  if (!(await confirmSheet('Eliminare la giornata?', '', 'Elimina', true))) return;
  await q(sb.from('giornate').delete().eq('id', id)); toast('Giornata eliminata'); render();
};

/* ---------------- pagamento di un gruppo ---------------- */
A.collabPaga = (per) => {
  if (guard()) return;
  const c = S.tmp.collab;
  const arr = S.tmp.giornate.filter((g) => !g.pagata && periodo(g.data, c.frequenza) === per).sort((x, y) => (x.data < y.data ? -1 : 1));
  S.tmp.cp = { sel: new Set(arr.map((g) => g.id)), met: c.metodo_id || null };
  const disegna = () => {
    const tot = sum(arr.filter((g) => S.tmp.cp.sel.has(g.id)), (g) => g.importo);
    $('#cp-tot').textContent = eur(tot);
    $('#cp-met').innerHTML = S.met.filter((m) => !m.archiviato).map((m) => `<button class="chip ${m.id === S.tmp.cp.met ? 'on' : ''}" onclick="S.tmp.cp.met=S.tmp.cp.met==='${m.id}'?null:'${m.id}';S.tmp.cpDis()">${esc(m.nome)}</button>`).join('');
  };
  S.tmp.cpDis = disegna;
  S.tmp.cpOk = async () => {
    const ids = [...S.tmp.cp.sel];
    if (!ids.length) return toast('Scegli almeno una giornata', true);
    const pid = await q(sb.rpc('paga_giornate', { p_giornate: ids, p_data: val('cp-data') || today(), p_metodo: S.tmp.cp.met }));
    closeSheet();
    toast(`Pagato ${$('#cp-tot')?.textContent || ''}`.trim(), false, ['Annulla', () => A.collabAnnullaPag(pid, true)]);
    render();
  };
  sheet(`<h2>Paga ${esc(c.nome)}</h2><div class="small muted">${nomePeriodo(per, c.frequenza)} · togli la spunta ai giorni che non paghi adesso</div>
    <div class="card list">${arr.map((g) => `<label class="item" style="cursor:pointer"><input type="checkbox" checked style="width:1.3rem;height:1.3rem;accent-color:var(--accent)" onchange="this.checked?S.tmp.cp.sel.add('${g.id}'):S.tmp.cp.sel.delete('${g.id}');S.tmp.cpDis()">
      <span class="grow">${giornoLungo((g.data))}${g.ore ? ` <span class="small muted">· ${n2(g.ore)} ore</span>` : ''}</span><b>${eur(g.importo)}</b></label>`).join('')}</div>
    <div class="between"><span class="bold">Totale</span><b id="cp-tot" style="font-size:1.5rem"></b></div>
    <label class="f">Pagato il<input id="cp-data" class="inp" type="date" value="${today()}"></label>
    <div class="stack" style="gap:.3rem"><span class="small muted">Come</span><div class="chips" id="cp-met"></div></div>
    <div class="grid2"><button class="btn ghost" onclick="closeSheet()">Annulla</button><button class="btn fill" onclick="S.tmp.cpOk()">Segna pagato</button></div>`);
  disegna();
};
A.collabAnnullaPag = async (pid, subito = false) => {
  if (guard()) return;
  if (!subito && !(await confirmSheet('Annullare il pagamento?', 'Le giornate tornano «da pagare» e il movimento viene annullato.', 'Annulla pagamento', true))) return;
  await q(sb.from('pagamenti').update({ annullato_il: new Date().toISOString() }).eq('id', pid));
  toast('Pagamento annullato'); render();
};
/* testo da mandare alla persona: giorni, ore e totale */
A.collabRiepilogo = async (k) => {
  const c = S.tmp.collab, [per, pag] = k.split('|');
  const arr = S.tmp.giornate.filter((g) => periodo(g.data, c.frequenza) === per && (pag === 'da' ? !g.pagata : g.pagamento_id === pag && g.pagata)).sort((x, y) => (x.data < y.data ? -1 : 1));
  const righe = arr.map((g) => `• ${giornoLungo((g.data))}${g.ore ? ` – ${n2(g.ore)} ore` : ''}: ${eur(g.importo)}${g.note ? ` (${g.note})` : ''}`);
  const testo = `${nomePeriodo(per, c.frequenza)}\n${righe.join('\n')}\nTotale: ${eur(sum(arr, (g) => g.importo))}${pag !== 'da' ? `\nPagato il ${fmtD(arr[0].pagata_il)}` : ''}`;
  try { if (navigator.share) { await navigator.share({ text: testo }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(testo); toast('Riepilogo copiato: incollalo su WhatsApp'); } catch (e) { sheet(`<h2>Riepilogo</h2><textarea class="inp" rows="10">${esc(testo)}</textarea><button class="btn ghost" onclick="closeSheet()">Chiudi</button>`); }
};

/* ---------------- dati della persona ---------------- */
async function assicuraSottocategoria(madreNome, nome) {
  const m = catMadri('uscita').find((c) => c.nome === madreNome) || catMadri('uscita')[0];
  if (!m) return null;
  const f = S.cat.find((c) => c.padre_id === m.id && c.nome === nome);
  if (f) { if (f.archiviata) await q(sb.from('categorie').update({ archiviata: false }).eq('id', f.id)); return f.id; }
  try {
    const r = await q(sb.from('categorie').insert({ casa_id: S.casaId, nome, padre_id: m.id, tipo: 'uscita', ordine: 50 }).select().single());
    await caricaCasa(); return r.id;
  } catch (e) { return m.id; }
}
A.collabForm = async (id) => {
  if (guard()) return;
  const c = id ? S.tmp.collab : { ruolo: 'Babysitter', tipo_paga: 'ora', frequenza: 'settimana', tariffa: '', ore_abituali: '' };
  S.tmp.cf = { ruolo: c.ruolo, tipo: c.tipo_paga, freq: c.frequenza, met: c.metodo_id || null };
  const seg = (k, opz) => `<div class="seg" id="cf-${k}">${opz.map(([v, l]) => `<button class="${S.tmp.cf[k] === v ? 'on' : ''}" onclick="S.tmp.cf.${k}='${v}';this.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===this));${k === 'tipo' ? "$('#cf-orewrap').style.display=S.tmp.cf.tipo==='ora'?'':'none'" : ''}">${l}</button>`).join('')}</div>`;
  const altroRuolo = !RUOLI.some((r) => r[0] === c.ruolo);
  S.tmp.cfSalva = async () => {
    const nome = val('cf-nome'); if (!nome) return toast('Scrivi il nome', true);
    const ruolo = S.tmp.cf.ruolo === '_altro' ? val('cf-ruolo') || 'Aiuto in casa' : S.tmp.cf.ruolo;
    const row = { nome, ruolo, tipo_paga: S.tmp.cf.tipo, tariffa: num(val('cf-tar')) || 0, ore_abituali: S.tmp.cf.tipo === 'ora' ? num(val('cf-ore')) || null : null, frequenza: S.tmp.cf.freq, metodo_id: S.tmp.cf.met,
      codice_fiscale: val('cf-cf').trim().toUpperCase() || null, partita_iva: val('cf-piva').replace(/\s/g, '') || null, telefono: val('cf-tel').trim() || null, email: val('cf-mail').trim() || null, indirizzo: val('cf-ind').trim() || null };
    if (row.codice_fiscale && !/^[A-Z0-9]{16}$/.test(row.codice_fiscale)) return toast('Il codice fiscale deve avere 16 caratteri', true);
    if (row.partita_iva && !/^\d{11}$/.test(row.partita_iva)) return toast('La partita IVA deve avere 11 numeri', true);
    if (!id || ruolo !== c.ruolo) row.categoria_id = await assicuraSottocategoria((RUOLI.find((r) => r[0] === ruolo) || [0, 0, 'Casa'])[2], ruolo);
    if (id) await q(sb.from('collaboratori').update(row).eq('id', id));
    else { const r = await q(sb.from('collaboratori').insert({ ...row, casa_id: S.casaId }).select().single()); closeSheet(); toast('Aggiunto'); return go('collab/' + r.id); }
    closeSheet(); toast('Salvato'); render();
  };
  sheet(`<h2>${id ? 'Modifica' : 'Nuova persona'}</h2>
    <label class="f">Nome<input id="cf-nome" class="inp" value="${esc(c.nome || '')}" placeholder="Es. Giulia"></label>
    <div class="stack" style="gap:.35rem"><span class="small muted">Chi è</span>
      <div class="chips">${RUOLI.map(([r, e]) => `<button class="chip ichip ${c.ruolo === r ? 'on' : ''}" onclick="S.tmp.cf.ruolo='${r}';this.parentNode.querySelectorAll('.chip').forEach(b=>b.classList.toggle('on',b===this));$('#cf-altro').style.display='none'">${i3d(e, 1.15)}${r}</button>`).join('')}
        <button class="chip ${altroRuolo ? 'on' : ''}" onclick="S.tmp.cf.ruolo='_altro';this.parentNode.querySelectorAll('.chip').forEach(b=>b.classList.toggle('on',b===this));$('#cf-altro').style.display=''">Altro</button></div>
      <input id="cf-ruolo" class="inp" style="${altroRuolo ? '' : 'display:none'}" value="${altroRuolo ? esc(c.ruolo) : ''}" placeholder="Es. Badante, giardiniere"><span id="cf-altro" style="display:none"></span></div>
    <div class="stack" style="gap:.35rem"><span class="small muted">Come la paghi</span>${seg('tipo', [['ora', "All'ora"], ['giorno', 'A giornata']])}</div>
    <div class="grid2"><label class="f">Tariffa (€)<input id="cf-tar" class="inp" inputmode="decimal" value="${c.tariffa === '' ? '' : moneyStr(c.tariffa)}" placeholder="10"></label>
      <label class="f" id="cf-orewrap" style="${c.tipo_paga === 'ora' ? '' : 'display:none'}">Ore di solito<input id="cf-ore" class="inp" inputmode="decimal" value="${c.ore_abituali ? n2(c.ore_abituali) : ''}" placeholder="4"></label></div>
    <div class="stack" style="gap:.35rem"><span class="small muted">Ogni quanto la paghi</span>${seg('freq', [['giorno', 'Giorno'], ['settimana', 'Settimana'], ['mese', 'Mese']])}</div>
    <div class="stack" style="gap:.35rem"><span class="small muted">Di solito paghi con</span><div class="chips">${S.met.filter((m) => !m.archiviato).map((m) => `<button class="chip ${m.id === S.tmp.cf.met ? 'on' : ''}" onclick="S.tmp.cf.met=S.tmp.cf.met==='${m.id}'?null:'${m.id}';this.parentNode.querySelectorAll('.chip').forEach(b=>b.classList.toggle('on',b===this&&S.tmp.cf.met))">${esc(m.nome)}</button>`).join('')}</div></div>
    <div class="stack" style="gap:.5rem"><span class="small muted">Dati della persona (facoltativi)</span>
      <input id="cf-cf" class="inp" value="${esc(c.codice_fiscale || '')}" placeholder="Codice fiscale" autocapitalize="characters" autocomplete="off" maxlength="16">
      <input id="cf-piva" class="inp" value="${esc(c.partita_iva || '')}" placeholder="Partita IVA (se ce l'ha)" inputmode="numeric" autocomplete="off" maxlength="11">
      <input id="cf-tel" class="inp" value="${esc(c.telefono || '')}" placeholder="Telefono" inputmode="tel" autocomplete="off">
      <input id="cf-mail" class="inp" value="${esc(c.email || '')}" placeholder="Email" inputmode="email" autocomplete="off">
      <input id="cf-ind" class="inp" value="${esc(c.indirizzo || '')}" placeholder="Dove vive (via, numero, città)" autocomplete="off"></div>
    ${id ? `<label class="row" style="gap:.6rem;cursor:pointer"><input type="checkbox" ${c.attivo ? '' : 'checked'} style="width:1.3rem;height:1.3rem" onchange="q(sb.from('collaboratori').update({attivo:!this.checked}).eq('id','${id}'))"><span class="small">Non lavora più da noi (resta lo storico)</span></label>` : ''}
    <div class="grid2"><button class="btn ghost" onclick="closeSheet()">Annulla</button><button class="btn fill" onclick="S.tmp.cfSalva()">Salva</button></div>`);
};

/* ---------------- PDF con tutti i conteggi ---------------- */
A.collabPdfScelta = () => {
  const t = today(), m0 = monthStart(t), mp = monthStart(addMonths(t, -1)), y = t.slice(0, 4);
  const opz = [['Questo mese', m0, monthEnd(m0)], ['Mese scorso', mp, monthEnd(mp)], [`Tutto il ${y}`, `${y}-01-01`, `${y}-12-31`], [`Tutto il ${+y - 1}`, `${+y - 1}-01-01`, `${+y - 1}-12-31`], ['Da sempre', '2000-01-01', '2100-12-31']];
  sheet(`<h2>PDF dei conteggi</h2><div class="small muted">Quale periodo?</div>
    <div class="stack">${opz.map(([l, a, b]) => `<button class="btn" onclick="closeSheet();A.collabPdf('${a}','${b}','${l}')">${l}</button>`).join('')}</div>
    <div class="grid2"><label class="f">Dal<input id="pdf-da" class="inp" type="date" value="${m0}"></label><label class="f">Al<input id="pdf-a" class="inp" type="date" value="${t}"></label></div>
    <button class="btn fill" onclick="const a=val('pdf-da'),b=val('pdf-a');closeSheet();A.collabPdf(a,b,'Dal '+fmtD(a)+' al '+fmtD(b))">Crea il PDF di queste date</button>`);
};
A.collabPdf = async (da, a, titoloPer) => {
  const c = S.tmp.collab;
  const gs = (await q(sb.from('v_giornate').select('*').eq('collaboratore_id', c.id).gte('data', da).lte('data', a).order('data'))) || [];
  if (!gs.length) return toast('Nessuna giornata in questo periodo', true);
  toast('Preparo il PDF…');
  await loadScript(LIBS.jspdf);
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 16; let yy = 20;
  const ora = gs.some((g) => g.ore);
  const pag = () => { doc.addPage(); yy = 18; intest(); };
  const intest = () => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(90);
    doc.text('Data', M, yy); if (ora) doc.text('Ore', M + 70, yy, { align: 'right' }); doc.text('Note', M + 76, yy); doc.text('Importo', M + 140, yy, { align: 'right' }); doc.text('Stato', M + 146, yy);
    yy += 2; doc.setDrawColor(200); doc.line(M, yy, W - M, yy); yy += 5; doc.setTextColor(20); doc.setFont('helvetica', 'normal');
  };
  doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.text(`Conteggio ${c.ruolo.toLowerCase()} · ${c.nome}`, M, yy); yy += 7;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90);
  doc.text(`${titoloPer} · tariffa ${peur(c.tariffa)} ${c.tipo_paga === 'ora' ? "all'ora" : 'a giornata'}`, M, yy); yy += 6;
  const dati = [c.codice_fiscale && `Codice fiscale ${c.codice_fiscale}`, c.partita_iva && `P. IVA ${c.partita_iva}`, c.telefono && `Tel. ${c.telefono}`, c.indirizzo].filter(Boolean).join(' · ');
  if (dati) { doc.setFontSize(9); doc.text(doc.splitTextToSize(dati, W - 2 * M), M, yy); yy += 5 * Math.ceil(doc.getTextWidth(dati) / (W - 2 * M)); }
  yy += 4; doc.setTextColor(20);

  const gruppi = {};
  gs.forEach((g) => (gruppi[periodo(g.data, c.frequenza)] ||= []).push(g));
  for (const [per, arr] of Object.entries(gruppi)) {
    if (yy > 250) pag();
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(nomePeriodo(per, c.frequenza), M, yy); yy += 6;
    doc.setFontSize(9); intest();
    for (const g of arr) {
      if (yy > 278) pag();
      doc.text(giornoLungo(g.data), M, yy);
      if (ora && g.ore) doc.text(n2(g.ore), M + 70, yy, { align: 'right' });
      if (g.note) doc.text(String(g.note).slice(0, 34), M + 76, yy);
      doc.text(peur(g.importo), M + 140, yy, { align: 'right' });
      doc.setTextColor(g.pagata ? 30 : 180, g.pagata ? 120 : 90, g.pagata ? 80 : 20);
      doc.text(g.pagata ? `Pagato il ${fmtD(g.pagata_il)}` : 'Da pagare', M + 146, yy); doc.setTextColor(20);
      yy += 5.5;
    }
    const ore = sum(arr, (g) => g.ore || 0);
    doc.setFont('helvetica', 'bold');
    doc.text(`${arr.length} ${arr.length === 1 ? 'giornata' : 'giornate'}${ore ? ` · ${n2(ore)} ore` : ''}`, M, yy); doc.text(peur(sum(arr, (g) => g.importo)), M + 140, yy, { align: 'right' });
    doc.setFont('helvetica', 'normal'); yy += 9;
  }
  if (yy > 255) { doc.addPage(); yy = 20; }
  const tot = sum(gs, (g) => g.importo), pagato = sum(gs.filter((g) => g.pagata), (g) => g.importo), oreTot = sum(gs, (g) => g.ore || 0);
  doc.setDrawColor(120); doc.line(M, yy - 3, W - M, yy - 3); yy += 3;
  doc.setFontSize(11);
  [[`Giornate: ${gs.length}${oreTot ? ` · ore: ${n2(oreTot)}` : ''}`, ''], ['Totale', peur(tot)], ['Pagato', peur(pagato)], ['Da pagare', peur(tot - pagato)]].forEach(([l, v], i) => {
    doc.setFont('helvetica', i === 3 ? 'bold' : 'normal'); doc.text(l, M, yy); if (v) doc.text(v, M + 140, yy, { align: 'right' }); yy += 6.5;
  });
  const nome = `conteggio-${c.nome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${da.slice(0, 7)}.pdf`;
  const blob = doc.output('blob'), file = new File([blob], nome, { type: 'application/pdf' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  doc.save(nome);
};

