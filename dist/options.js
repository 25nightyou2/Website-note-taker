const API_KEY_STORAGE  = 'claude-api-key';
const THEME_KEY        = 'extension-theme';
const ANN_OPACITY_KEY  = 'annotation-opacity';
const LINE_OPACITY_KEY = 'line-opacity';
const FONT_MODE_KEY    = 'font-mode';

const FONT_HANDWRITTEN = "'Patrick Hand', cursive";
const FONT_NORMAL      = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

// ── Theme definitions ─────────────────────────────────────────────────────────

const THEMES = {
  lavender: {
    name: 'Lavender Dream',
    primary: '#6c63ff', primaryLight: '#a78bfa',
    gradient: 'linear-gradient(135deg,#6c63ff,#a78bfa)',
    bg: '#f8f7ff', card: '#ffffff', accent: '#ede9fe',
    border: '#e0dcfc', text: '#4c4a6d', textMuted: '#9ca3af',
    isDark: false,
  },
  honey: {
    name: 'Honey Notes',
    primary: '#d97706', primaryLight: '#fbbf24',
    gradient: 'linear-gradient(135deg,#d97706,#fbbf24)',
    bg: '#fffbeb', card: '#ffffff', accent: '#fef3c7',
    border: '#fde68a', text: '#78350f', textMuted: '#b45309',
    isDark: false,
  },
  mint: {
    name: 'Mint Fresh',
    primary: '#10b981', primaryLight: '#6ee7b7',
    gradient: 'linear-gradient(135deg,#059669,#6ee7b7)',
    bg: '#f0fdf4', card: '#ffffff', accent: '#d1fae5',
    border: '#a7f3d0', text: '#065f46', textMuted: '#6b7280',
    isDark: false,
  },
  rose: {
    name: 'Rose Garden',
    primary: '#f43f5e', primaryLight: '#fb7185',
    gradient: 'linear-gradient(135deg,#f43f5e,#fb7185)',
    bg: '#fff1f2', card: '#ffffff', accent: '#ffe4e6',
    border: '#fecdd3', text: '#881337', textMuted: '#9f6677',
    isDark: false,
  },
  cyber: {
    name: 'Cyber Neon',
    primary: '#00e5ff', primaryLight: '#7b2fff',
    gradient: 'linear-gradient(135deg,#7b2fff,#00e5ff)',
    bg: '#080818', card: '#10102a', accent: '#1a1a3a',
    border: '#2d2d60', text: '#d0e8ff', textMuted: '#5577aa',
    isDark: true,
  },
  pencil: {
    name: 'Pencil Sketch',
    primary: '#555555', primaryLight: '#999999',
    gradient: 'linear-gradient(135deg,#555555,#aaaaaa)',
    bg: '#faf8f4', card: '#ffffff', accent: '#f0ece6',
    border: '#d0c8bc', text: '#2a2520', textMuted: '#9a948c',
    isDark: false,
  },
};

const THEME_EMOJIS = { lavender: '✦', honey: '🍯', mint: '🌿', rose: '🌸', cyber: '⚡', pencil: '✏️' };

// ── State ─────────────────────────────────────────────────────────────────────

let currentThemeId  = 'lavender';
let pendingSaveTimer = null;

// ── Font mode ─────────────────────────────────────────────────────────────────

function applyFont(mode) {
  const f = mode === 'normal' ? FONT_NORMAL : FONT_HANDWRITTEN;
  document.documentElement.style.setProperty('--font', f);
  document.querySelectorAll('.font-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.font === mode);
  });
}

document.getElementById('fontToggle').addEventListener('click', e => {
  const btn = e.target.closest('.font-btn');
  if (!btn) return;
  applyFont(btn.dataset.font);
  chrome.storage.local.set({ [FONT_MODE_KEY]: btn.dataset.font }, showSaveBanner);
});

// ── Apply theme CSS vars to options page ─────────────────────────────────────

function applyTheme(themeId) {
  const t = THEMES[themeId] || THEMES.lavender;
  const r = document.documentElement.style;
  r.setProperty('--primary',    t.primary);
  r.setProperty('--gradient',   t.gradient);
  r.setProperty('--bg',         t.bg);
  r.setProperty('--card',       t.card);
  r.setProperty('--accent',     t.accent);
  r.setProperty('--border',     t.border);
  r.setProperty('--text',       t.text);
  r.setProperty('--text-muted', t.textMuted);
}

// ── Build theme swatch cards ─────────────────────────────────────────────────

