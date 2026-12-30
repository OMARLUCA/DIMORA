/* =====================================================================
   AVVIO, ACCESSO, NAVIGAZIONE
   ===================================================================== */
const A = {}; // azioni richiamate dai pulsanti
const V = {}; // schermate

async function boot() {
  S.mese = monthStart(today());
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'PASSWORD_RECOVERY') { S.mustSetPassword = true; render(); }
    if (ev === 'SIGNED_OUT') { S.user = null; render(); }
  });
  const { data: { session } } = await sb.auth.getSession();
  if (session) await caricaUtente(session.user);
  else render();
}

async function caricaUtente(user) {
  S.user = user;
  try {
    S.profilo = await q(sb.from('profili').select('*').eq('id', user.id).single());
    if (!S.profilo.attivo) { toast('Il tuo accesso è stato disattivato', true); await sb.auth.signOut(); return; }
    await caricaCase();
    const last = localStorage.getItem('casa-attiva-' + user.id);
    S.casaId = S.case.some((c) => c.id === last) ? last : S.case[0]?.id;
    S.ownCasaId = S.casaId;
    await caricaCasa();
  } catch (e) { render(); return; }
  if (!location.hash || /access_token|type=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + '#/mese');
  render();
}

async function caricaCase() {
  const m = await q(sb.from('membri').select('casa_id,ruolo').eq('utente_id', S.user.id));
  const ids = m.map((x) => x.casa_id);
  const ab = ids.length ? await q(sb.from('abitazioni').select('id,nome,creata_il').in('id', ids).order('creata_il')) : [];
  S.case = ab.map((a) => ({ ...a, ruolo: m.find((x) => x.casa_id === a.id)?.ruolo }));
}
async function cambiaCasa(id) {
  closeSheet();
  if (S.assistenza) return toast('Esci prima dall\'assistenza', true);
  S.casaId = id; S.ownCasaId = id; localStorage.setItem('casa-attiva-' + S.user.id, id);
  await caricaCasa(); toast('Sei in: ' + S.casaNome); render();
}
/* intestazione con il nome della casa: toccandolo si cambia casa */
function casaHeader(extra = '') {
  const multi = S.case.length > 1 || !S.assistenza;
  return `<div class="between" style="min-height:2.75rem">${S.assistenza ? `<span class="small muted">${esc(S.casaNome)}</span>`
    : `<button class="row small bold" style="background:none;border:0;padding:.5rem 0;color:var(--muted);cursor:pointer;gap:.3rem" onclick="A.sceltaCasa()" aria-label="Cambia casa">${icon('home', 16)}${esc(S.casaNome)}${multi ? ' ▾' : ''}</button>`}${extra}</div>`;
}
A.sceltaCasa = () => {
  sheet(`<h2>Le tue case</h2><div class="card list">${S.case.map((c) => `<button class="item" onclick="cambiaCasa('${c.id}')"><span class="grow ${c.id === S.casaId ? 'bold' : ''}">${esc(c.nome)}</span>${c.id === S.casaId ? `<span class="ok">${icon('check', 18)}</span>` : ''}</button>`).join('')}</div>
    <button class="btn fill" onclick="A.nuovaCasa()">+ Aggiungi una casa</button><a class="btn ghost" href="#/case" onclick="closeSheet()">Gestisci le case</a>`);
};
A.nuovaCasa = async () => {
  closeSheet();
  if (S.assistenza) return toast('Esci prima dall\'assistenza', true);
  const nome = await askSheet('Nuova casa', { label: 'Nome', placeholder: 'Es. Casa al mare' });
  if (!nome) return;
  const id = await q(sb.rpc('crea_casa', { p_nome: nome }));
  await caricaCase(); await cambiaCasa(id); go('mese');
};
async function caricaCasa() {
  const id = S.casaId;
  const [imp, cat, met, per, posti, casa] = await Promise.all([
    q(sb.from('impostazioni').select('*').eq('casa_id', id).single()),
    q(sb.from('categorie').select('*').eq('casa_id', id).order('ordine').order('nome')),
    q(sb.from('metodi_pagamento').select('*').eq('casa_id', id).order('ordine').order('nome')),
    q(sb.from('persone').select('*').eq('casa_id', id).order('ordine').order('nome')),
    q(sb.from('posti').select('*').eq('casa_id', id).order('ordine').order('nome')),
    q(sb.from('abitazioni').select('nome').eq('id', id).single()),
  ]);
  Object.assign(S, { imp, cat, met, per, posti, casaNome: casa.nome });
  applicaAspetto();
}
function applicaAspetto() {
  const h = document.documentElement;
  h.dataset.text = S.imp?.dimensione_testo || 'normale';
  h.dataset.theme = S.imp?.tema || 'auto';
}
const modulo = (k) => S.imp?.moduli?.[k] !== false;

