{
const WORDS = window.GUESS_WORDS || { answers: ['crane'], guesses: [] };
const ANSWERS = WORDS.answers;
const ACCEPT = new Set([...ANSWERS, ...WORDS.guesses]);
const ROWS = 7, COLS = 5, STEP = 260, FLIP = 500;
const PRAISE = ['Unreal!', 'Brilliant', 'Superb', 'Great', 'Nicely done', 'Solid', 'Close one!'];
const RANK = { absent: 1, present: 2, correct: 3 };
const SAY = { correct: 'right spot', present: 'wrong spot', absent: 'not in word' };
const ORD = ['1st', '2nd', '3rd', '4th', '5th'];
const EMOJI = { correct: '🟦', present: '🟧', absent: '⬜' };
const THEMES = ['auto', 'light', 'dark'];
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const $ = s => document.querySelector(s);

const load = (k, d) => { try { return JSON.parse(localStorage.getItem('quintet.' + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem('quintet.' + k, JSON.stringify(v)); } catch {} };

function cleanStats(s) {
  const n = v => (Number.isFinite(+v) && +v > 0 ? Math.floor(+v) : 0);
  return {
    played: n(s?.played), wins: n(s?.wins), streak: n(s?.streak), best: n(s?.best),
    dist: Array.from({ length: ROWS }, (_, i) => n(s?.dist?.[i])),
  };
}

const settings = { hard: !!load('settings', {}).hard };
let theme = load('theme', 'dark'); // Dark unless the player has picked something else
if (!THEMES.includes(theme)) theme = 'dark';
let stats = cleanStats(load('stats', {}));
let game, current = '', busy = false, pendingStats = 0;

// ---------- rules ----------
// Two passes so repeated letters are scored fairly: exact matches first, then leftovers left to right.
function score(guess, answer) {
  const res = Array(COLS).fill('absent'), left = {};
  for (let i = 0; i < COLS; i++) {
    if (guess[i] === answer[i]) res[i] = 'correct';
    else left[answer[i]] = (left[answer[i]] || 0) + 1;
  }
  for (let i = 0; i < COLS; i++) {
    if (res[i] !== 'correct' && left[guess[i]] > 0) { res[i] = 'present'; left[guess[i]]--; }
  }
  return res;
}
function hardProblem(word) {
  for (const prev of game.guesses) {
    const res = score(prev, game.answer), need = {};
    for (let i = 0; i < COLS; i++) {
      if (res[i] === 'correct' && word[i] !== prev[i]) return `${ORD[i]} letter must be ${prev[i].toUpperCase()}`;
    }
    for (let i = 0; i < COLS; i++) if (res[i] !== 'absent') need[prev[i]] = (need[prev[i]] || 0) + 1;
    for (const ch in need) if (word.split(ch).length - 1 < need[ch]) return `Guess must contain ${ch.toUpperCase()}`;
  }
  return '';
}
const statusOf = g => (g.guesses.includes(g.answer) ? 'won' : g.guesses.length >= ROWS ? 'lost' : 'playing');

// Each player walks the shuffled answer list from a random starting point,
// so no word repeats until every answer has been played.
function newGame() {
  let i = load('next', null);
  if (!Number.isInteger(i) || i < 0) i = Math.floor(Math.random() * ANSWERS.length);
  save('next', i + 1);
  return { answer: ANSWERS[i % ANSWERS.length], guesses: [], status: 'playing', hard: settings.hard };
}
function savedGame() {
  const s = load('game', null) ?? load('daily', null); // 'daily' held the game in the one-word-a-day version
  if (!s || !ANSWERS.includes(s.answer) || !Array.isArray(s.guesses)) return null;
  const guesses = s.guesses.filter(g => typeof g === 'string' && /^[a-z]{5}$/.test(g)).slice(0, ROWS);
  // A game already lost stays lost, even one lost under an older, shorter limit.
  const status = guesses.length && s.status === 'lost' ? 'lost' : 'playing';
  return { answer: s.answer, guesses, status, hard: guesses.length ? !!s.hard : settings.hard };
}
const persist = () => save('game', game);

function record(won, n) {
  stats.played++;
  if (won) {
    stats.wins++;
    stats.dist[n - 1]++;
    stats.streak++;
    stats.best = Math.max(stats.best, stats.streak);
  } else stats.streak = 0;
  save('stats', stats);
}

// ---------- board and keyboard ----------
const boardEl = $('#board'), keysEl = $('#keyboard'), toastsEl = $('#toasts');
const helpDlg = $('#dlg-help'), statsDlg = $('#dlg-stats'), setDlg = $('#dlg-settings'), hardEl = $('#opt-hard');
boardEl.innerHTML = Array.from({ length: ROWS }, () =>
  `<div class="row" role="group">${'<div class="tile" aria-hidden="true"></div>'.repeat(COLS)}</div>`).join('');
const rows = [...boardEl.children];
rows.forEach(r => r.addEventListener('animationend', e => { if (e.target === r) r.classList.remove('shake'); }));

const BACK = '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M21 5H9l-6 7 6 7h12z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>';
keysEl.innerHTML = ['qwertyuiop', 'asdfghjkl', '>zxcvbnm<'].map((line, i) => `<div class="krow${i === 1 ? ' mid' : ''}">${
  [...line].map(k => k === '>' ? '<button class="key wide" data-k="enter">Enter</button>'
    : k === '<' ? `<button class="key wide" data-k="back" aria-label="Delete letter">${BACK}</button>`
    : `<button class="key" data-k="${k}">${k}</button>`).join('')}</div>`).join('');
const keyEls = [...keysEl.querySelectorAll('[data-k]')].filter(b => b.dataset.k.length === 1);
const enterKey = keysEl.querySelector('[data-k="enter"]');

for (const m of document.querySelectorAll('.mini')) {
  m.innerHTML = [...m.dataset.word].map((ch, i) =>
    `<div class="tile ${i === +m.dataset.at ? m.dataset.state : 'filled'}">${ch}</div>`).join('');
}

function labelRow(r) {
  const g = game.guesses[r];
  if (!g) return `Guess ${r + 1}: ${r === game.guesses.length && current ? current.toUpperCase() : 'empty'}`;
  return `Guess ${r + 1}, ${g.toUpperCase()}: ` + score(g, game.answer).map((s, i) => `${g[i].toUpperCase()} ${SAY[s]}`).join(', ');
}
function paint() {
  rows.forEach((row, r) => {
    const g = game.guesses[r], res = g && score(g, game.answer);
    const text = g || (r === game.guesses.length ? current : '');
    [...row.children].forEach((t, c) => {
      t.textContent = text[c] || '';
      t.className = 'tile' + (res ? ' ' + res[c] : text[c] ? ' filled' : '');
      t.style.animationDelay = '';
    });
    row.setAttribute('aria-label', labelRow(r));
  });
  paintKeys();
}
function paintKeys() {
  const best = {};
  for (const g of game.guesses) {
    score(g, game.answer).forEach((s, i) => { if (!best[g[i]] || RANK[s] > RANK[best[g[i]]]) best[g[i]] = s; });
  }
  for (const b of keyEls) b.className = 'key' + (best[b.dataset.k] ? ' ' + best[b.dataset.k] : '');
  // Once a game is over, Enter becomes Next and starts a new word.
  const over = game.status !== 'playing';
  enterKey.textContent = over ? 'Next' : 'Enter';
  enterKey.setAttribute('aria-label', over ? 'Next word' : 'Enter');
}

function toast(msg, ms = 1500) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastsEl.prepend(el);
  while (toastsEl.children.length > 3) toastsEl.lastElementChild.remove();
  if (ms) setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
}
function reject(msg) {
  toast(msg);
  const row = rows[game.guesses.length];
  row.classList.remove('shake');
  void row.offsetWidth;
  row.classList.add('shake');
}

// ---------- play ----------
function press(k) {
  if (busy) return;
  if (game.status !== 'playing') { if (k === 'enter') nextGame(); return; }
  if (k === 'enter') return submit();
  const row = rows[game.guesses.length];
  if (k === 'back') {
    if (!current) return;
    const t = row.children[current.length - 1];
    t.textContent = '';
    t.className = 'tile';
    current = current.slice(0, -1);
  } else if (/^[a-z]$/.test(k) && current.length < COLS) {
    const t = row.children[current.length];
    t.textContent = k;
    t.className = 'tile filled pop';
    current += k;
  } else return;
  row.setAttribute('aria-label', labelRow(game.guesses.length));
}

function submit() {
  if (current.length < COLS) return reject('Not enough letters');
  if (!ACCEPT.has(current)) return reject('Not in word list');
  if (game.hard) { const why = hardProblem(current); if (why) return reject(why); }
  const r = game.guesses.length;
  game.guesses.push(current);
  current = '';
  game.status = statusOf(game);
  if (game.status !== 'playing') record(game.status === 'won', game.guesses.length);
  persist();
  reveal(r, () => {
    paintKeys();
    $('#sr').textContent = labelRow(r);
    if (game.status === 'won') { toast(PRAISE[r], 2000); hop(r); pendingStats = setTimeout(openStats, 2100); }
    else if (game.status === 'lost') { toast(game.answer.toUpperCase(), 0); pendingStats = setTimeout(openStats, 2100); }
  });
}

function reveal(r, done) {
  const g = game.guesses[r], res = score(g, game.answer), still = motion.matches;
  busy = true;
  [...rows[r].children].forEach((t, c) => {
    t.textContent = g[c];
    t.className = `tile ${res[c]}${still ? '' : ' reveal'}`;
    t.style.animationDelay = still ? '' : `${c * STEP}ms`;
  });
  rows[r].setAttribute('aria-label', labelRow(r));
  setTimeout(() => { busy = false; done(); }, still ? 0 : (COLS - 1) * STEP + FLIP);
}
function hop(r) {
  if (motion.matches) return;
  [...rows[r].children].forEach((t, c) => {
    t.classList.remove('reveal');
    t.style.animationDelay = `${c * 90}ms`;
    t.classList.add('hop');
  });
}

function start(g) {
  clearTimeout(pendingStats);
  game = g;
  if (game.status !== 'lost') game.status = statusOf(game);
  current = '';
  busy = false;
  toastsEl.textContent = '';
  paint();
  persist();
  if (game.status === 'lost') toast(game.answer.toUpperCase(), 0);
}
function nextGame() {
  document.querySelector('dialog[open]')?.close();
  start(newGame());
}

// ---------- statistics and sharing ----------
function renderStats() {
  const pct = stats.played ? Math.round((100 * stats.wins) / stats.played) : 0;
  $('#figs').innerHTML = [[stats.played, 'Played'], [pct, 'Win %'], [stats.streak, 'Current streak'], [stats.best, 'Best streak']]
    .map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
  const max = Math.max(1, ...stats.dist);
  const mine = game.status === 'won' ? game.guesses.length : 0;
  $('#dist').innerHTML = stats.dist.map((v, i) => `<div class="bar-row"><span>${i + 1}</span><div><div class="bar${
    mine === i + 1 ? ' hl' : ''}" style="width:${Math.max(8, Math.round((100 * v) / max))}%">${v}</div></div></div>`).join('');
  const done = game.status !== 'playing', word = game.answer.toUpperCase(), n = game.guesses.length;
  $('#after').innerHTML = !done ? '' : `<p class="result">${
    game.status === 'won' ? `You found <b>${word}</b> in ${n}/${ROWS}.` : `The word was <b>${word}</b>.`}</p>
    <div class="actions"><button class="btn" data-act="next">Next word</button><button class="btn ghost" data-act="share">Share result</button></div>
    <textarea class="share-text" id="share-text" readonly hidden aria-label="Your result, ready to copy"></textarea>`;
}
function openStats() {
  if (document.querySelector('dialog[open]')) return;
  renderStats();
  statsDlg.showModal();
}
function shareText() {
  const grid = game.guesses.map(g => score(g, game.answer).map(s => EMOJI[s]).join('')).join('\n');
  return `Guess ${game.status === 'won' ? game.guesses.length : 'X'}/${ROWS}${game.hard ? '*' : ''}\n\n${grid}`;
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  try {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.style.cssText = 'position:fixed;opacity:0';
    statsDlg.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

// ---------- settings ----------
function syncSettings() {
  const locked = game.status === 'playing' && game.guesses.length > 0;
  hardEl.checked = locked ? game.hard : settings.hard;
  hardEl.disabled = locked;
  $(`input[name=theme][value=${theme}]`).checked = true;
  $('#hard-note').textContent = locked
    ? 'You can change this before the first guess of a game.'
    : "Letters you've found must be used in every later guess.";
}
hardEl.addEventListener('change', () => {
  settings.hard = hardEl.checked;
  save('settings', settings);
  if (!game.guesses.length) { game.hard = settings.hard; persist(); }
});
// Auto leaves the colours to the device or app; Light and Dark override it.
function applyTheme() {
  if (theme === 'auto') delete document.documentElement.dataset.scheme;
  else document.documentElement.dataset.scheme = theme;
}
for (const r of document.querySelectorAll('input[name=theme]')) {
  r.addEventListener('change', () => { theme = r.value; save('theme', theme); applyTheme(); });
}
applyTheme();
const resetBtn = $('#btn-reset');
let armed = 0;
resetBtn.addEventListener('click', () => {
  if (!armed) {
    resetBtn.textContent = 'Tap again to clear';
    armed = setTimeout(() => { armed = 0; resetBtn.textContent = 'Reset'; }, 3000);
    return;
  }
  clearTimeout(armed);
  armed = 0;
  stats = cleanStats({});
  save('stats', stats);
  resetBtn.textContent = 'Cleared';
  setTimeout(() => { resetBtn.textContent = 'Reset'; }, 2000);
});

// ---------- events ----------
$('#btn-help').addEventListener('click', () => helpDlg.showModal());
$('#btn-stats').addEventListener('click', openStats);
$('#btn-settings').addEventListener('click', () => { syncSettings(); setDlg.showModal(); });
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => document.activeElement?.blur());
}

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  if (b.dataset.act === 'next') return nextGame();
  const text = shareText();
  if (await copy(text)) {
    b.textContent = 'Copied';
    setTimeout(() => { b.textContent = 'Share result'; }, 2000);
  } else {
    const ta = $('#share-text');
    ta.hidden = false;
    ta.value = text;
    ta.focus();
    ta.select();
    b.textContent = 'Copy the text below';
  }
});

keysEl.addEventListener('mousedown', e => { if (e.target.closest('[data-k]')) e.preventDefault(); });
keysEl.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('button')) return;
  const k = e.key === 'Enter' ? 'enter' : e.key === 'Backspace' ? 'back' : e.key.toLowerCase();
  if (k === 'enter' || k === 'back' || /^[a-z]$/.test(k)) { e.preventDefault(); press(k); }
});

// ---------- boot ----------
window.claude?.hot?.snapshot?.(() => ({ game, current }));
function boot(data) {
  start(savedGame() ?? newGame());
  if (data?.game?.answer === game.answer && typeof data.current === 'string' && game.status === 'playing') {
    current = data.current.replace(/[^a-z]/g, '').slice(0, COLS);
    paint();
  }
  if (!load('seen', false)) { save('seen', true); helpDlg.showModal(); }
  else if (game.status !== 'playing') pendingStats = setTimeout(openStats, 400);
}
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
}