function buildThemeGrid() {
  const grid = document.getElementById('themeGrid');
  grid.innerHTML = '';

  for (const [id, t] of Object.entries(THEMES)) {
    const swatch = document.createElement('div');
    swatch.className  = 'theme-swatch' + (id === currentThemeId ? ' active' : '');
    swatch.dataset.id = id;

    const footerBg   = t.isDark ? t.accent : t.accent;
    const footerText = t.isDark ? t.text   : t.text;
    swatch.innerHTML = `
      <div class="swatch-preview" style="background:${t.bg}">
        <div class="swatch-bar" style="background:${t.gradient}"></div>
        <div class="swatch-content">
          <div class="swatch-line" style="background:${t.primary};width:55%"></div>
          <div class="swatch-line wide" style="background:${t.primary}"></div>
          <div class="swatch-line" style="background:${t.primary};width:40%"></div>
        </div>
      </div>
      <div class="swatch-footer" style="background:${footerBg};color:${footerText}">
        <span class="swatch-name" style="font-size:13px">${THEME_EMOJIS[id] || ''} ${t.name}</span>
        <span class="swatch-check" style="color:${t.primary}"></span>
      </div>
    `;

    swatch.addEventListener('click', () => selectTheme(id));
    grid.appendChild(swatch);
  }
}

function selectTheme(id) {
  currentThemeId = id;
  applyTheme(id);
  buildThemeGrid();
  scheduleSave();
}

// ── Opacity sliders ────────────────────────────────────────────────────────────

const annSlider  = document.getElementById('annOpacity');
const lineSlider = document.getElementById('lineOpacity');
const annValEl   = document.getElementById('annOpacityVal');
const lineValEl  = document.getElementById('lineOpacityVal');

annSlider.addEventListener('input', () => {
  annValEl.textContent = annSlider.value + '%';
  scheduleSave();
});

lineSlider.addEventListener('input', () => {
  lineValEl.textContent = lineSlider.value + '%';
  scheduleSave();
});

function scheduleSave() {
  if (pendingSaveTimer) clearTimeout(pendingSaveTimer);
  pendingSaveTimer = setTimeout(saveSettings, 600);
}

function saveSettings() {
  const annVal  = parseInt(annSlider.value)  / 100;
  const lineVal = parseInt(lineSlider.value) / 100;
  chrome.storage.local.set({
    [THEME_KEY]:        currentThemeId,
    [ANN_OPACITY_KEY]:  annVal,
    [LINE_OPACITY_KEY]: lineVal,
  }, () => {
    showSaveBanner();
  });
}

function showSaveBanner() {
  const banner = document.getElementById('saveBanner');
  banner.classList.add('show');
  setTimeout(() => banner.classList.remove('show'), 2000);
}

// ── Load all settings on open ─────────────────────────────────────────────────

chrome.storage.local.get([API_KEY_STORAGE, THEME_KEY, ANN_OPACITY_KEY, LINE_OPACITY_KEY, FONT_MODE_KEY], data => {
  // Theme
  currentThemeId = data[THEME_KEY] || 'lavender';
  applyTheme(currentThemeId);
  buildThemeGrid();

  // Font
  applyFont(data[FONT_MODE_KEY] || 'handwritten');

  // Opacity sliders
  const annPct  = Math.round((typeof data[ANN_OPACITY_KEY]  === 'number' ? data[ANN_OPACITY_KEY]  : 0.50) * 100);
  const linePct = Math.round((typeof data[LINE_OPACITY_KEY] === 'number' ? data[LINE_OPACITY_KEY] : 0.30) * 100);
  annSlider.value  = annPct;
  lineSlider.value = linePct;
  annValEl.textContent  = annPct  + '%';
  lineValEl.textContent = linePct + '%';

  // API key
  if (data[API_KEY_STORAGE]) {
    document.getElementById('apiKeyInput').value = data[API_KEY_STORAGE];
    setIndicator(true);
  }
});

// ── API Key management ────────────────────────────────────────────────────────

const input     = document.getElementById('apiKeyInput');
const saveBtn   = document.getElementById('saveBtn');
const clearBtn  = document.getElementById('clearBtn');
const toggleBtn = document.getElementById('toggleBtn');
const statusMsg = document.getElementById('statusMsg');
const keyDot    = document.getElementById('keyDot');
const keyStatus = document.getElementById('keyStatus');

function setIndicator(hasKey) {
  if (hasKey) {
    keyDot.classList.add('active');
    keyStatus.textContent = 'API key is saved ✓';
  } else {
    keyDot.classList.remove('active');
    keyStatus.textContent = 'No API key saved';
  }
}

saveBtn.addEventListener('click', () => {
  const key = input.value.trim();
  if (!key) { showStatus('Please enter an API key.', 'err'); return; }
  chrome.storage.local.set({ [API_KEY_STORAGE]: key }, () => {
    setIndicator(true);
    showStatus('API key saved ✓', 'ok');
  });
});

clearBtn.addEventListener('click', () => {
  chrome.storage.local.remove(API_KEY_STORAGE, () => {
    input.value = '';
    setIndicator(false);
    showStatus('API key cleared.', '');
  });
});

toggleBtn.addEventListener('click', () => {
  if (input.type === 'password') {
    input.type = 'text';
    toggleBtn.textContent = 'Hide';
  } else {
    input.type = 'password';
    toggleBtn.textContent = 'Show';
  }
});

input.addEventListener('keydown', e => { if (e.key === 'Enter') saveBtn.click(); });

function showStatus(msg, type) {
  statusMsg.textContent = msg;
  statusMsg.className   = 'status' + (type ? ' ' + type : '');
  setTimeout(() => { statusMsg.textContent = ''; statusMsg.className = 'status'; }, 3000);
}
