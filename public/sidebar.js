// sidebar.js — the persistent side panel: every question you've asked Claude and the answer
// it gave, visible no matter which tab (Permissions / New Claude Request / Initial Setup) is
// open. A trimmed, read-only view of the same data as the "New Claude Request" tab
// (GET /requests) — no risk analysis, no voice, no editing — so it keeps polling on its own
// even while that tab isn't active.
//
// Everything is set with textContent/el(): a prompt or reply can quote anything, so none
// of it is trusted as HTML.

const POLL_MS = 4000;
const MAX_ROW = 70;
const MAX_FULL = 4000;

function snippet(s, max) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

function statusOf(p) {
  if (p.pending) return 'pending';
  if (p.status === 'running') return 'live';
  if (p.status === 'stopped') return 'stopped';
  return 'done';
}

// What shows collapsed, under the question: the resulting answer, or why there isn't one yet.
function answerLine(p) {
  if (p.reply) return { text: snippet(p.reply, 160), wait: false };
  if (p.status === 'running') return { text: 'Still working…', wait: true };
  if (p.pending) return { text: p.held ? 'Held — not sent yet.' : 'Sending…', wait: true };
  if (p.status === 'stopped') return { text: 'Stopped before replying.', wait: false };
  return { text: 'No reply text (tool calls only).', wait: false };
}

export function initSidebar({ el, stamp, root, countEl }) {
  let timer = null;
  let shownKey = '';

  function row(p) {
    const item = el('div', 'sb-item');
    item.dataset.id = p.id;
    const top = el('div', 'sb-row');
    const dot = el('span', `sb-dot ${statusOf(p)}`);
    dot.title = { live: 'Claude is working on this now', stopped: 'Stopped before finishing', pending: 'Not sent yet', done: 'Done' }[statusOf(p)];
    const time = el('span', 'sb-time', new Date(p.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    time.title = stamp(p.createdAt);
    const q = el('span', 'sb-q', snippet(p.text, MAX_ROW));
    q.title = String(p.text || '');
    top.append(dot, time, q);
    const ans = answerLine(p);
    const a = el('div', `sb-a${ans.wait ? ' wait' : ''}`, ans.text);
    const full = el('div', 'sb-full');
    full.append(
      el('div', 'lbl', 'You asked'),
      el('pre', null, snippet(p.text, MAX_FULL)),
      el('div', 'lbl', 'Resulting answer'),
      el('pre', null, p.reply ? snippet(p.reply, MAX_FULL) : ans.text),
    );
    item.append(top, a, full);
    item.setAttribute('role', 'button');
    item.tabIndex = 0;
    item.setAttribute('aria-expanded', 'false');
    const open = () => {
      const on = !item.classList.contains('open');
      item.classList.toggle('open', on);
      item.setAttribute('aria-expanded', String(on));
    };
    item.addEventListener('click', open);
    item.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    return item;
  }

  async function load() {
    let data;
    try { data = await (await fetch('/requests?limit=40', { cache: 'no-store' })).json(); } catch { return; }
    const rows = Array.isArray(data.requests) ? data.requests : [];
    if (countEl) countEl.textContent = rows.length ? String(Number(data.total) || rows.length) : '';
    const key = rows.map((p) => `${p.id}:${p.status || ''}:${(p.reply || '').length}`).join('|');
    if (key === shownKey) return;
    shownKey = key;
    if (!rows.length) {
      root.replaceChildren(el('div', 'sb-empty', "Nothing asked yet. Questions you type to Claude show up here with the answer it gives."));
      return;
    }
    const openIds = new Set([...root.querySelectorAll('.sb-item.open')].map((n) => n.dataset.id));
    root.replaceChildren(...rows.map((p) => {
      const r = row(p);
      if (openIds.has(p.id)) { r.classList.add('open'); r.setAttribute('aria-expanded', 'true'); }
      return r;
    }));
  }

  load();
  timer = setInterval(load, POLL_MS);
  return { stop: () => clearInterval(timer) };
}
