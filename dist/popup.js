const STORAGE_KEY    = 'ai-highlights';
const THEME_KEY      = 'extension-theme';
const FONT_MODE_KEY  = 'font-mode';

const FONT_HANDWRITTEN = "'Patrick Hand', cursive";
const FONT_NORMAL      = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

// ── Theme definitions (must mirror injector.ts) ───────────────────────────────

const THEMES = {
  lavender: {
    primary: '#6c63ff', primaryLight: '#a78bfa',
    gradient: 'linear-gradient(135deg,#6c63ff,#a78bfa)',
    bg: '#f8f7ff', card: '#ffffff', accent: '#ede9fe',
    border: '#e0dcfc', text: '#4c4a6d', textMuted: '#9ca3af',
  },
  honey: {
    primary: '#d97706', primaryLight: '#fbbf24',
    gradient: 'linear-gradient(135deg,#d97706,#fbbf24)',
    bg: '#fffbeb', card: '#ffffff', accent: '#fef3c7',
    border: '#fde68a', text: '#78350f', textMuted: '#b45309',
  },
  mint: {
    primary: '#10b981', primaryLight: '#6ee7b7',
    gradient: 'linear-gradient(135deg,#059669,#6ee7b7)',
    bg: '#f0fdf4', card: '#ffffff', accent: '#d1fae5',
    border: '#a7f3d0', text: '#065f46', textMuted: '#6b7280',
  },
  rose: {
    primary: '#f43f5e', primaryLight: '#fb7185',
    gradient: 'linear-gradient(135deg,#f43f5e,#fb7185)',
    bg: '#fff1f2', card: '#ffffff', accent: '#ffe4e6',
    border: '#fecdd3', text: '#881337', textMuted: '#9f6677',
  },
  cyber: {
    primary: '#00e5ff', primaryLight: '#7b2fff',
    gradient: 'linear-gradient(135deg,#7b2fff,#00e5ff)',
    bg: '#080818', card: '#10102a', accent: '#1a1a3a',
    border: '#2d2d60', text: '#d0e8ff', textMuted: '#5577aa',
  },
  pencil: {
    primary: '#555555', primaryLight: '#999999',
    gradient: 'linear-gradient(135deg,#555555,#aaaaaa)',
    bg: '#faf8f4', card: '#ffffff', accent: '#f0ece6',
    border: '#d0c8bc', text: '#2a2520', textMuted: '#9a948c',
  },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt(ts) {
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function trunc(str, n) {
  return str.length > n ? str.slice(0, n) + '…' : str;
}

function esc(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function hostname(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

function applyFont(mode) {
  const f = mode === 'normal' ? FONT_NORMAL : FONT_HANDWRITTEN;
  document.documentElement.style.setProperty('--font', f);
}

function applyTheme(themeId) {
  const t = THEMES[themeId] || THEMES.lavender;
  const r = document.documentElement.style;
  r.setProperty('--primary',       t.primary);
  r.setProperty('--primary-light', t.primaryLight);
  r.setProperty('--gradient',      t.gradient);
  r.setProperty('--bg',            t.bg);
  r.setProperty('--card',          t.card);
  r.setProperty('--accent',        t.accent);
  r.setProperty('--border',        t.border);
  r.setProperty('--text',          t.text);
  r.setProperty('--text-muted',    t.textMuted);
}

// ── State ─────────────────────────────────────────────────────────────────────

let allHighlights = [];
let filterText    = '';
let openUrl       = null;

// ── Load ──────────────────────────────────────────────────────────────────────

function load() {
  chrome.storage.local.get([STORAGE_KEY, THEME_KEY, FONT_MODE_KEY], data => {
    allHighlights = (data[STORAGE_KEY] || []).sort((a, b) => b.savedAt - a.savedAt);
    applyTheme(data[THEME_KEY] || 'lavender');
    applyFont(data[FONT_MODE_KEY] || 'handwritten');
    render();
  });
}

// ── Render ────────────────────────────────────────────────────────────────────

function render() {
  const query = filterText.trim().toLowerCase();
  const items = query
    ? allHighlights.filter(h =>
        h.selectedText.toLowerCase().includes(query) ||
        h.note.toLowerCase().includes(query) ||
        h.url.toLowerCase().includes(query) ||
        (h.summary || '').toLowerCase().includes(query))
    : allHighlights;

  const list   = document.getElementById('list');
  const footer = document.getElementById('footer');

  footer.textContent = items.length
    ? `${items.length} highlight${items.length === 1 ? '' : 's'}`
    : '';

  if (items.length === 0) {
    list.innerHTML = query
      ? `<div class="empty">
           <span class="empty-icon">🔍</span>
           <div class="empty-title">No matches found</div>
           <div class="empty-sub">Try a different search term.</div>
         </div>`
      : `<div class="empty">
           <span class="empty-icon">📓</span>
           <div class="empty-title">No notes yet</div>
           <div class="empty-sub">Select text on any page and click ✦ to start.</div>
         </div>`;
    return;
  }

  // Group by full URL
  const groups = new Map();
  for (const h of items) {
    if (!groups.has(h.url)) groups.set(h.url, []);
    groups.get(h.url).push(h);
  }

  // Open first group if current openUrl is gone
  if (!groups.has(openUrl)) openUrl = groups.keys().next().value;

  list.innerHTML = '';

  for (const [url, hs] of groups) {
    const isOpen = url === openUrl;
    const host   = hostname(url);

    const acc = document.createElement('div');
    acc.className = 'acc';

    // Header
    const hdr = document.createElement('div');
    hdr.className = 'acc-hdr' + (isOpen ? ' open' : '');
    hdr.innerHTML = `
      <div class="acc-hdr-info">
        <span class="acc-host">${esc(host)}</span>
        <span class="acc-count">${hs.length} note${hs.length === 1 ? '' : 's'}</span>
      </div>
      <div class="acc-arrow">▸</div>
    `;
    hdr.addEventListener('click', () => {
      openUrl = (openUrl === url) ? null : url;
      render();
    });

    // Body
    const body = document.createElement('div');
    body.className = 'acc-body' + (isOpen ? ' open' : '');

    for (const h of hs) {
      const card = document.createElement('div');
      card.className = 'acc-card';
      card.dataset.id = h.id;

      const noteHtml = h.note
        ? esc(h.note)
        : '<span class="empty-note">No note added</span>';

      const summaryHtml = h.summary
        ? `<div class="acc-summary-wrap">
             <span class="acc-summary-label">AI Summary</span>
             <span class="acc-summary-text">${esc(h.summary)}</span>
           </div>`
        : '';

      card.innerHTML = `
        <div class="acc-quote">"${esc(trunc(h.selectedText, 110))}"</div>
        <div class="acc-note">${noteHtml}</div>
        ${summaryHtml}
        <div class="acc-meta">
          <span class="acc-date">${fmt(h.savedAt)}</span>
          <button class="del-btn" data-id="${h.id}" title="Delete highlight">✕</button>
        </div>
      `;
      body.appendChild(card);
    }

    acc.appendChild(hdr);
    acc.appendChild(body);
    list.appendChild(acc);
  }

  // Wire delete buttons
  list.querySelectorAll('.del-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      deleteHighlight(btn.dataset.id);
    });
  });
}

// ── Delete ────────────────────────────────────────────────────────────────────

function deleteHighlight(id) {
  allHighlights = allHighlights.filter(h => h.id !== id);
  chrome.storage.local.set({ [STORAGE_KEY]: allHighlights }, render);
}

// ── Export ────────────────────────────────────────────────────────────────────

document.getElementById('exportJson').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(allHighlights, null, 2)], { type: 'application/json' });
  download(blob, 'notes.json');
});

