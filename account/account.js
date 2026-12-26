import { qr } from './qr.js';

const API = 'https://lfeqstrtewtsrxcbicoa.supabase.co/functions/v1/account';
const KEPT = 'synapse-session';   // in sessionStorage: gone when the tab closes
const $ = (q, from = document) => from.querySelector(q);
const $$ = (q, from = document) => [...from.querySelectorAll(q)];
const gate = $('[data-gate]'), hub = $('[data-hub]'), dialog = $('[data-dialog]');
const ORDER = ['reset', 'signin', 'signup', 'activate', 'codes'];
let token = sessionStorage.getItem(KEPT);
let setup = null, codes = [], me = null, picture = null;

class Wrong extends Error {
  constructor(message, field, status) { super(message); this.field = field; this.status = status; }
}
async function ask(action, body = {}) {
  let r, answer;
  try {
    r = await fetch(API, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
      body: JSON.stringify({ ...body, action }) });
    answer = await r.json();
  } catch { throw new Wrong('Accounts cannot be reached now. Try again in a moment.'); }
  if (r.ok) return answer;
  if (r.status === 401 && token) { leave(); throw new Wrong(answer.error); }
  throw new Wrong(answer.error, answer.field, r.status);
}
function keep(t) { token = t; sessionStorage.setItem(KEPT, t); }

/* What is on the page */