/* ---------------- router ---------------- */
const NAV_VIEWS = ['mese', 'movimenti', 'anno', 'cambusa', 'spesa', 'detrazioni'];
let renderN = 0;
async function render() {
  const app = $('#app');
  closeSheet();
  if (/access_token=/.test(location.hash)) return; // l'accesso dal link email è in corso
  if (!S.user) { $('#nav').innerHTML = ''; app.className = 'nonav'; app.innerHTML = vLogin(); $('#banner').innerHTML = ''; nascondiSplash(); return; }
  if (S.mustSetPassword) { $('#nav').innerHTML = ''; app.className = 'nonav'; app.innerHTML = vPassword(); nascondiSplash(); return; }
  const [name, ...args] = (location.hash.replace(/^#\/?/, '') || 'mese').split('/');
  const view = V[name] || V.mese;
  const isTop = NAV_VIEWS.includes(name);
  app.className = isTop ? '' : 'nonav';
  disegnaNav(isTop ? name : null);
  disegnaBanner();
  const n = ++renderN;
  /* stessa pagina ridisegnata (dopo un salvataggio): niente "Carico…", niente salto in cima */
  const chiave = location.hash, stessa = chiave === S.ultimaPagina;
  S.ultimaPagina = chiave;
  const y = window.scrollY;
  const tSpin = stessa ? null : setTimeout(() => n === renderN && (app.innerHTML = '<div class="spin">Carico…</div>'), 150);
  S.tmp.after = null;
  try {
    const html = await view(...args.map(decodeURIComponent));
    clearTimeout(tSpin);
    if (n !== renderN) return;
    if (html != null) app.innerHTML = stessa ? html : `<div class="view">${html}</div>`;
    nascondiSplash();
    window.scrollTo(0, stessa ? y : 0);
    S.tmp.after && (S.tmp.after(), (S.tmp.after = null));
  } catch (e) {
    console.error(e);
    if (n === renderN) app.innerHTML = `<div class="empty">Qualcosa non ha funzionato.<br><span class="small">${esc(traduciErrore(e))}</span><br><br><button class="btn" onclick="render()">Riprova</button></div>`;
  }
}
function go(path) { if (location.hash === '#/' + path) render(); else location.hash = '#/' + path; }
window.addEventListener('hashchange', render);

function disegnaNav(active) {
  const nav = $('#nav');
  if (!active) { nav.innerHTML = ''; return; }
  const tabs = [
    modulo('bilancio') && ['mese', 'Home', 'home'], modulo('bilancio') && ['movimenti', 'Movimenti', 'list'], modulo('bilancio') && ['anno', 'Grafici', 'pie'],
    modulo('cambusa') && ['cambusa', 'Cambusa', 'box'], modulo('spesa') && ['spesa', 'Spesa', 'cart'],
    modulo('detrazioni') && ['detrazioni', 'Detrazioni', 'receipt'],
  ].filter(Boolean).slice(0, 5);
  nav.innerHTML = `<div class="in">${tabs.map(([k, l, i]) => `<a href="#/${k}" class="${k === active ? 'on' : ''}">${icon(i)}${l}</a>`).join('')}</div>`;
}
function disegnaBanner() {
  const b = $('#banner');
  if (S.assistenza) {
    b.innerHTML = `<div class="banner"><span>Assistenza · ${esc(S.assistenza.nome)} · ${S.assistenza.modalita === 'lettura' ? 'sola lettura' : 'modifica'}</span><button class="btn sm dark" onclick="A.esciAssistenza()">Esci</button></div>`;
  } else if (!navigator.onLine) {
    b.innerHTML = `<div class="banner" style="background:var(--soft);color:var(--muted)">${icon('wifi', 16)} Senza connessione</div>`;
  } else b.innerHTML = '';
}
window.addEventListener('online', () => { disegnaBanner(); syncSpesa(); });
window.addEventListener('offline', disegnaBanner);

/* schermata di avvio: resta almeno un attimo, poi sfuma */
const T0 = Date.now();
function nascondiSplash() {
  const s = document.getElementById('splash'); if (!s || s.dataset.via) return;
  s.dataset.via = '1';
  setTimeout(() => { s.style.opacity = '0'; setTimeout(() => s.remove(), 500); }, Math.max(0, 1300 - (Date.now() - T0)));
}
setTimeout(nascondiSplash, 8000);

/* ---------------- accesso ---------------- */
function vLogin() {
  return `<div class="stack-l" style="padding-top:12vh">
    <img src="icon-192.png" alt="" width="88" height="88" style="border-radius:20px">
    <div><h1 style="font-size:2rem">Dimora</h1><div class="muted">Conti, cambusa e spesa in un posto solo</div></div>
    <label class="f">Email<input id="l-email" class="inp" type="email" autocomplete="username" placeholder="nome@email.it"></label>
    <label class="f">Password<input id="l-pass" class="inp" type="password" autocomplete="current-password" onkeydown="if(event.key==='Enter')A.login()"></label>
    <button class="btn primary" onclick="A.login()">Entra</button>
    <button class="btn ghost" style="border:0" onclick="A.recupera()">Password dimenticata?</button>
    <div class="tiny muted" style="text-align:center">Si entra solo con un invito dell'amministratore.<br>Ogni utente vede solo i dati della sua casa.</div>
    <div class="firma"><img src="${LOGO_GL}" alt="Genius Lab"></div>
  </div>`;
}
A.login = async () => {
  const email = val('l-email'), password = $('#l-pass').value;
  if (!email || !password) return toast('Inserisci email e password', true);
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return toast(/Invalid login/i.test(error.message) ? 'Email o password errate' : traduciErrore(error), true);
  await caricaUtente(data.user);
};
A.recupera = async () => {
  const email = val('l-email') || await askSheet('Recupera la password', { label: 'La tua email', type: 'email' });
  if (!email) return;
  await q(sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname + '?pw=1' }));
  toast('Ti ho mandato una email per scegliere una nuova password');
};
function vPassword() {
  return `<div class="stack-l" style="padding-top:10vh">
    <h1>Scegli la tua password</h1><div class="muted">Almeno 8 caratteri. La userai per entrare nell'app.</div>
    <label class="f">Nuova password<input id="p1" class="inp" type="password" autocomplete="new-password"></label>
    <label class="f">Ripeti la password<input id="p2" class="inp" type="password" autocomplete="new-password"></label>
    <button class="btn primary" onclick="A.salvaPassword()">Salva e continua</button></div>`;
}
A.salvaPassword = async () => {
  const p1 = $('#p1').value, p2 = $('#p2').value;
  if (p1.length < 8) return toast('Almeno 8 caratteri', true);
  if (p1 !== p2) return toast('Le due password non coincidono', true);
  const { data, error } = await sb.auth.updateUser({ password: p1 });
  if (error) return toast(traduciErrore(error), true);
  S.mustSetPassword = false; toast('Password salvata');
  history.replaceState(null, '', location.pathname);
  await caricaUtente(data.user);
};
A.esci = async () => { await sb.auth.signOut(); S.user = null; S.assistenza = null; history.replaceState(null, '', location.pathname); render(); };

/* ---------------- assistenza (amministratore) ---------------- */
A.apriAssistenza = async (casaId, modalita, nome) => {
  const motivo = await askSheet(modalita === 'lettura' ? 'Assistenza in sola lettura' : 'Assistenza con modifica', { label: 'Motivo (resta nel registro, lo vede anche l\'utente)', placeholder: 'Es. controllo importo gas' });
  if (motivo === null) return;
  const id = await q(sb.rpc('apri_assistenza', { p_casa: casaId, p_modalita: modalita, p_motivo: motivo || null }));
  S.assistenza = { id, modalita, nome }; S.casaId = casaId;
  await caricaCasa(); go('mese');
};
A.esciAssistenza = async () => {
  try { await q(sb.rpc('chiudi_assistenza', { p_id: S.assistenza.id })); } catch (e) { /* */ }
  S.assistenza = null; S.casaId = S.ownCasaId || S.case[0]?.id;
  await caricaCasa(); go('admin');
};