document.getElementById('exportText').addEventListener('click', () => {
  if (!allHighlights.length) return;

  const groups = {};
  for (const h of allHighlights) {
    if (!groups[h.url]) groups[h.url] = [];
    groups[h.url].push(h);
  }

  const lines = [];
  for (const [url, hs] of Object.entries(groups)) {
    lines.push(`# ${url}`, '');
    for (const h of hs) {
      lines.push(`> "${h.selectedText}"`);
      if (h.note)    lines.push(`Note: ${h.note}`);
      if (h.summary) lines.push(`AI Summary: ${h.summary}`);
      lines.push(`Saved: ${fmt(h.savedAt)}`, '');
    }
    lines.push('---', '');
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  download(blob, 'notes.txt');
});

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a   = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

// ── Clear all ─────────────────────────────────────────────────────────────────

document.getElementById('clearAll').addEventListener('click', () => {
  if (!allHighlights.length) return;
  if (!confirm(`Delete all ${allHighlights.length} note(s)? This cannot be undone.`)) return;
  allHighlights = [];
  openUrl = null;
  chrome.storage.local.set({ [STORAGE_KEY]: [] }, render);
});

// ── Search ────────────────────────────────────────────────────────────────────

document.getElementById('search').addEventListener('input', e => {
  filterText = e.target.value;
  openUrl    = null;
  render();
});

// ── Settings link ─────────────────────────────────────────────────────────────

function addSettingsLink() {
  const footer = document.getElementById('footer');
  const link   = document.createElement('a');
  link.href    = '#';
  link.textContent = '⚙ Settings & Themes';
  link.style.cssText = 'display:block;margin-top:5px;font-size:12px;color:var(--primary);text-decoration:none;transition:opacity .15s;';
  link.addEventListener('mouseover', () => { link.style.opacity = '.7'; });
  link.addEventListener('mouseout',  () => { link.style.opacity = '1'; });
  link.addEventListener('click', e => { e.preventDefault(); chrome.runtime.openOptionsPage(); });
  footer.appendChild(link);
}

// ── Boot ──────────────────────────────────────────────────────────────────────

load();
addSettingsLink();