function make(tag, set = {}, ...inside) {
  const el = Object.assign(document.createElement(tag), set);
  el.append(...inside);
  return el;
}
const SVG = 'http://www.w3.org/2000/svg';
function svg(tag, set, ...inside) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(set)) el.setAttribute(k, v);
  el.append(...inside);
  return el;
}
function drawQr(box, text) {
  const m = qr(text), n = m.length + 8;
  const d = m.flatMap((row, y) => row.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('');
  box.replaceChildren(svg('svg', { viewBox: `0 0 ${n} ${n}`, 'shape-rendering': 'crispEdges' }, svg('path', { d, fill: '#0b0f0d' })));
}
const FACES = { 'wave-1': ['#06312d', '#38da96'], 'wave-2': ['#e7f5ee', '#0a7a5c'], 'wave-3': ['#14245c', '#7fa6ff'],
  'wave-4': ['#fdeedd', '#d2563f'], 'wave-5': ['#2f1b54', '#c9a4ff'], 'wave-6': ['#0b0f0d', '#e7e9ed'] };
function face(kind) {
  if (!FACES[kind]) return make('img', { src: kind, alt: '' });
  const [ground, thread] = FACES[kind], turn = Number(kind.slice(5)) * 1.1;
  const d = Array.from({ length: 13 }, (_, i) => {
    const a = (i - 6) * 5, b = a * Math.cos(turn), c = a * Math.sin(turn + 1.4);
    return `M-4 ${72 + b}C28 ${66 + c} 40 ${26 - b} 84 ${14 + a * 0.7}`;
  }).join('');
  return svg('svg', { viewBox: '0 0 80 80', 'aria-hidden': 'true' }, svg('rect', { width: 80, height: 80, fill: ground }), svg('path', { d, fill: 'none', stroke: thread, 'stroke-width': 1.1 }));
}
const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const moment = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

let shown = null;
function show(view) {
  hub.hidden = true;
  gate.hidden = false;
  const back = ORDER.indexOf(view) < ORDER.indexOf(shown);
  for (const s of $$('[data-view]')) {
    s.hidden = s.dataset.view !== view;
    s.classList.toggle('enter', !s.hidden && shown !== null);
    s.classList.toggle('back', back);
  }
  if (shown !== null) { scrollTo(0, 0); $(`[data-view=${view}] input`)?.focus({ preventScroll: true }); }
  shown = view;
}
function leave() {
  token = me = null;
  sessionStorage.removeItem(KEPT);
  if (dialog.open) dialog.close();
  show('signin');
}
// Loaded anew, so that nothing of the account is left on the page.
function gone() {
  sessionStorage.removeItem(KEPT);
  location.reload();
}
function save(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  make('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function copy(button, text) {
  const was = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch { button.textContent = 'Select it and copy'; }
  setTimeout(() => { button.textContent = was; }, 1800);
}

/* Forms */

const RESTS = new WeakMap();
function note(form, name, text, state) {
  const small = $(`[data-note="${name}"]`, form);
  if (!small) return false;
  if (!RESTS.has(small)) RESTS.set(small, small.textContent);
  small.textContent = text ?? RESTS.get(small);
  const field = small.closest('.field, .box');
  field.classList.toggle('bad', state === 'bad');
  field.classList.toggle('good', state === 'good');
  form.elements[name]?.setAttribute?.('aria-invalid', String(state === 'bad'));
  return true;
}
const values = (form) => Object.fromEntries([...new FormData(form)].filter(([, v]) => typeof v === 'string'));
async function send(form, work) {
  const button = $('button:not([type=button])', form), wrong = $('.wrong', form);
  if (button.disabled) return;
  wrong.textContent = '';
  const empty = $$('input[required]', form).filter((i) => !i.value.trim());
  for (const i of $$('input, textarea', form)) if (i.name && i.type !== 'radio' && $(`[data-note="${i.name}"]`, form)?.closest('.field')?.classList.contains('bad')) note(form, i.name);
  if (empty.length) {
    for (const i of empty) note(form, i.name, 'This is needed.', 'bad');
    empty[0].focus();
    return;
  }
  button.disabled = true;
  try { await work(values(form)); } catch (e) {
    if (!(e instanceof Wrong)) throw e;
    if (e.field && note(form, e.field, e.message, 'bad')) form.elements[e.field]?.focus?.();
    else wrong.textContent = e.message;
    const code = form.elements.code;
    if (code) { code.value = ''; if (!e.field) code.focus(); }
  } finally { button.disabled = false; }
}
const on = (name, work) => {
  const form = $(`[data-form=${name}]`);
  form.addEventListener('submit', (e) => { e.preventDefault(); send(form, work); });
  return form;
};
// Six digits need no button.
function sendWhenFull(form) {
  form.elements.code.addEventListener('input', (e) => { if (/^\d{6}$/.test(e.target.value.replace(/\s/g, ''))) form.requestSubmit(); });
}

const signup = on('signup', async (v) => {
  if (v.password !== v.confirm) throw new Wrong('The two passwords are not the same.', 'confirm');
  const s = await ask('signup', { ...v, setup });
  setup = s.setup;
  drawQr($('[data-qr]'), s.uri);
  $('[data-key]').textContent = s.secret.match(/.{4}/g).join(' ');
  activate.reset();
  note(activate, 'code');
  show('activate');
});
const activate = on('activate', async ({ code }) => {
  try {
    const a = await ask('activate', { setup, code });
    setup = null;
    signup.reset();
    meter(0);
    for (const n of ['username', 'confirm']) note(signup, n);
    keep(a.token);
    giveCodes(a.codes, () => open(true));
  } catch (e) {
    if (e.status !== 410) throw e;
    setup = null;
    show('signup');
    $('.wrong', signup).textContent = e.message;
  }
});
sendWhenFull(activate);
on('signin', async (v) => { keep((await ask('signin', v)).token); $('[data-form=signin]').reset(); await open(true); });
on('reset', async (v) => {
  if (v.password !== v.confirm) throw new Wrong('The two passwords are not the same.', 'confirm');
  keep((await ask('reset', v)).token);
  $('[data-form=reset]').reset();
  await open(true);
});

function giveCodes(list, then) {
  codes = list;
  $('[data-codes]').replaceChildren(...list.map((c) => make('li', {}, c)));
  $('[data-codes-done]').onclick = () => { codes = []; $('[data-codes]').replaceChildren(); then(); };
  $('.stages', $('[data-view=codes]')).hidden = me !== null;
  show('codes');
}

/* While typing */

let waiting = 0;
signup.elements.username.addEventListener('input', ({ target }) => {
  clearTimeout(waiting);
  note(signup, 'username');
  const name = target.value.trim();
  if (name.length < 3) return;
  waiting = setTimeout(async () => {
    try {
      const { free } = await ask('username', { username: name, setup });
      if (target.value.trim() === name) note(signup, 'username', free ? `${name.toLowerCase()} is free` : 'That username is taken.', free ? 'good' : 'bad');
    } catch (e) { if (e.field && target.value.trim() === name) note(signup, 'username', e.message, 'bad'); }
  }, 450);
});
function meter(level) { $('.meter').dataset.level = level; }
function strength(password, others) {
  if (!password) return 0;
  let p = password.toLowerCase();
  for (const o of others) if (o.length > 2) p = p.replaceAll(o.toLowerCase(), '');
  p = p.replace(/(.)\1+/g, '$1').replace(/password|qwerty|letmein|welcome|synapse|abc|1234?5?6?7?8?9?/g, '');
  const n = [...p].length + (/[^a-z]/.test(p) ? 1 : 0) + (/[A-Z]/.test(password) ? 1 : 0);
  return n < 8 ? 1 : n < 12 ? 2 : n < 16 ? 3 : 4;
}
const WORDS = ['', 'Easy to guess', 'Fair', 'Good', 'Strong'];
function passwords() {
  const { password, confirm, firstName, lastName, username } = values(signup);
  const level = [...password].length < 8 ? Math.min(1, password.length) : strength(password, [firstName, lastName, username]);
  meter(level);
  note(signup, 'password', password ? ([...password].length < 8 ? 'At least 8 characters.' : WORDS[level]) : null);
  note(signup, 'confirm', confirm ? (password === confirm ? 'The passwords match' : 'Not the same yet.') : null, confirm && password === confirm ? 'good' : null);
}
for (const n of ['password', 'confirm']) signup.elements[n].addEventListener('input', passwords);

/* The account */

async function open(fresh) {
  me = await ask('me');
  gate.hidden = true;
  hub.hidden = false;
  fill();
  tab('profile', fresh);
  if (fresh) { scrollTo(0, 0); hub.classList.add('enter'); }
  shown = 'hub';
}
function fill() {
  hub.dataset.accent = me.accent;
  $('[data-shown]').textContent = me.displayName || me.username;
  $('[data-username]').textContent = me.username;
  $('[data-face]').replaceChildren(face(me.avatar));
  const form = $('[data-form=profile]');
  for (const n of ['displayName', 'bio', 'firstName', 'lastName']) form.elements[n].value = me[n];
  form.elements.accent.value = me.accent;
  picture = me.avatar;
  faces();
  $('[data-authenticator]').textContent = day(me.authenticatorAt);
  $('[data-password]').textContent = 'on ' + day(me.passwordAt);
  $('[data-email]').textContent = me.email;
  $('[data-left]').textContent = `${me.codesLeft} of 10 left` + (me.codesLeft < 4 ? '. Make new ones soon.' : '');
  $('[data-others]').hidden = me.sessions.length < 2;
  $('[data-sessions]').replaceChildren(...me.sessions.map((s) => make('div', { className: 'item' },
    make('div', {}, make('b', {}, s.device), make('p', {}, s.this ? 'This tab' : `Last used ${moment(s.lastUsed)}`)),
    ...(s.this ? [] : [make('button', { type: 'button', className: 'btn plain', onclick: () => act(() => ask('end-session', { id: s.id })) }, 'Sign out')]))));
  $('[data-pcs-box]').hidden = !me.pcs.length;
  $('[data-pcs]').replaceChildren(...me.pcs.map((p) => make('div', { className: 'item' },
    make('div', {}, make('b', {}, p.name), make('p', {}, p.bookmarks === null ? 'No bookmarks kept' : `${p.bookmarks} bookmark${p.bookmarks === 1 ? '' : 's'} kept, ${day(p.bookmarksAt)}`)),
    make('button', { type: 'button', className: 'btn plain', ariaLabel: `Remove ${p.name}`, onclick: () => act(() => ask('pc-forget', { pc: p.id })) }, 'Remove'))));
}
function faces() {
  const kinds = Object.keys(FACES);
  if (!FACES[picture]) kinds.unshift(picture);
  $('[data-faces]').replaceChildren(...kinds.map((k, i) => {
    const b = make('button', { type: 'button', ariaLabel: FACES[k] ? `Wave ${k.slice(5)}` : 'Your picture', ariaPressed: String(k === picture) }, face(k));
    b.onclick = () => { picture = k; const own = kinds.length > 6 && i > 0; for (const o of $$('[data-faces] button')) o.ariaPressed = String(o === b); if (own) note($('[data-form=profile]'), 'avatar'); };
    return b;
  }));
}
async function act(work) {
  try { await work(); me = await ask('me'); fill(); } catch (e) { if (!(e instanceof Wrong)) throw e; }
}
const tabs = $$('[role=tab]');
function tab(name, still) {
  for (const t of tabs) {
    const is = t.id === 't-' + name, panel = $('#' + t.getAttribute('aria-controls'));
    t.ariaSelected = String(is);
    t.tabIndex = is ? 0 : -1;
    panel.classList.toggle('enter', is && panel.hidden && !still);
    panel.hidden = !is;
    if (is) { const line = $('.tabs i'); line.style.width = t.offsetWidth + 'px'; line.style.transform = `translateX(${t.offsetLeft}px)`; }
  }
}
tabs.forEach((t, i) => {
  t.onclick = () => tab(t.id.slice(2));
  t.onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) { const next = tabs[(i + step + tabs.length) % tabs.length]; next.click(); next.focus(); }
  };
});

const profile = on('profile', async (v) => {
  me = await ask('profile', { ...v, avatar: picture });
  fill();
  $('[data-saved]').textContent = 'Saved';
  setTimeout(() => { $('[data-saved]').textContent = ''; }, 2500);
});
$('[name=accent]', profile).closest('fieldset').addEventListener('change', (e) => { hub.dataset.accent = e.target.value; });
// Drawn anew and small: the file itself, and the place and camera noted in it, never leave this PC.
$('[data-picture]').addEventListener('change', async ({ target }) => {
  const file = target.files[0];
  target.value = '';
  if (!file) return;
  try {
    const from = await createImageBitmap(file), side = Math.min(from.width, from.height), to = make('canvas', { width: 256, height: 256 });
    const c = to.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 256, 256);
    c.drawImage(from, (from.width - side) / 2, (from.height - side) / 2, side, side, 0, 0, 256, 256);
    picture = to.toDataURL('image/jpeg', 0.86);
    note(profile, 'avatar', 'Save to keep it.');
    faces();
  } catch { note(profile, 'avatar', 'That file cannot be read as a picture.', 'bad'); }
});

/* What asks for the password and a code again */

function field(name, label, set) {
  const input = make('input', { name, required: true, ...set });
  return make('label', { className: 'field' }, make('span', {}, label), input, Object.assign(make('small'), { ariaLive: 'polite' }));
}
const PASSWORD = () => field('password', 'Your password now', { type: 'password', autocomplete: 'current-password' });
const CODE = () => field('code', 'Code from your authenticator, or a recovery code', { autocomplete: 'one-time-code' });
let work = null;
function prove({ title, text, button, inside, run }) {
  const form = $('form', dialog);
  $('h2', form).textContent = title;
  $('.sub', form).textContent = text;
  $('.btn', form).textContent = button;
  $('.wrong', form).textContent = '';
  $('[data-inside]', form).replaceChildren(...inside);
  for (const s of $$('.field small', form)) s.dataset.note = $('input', s.parentElement).name;
  work = run;
  if (!dialog.open) dialog.showModal();
  $('input', form)?.focus();
}
$('form', dialog).addEventListener('submit', (e) => { e.preventDefault(); send(e.target, work); });
$('[data-cancel]').onclick = () => dialog.close();
dialog.addEventListener('close', () => $('[data-inside]').replaceChildren());
const done = async () => { dialog.close(); me = await ask('me'); fill(); };

const DO = {
  password: () => prove({
    title: 'Change your password', text: 'You are signed out everywhere else.', button: 'Change it',
    inside: [PASSWORD(), CODE(), field('newPassword', 'New password', { type: 'password', autocomplete: 'new-password' }), field('confirm', 'New password again', { type: 'password', autocomplete: 'new-password' })],
    run: async (v) => {
      if (v.newPassword !== v.confirm) throw new Wrong('The two passwords are not the same.', 'confirm');
      try { await ask('password', v); } catch (e) { throw e.field === 'password' ? new Wrong(e.message, 'newPassword') : e; }
      await done();
    } }),
  email: () => prove({
    title: 'Change your email', text: 'You are signed out everywhere else.', button: 'Change it',
    inside: [field('email', 'New email', { type: 'email', autocomplete: 'email' }), PASSWORD(), CODE()],
    run: async (v) => { await ask('email', v); await done(); } }),
  codes: () => prove({
    title: 'Make new recovery codes', text: 'The old ones stop working.', button: 'Make them', inside: [PASSWORD(), CODE()],
    run: async (v) => { const r = await ask('codes', v); dialog.close(); giveCodes(r.codes, () => open(true).then(() => tab('security', true))); } }),
  authenticator: () => prove({
    title: 'Replace your authenticator', text: 'The one you have goes on working until the new one is proven.', button: 'Go on', inside: [PASSWORD(), CODE()],
    run: async (v) => {
      const { secret, uri } = await ask('authenticator', v);
      const box = make('div', { className: 'qr', role: 'img', ariaLabel: 'QR code for your authenticator app' });
      drawQr(box, uri);
      prove({
        title: 'Scan this with the new app', text: 'Then type the 6 digits it shows. You are signed out everywhere else.', button: 'Replace it',
        inside: [box, make('div', { className: 'key' }, make('code', {}, secret.match(/.{4}/g).join(' '))), field('code', '6-digit code', { inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 7 })],
        run: async (n) => { await ask('authenticator-code', n); await done(); } });
    } }),
  delete: () => prove({
    title: 'Delete your account', text: 'This cannot be undone. Your username is never given out again.', button: 'Delete it for good',
    inside: [field('username', `Type ${me.username} to go on`, { autocomplete: 'off' }), PASSWORD(), CODE()],
    run: async (v) => { await ask('delete', v); gone(); } }),
};
for (const b of $$('[data-do]')) b.onclick = DO[b.dataset.do];

for (const b of $$('[data-go]')) b.onclick = () => show(b.dataset.go);
for (const b of $$('[data-copy]')) b.onclick = () => copy(b, b.dataset.copy === 'key' ? $('[data-key]').textContent.replaceAll(' ', '') : codes.join('\n'));
$('[data-save-codes]').onclick = () => save('synapse-recovery-codes.txt', 'text/plain', `Synapse recovery codes for zynaps.site\nEach works once. Keep them somewhere safe.\n\n${codes.join('\n')}\n`);
$('[data-signout]').onclick = async () => { try { await ask('signout'); } catch { /* it ends here either way */ } gone(); };
$('[data-others]').onclick = () => act(() => ask('end-others'));
$('[data-export]').onclick = () => act(async () => save('synapse-account.json', 'application/json', JSON.stringify(await ask('export'), null, 2)));

// In a frame of another site its clicks could be stolen, so there it stays blank.
if (top === self) {
  if (token) open().catch(() => { if (token) show('signin'); });
  else show(location.hash === '#new' ? 'signup' : 'signin');
}
