/**
 * injector.ts — Content Script
 *
 * Highlights selected text, shows a notes popup, and persists everything
 * to chrome.storage.local so highlights + notes survive page refreshes.
 */

import { generateXPathFromRange, restoreRangeFromXPath, SerializedRange } from '../utils/xpath.util';

declare const chrome: any;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const HOST_ID           = 'ai-anchor-icon-host';
const POPUP_HOST_ID     = 'ai-chat-popup-host';
const ANNOTATION_SVG_ID = 'ai-annotation-svg';
const FONT_HOST_ID       = 'ai-caveat-font';
const STORAGE_KEY        = 'ai-highlights';
const THEME_KEY          = 'extension-theme';
const ANN_OPACITY_KEY    = 'annotation-opacity';
const LINE_OPACITY_KEY   = 'line-opacity';
const FONT_MODE_KEY      = 'font-mode';

const FONT_HANDWRITTEN = "'Patrick Hand', cursive";
const FONT_NORMAL      = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

const DEBOUNCE_MS  = 150;
const ICON_OFFSET  = 8;
const POPUP_SIZE_KEY = 'popup-size';

// Size presets — [label, width, height]
const SIZE_PRESETS: [string, number, number][] = [
  ['S',  320, 270],
  ['M',  440, 390],
  ['L',  580, 510],
  ['⊞', 720, 620],
];
const DEFAULT_SIZE_IDX = 1; // M

let preferredW = SIZE_PRESETS[DEFAULT_SIZE_IDX][1];
let preferredH = SIZE_PRESETS[DEFAULT_SIZE_IDX][2];
const LABEL_WIDTH  = 172;
const LABEL_RIGHT  = 14;

// ---------------------------------------------------------------------------
// Theme system
// ---------------------------------------------------------------------------

interface ThemeConfig {
  primary:      string;
  primaryLight: string;
  gradient:     string;
  bg:           string;
  card:         string;
  cardRgb:      string;   // RGB of card colour, for rgba() usage
  accent:       string;
  border:       string;
  text:         string;
  textMuted:    string;
  lineColor:    string;
  isDark:       boolean;  // true → dark background (cyber)
}

const THEME_MAP: Record<string, ThemeConfig> = {
  lavender: {
    primary:      '#6c63ff',
    primaryLight: '#a78bfa',
    gradient:     'linear-gradient(135deg,#6c63ff,#a78bfa)',
    bg:           '#f8f7ff',
    card:         '#ffffff',
    cardRgb:      '255,255,255',
    accent:       '#ede9fe',
    border:       '#e0dcfc',
    text:         '#4c4a6d',
    textMuted:    '#9ca3af',
    lineColor:    '#a78bfa',
    isDark:       false,
  },
  honey: {
    primary:      '#d97706',
    primaryLight: '#fbbf24',
    gradient:     'linear-gradient(135deg,#d97706,#fbbf24)',
    bg:           '#fffbeb',
    card:         '#ffffff',
    cardRgb:      '255,255,255',
    accent:       '#fef3c7',
    border:       '#fde68a',
    text:         '#78350f',
    textMuted:    '#b45309',
    lineColor:    '#fbbf24',
    isDark:       false,
  },
  mint: {
    primary:      '#10b981',
    primaryLight: '#6ee7b7',
    gradient:     'linear-gradient(135deg,#059669,#6ee7b7)',
    bg:           '#f0fdf4',
    card:         '#ffffff',
    cardRgb:      '255,255,255',
    accent:       '#d1fae5',
    border:       '#a7f3d0',
    text:         '#065f46',
    textMuted:    '#6b7280',
    lineColor:    '#6ee7b7',
    isDark:       false,
  },
  rose: {
    primary:      '#f43f5e',
    primaryLight: '#fb7185',
    gradient:     'linear-gradient(135deg,#f43f5e,#fb7185)',
    bg:           '#fff1f2',
    card:         '#ffffff',
    cardRgb:      '255,255,255',
    accent:       '#ffe4e6',
    border:       '#fecdd3',
    text:         '#881337',
    textMuted:    '#9f6677',
    lineColor:    '#fb7185',
    isDark:       false,
  },
  cyber: {
    primary:      '#00e5ff',
    primaryLight: '#7b2fff',
    gradient:     'linear-gradient(135deg,#7b2fff,#00e5ff)',
    bg:           '#080818',
    card:         '#10102a',
    cardRgb:      '16,16,42',
    accent:       '#1a1a3a',
    border:       '#2d2d60',
    text:         '#d0e8ff',
    textMuted:    '#5577aa',
    lineColor:    '#00e5ff',
    isDark:       true,
  },
  pencil: {
    primary:      '#555555',
    primaryLight: '#999999',
    gradient:     'linear-gradient(135deg,#555555,#aaaaaa)',
    bg:           '#faf8f4',
    card:         '#ffffff',
    cardRgb:      '255,255,255',
    accent:       '#f0ece6',
    border:       '#d0c8bc',
    text:         '#2a2520',
    textMuted:    '#9a948c',
    lineColor:    '#aaaaaa',
    isDark:       false,
  },
};

// Module-level theme state (loaded once at initInjector time)
let currentTheme: ThemeConfig = THEME_MAP['lavender']!;
let annOpacity  = 0.50;
let lineOpacity = 0.30;
let currentFont = FONT_HANDWRITTEN;

async function loadThemeSettings(): Promise<void> {
  return new Promise(resolve => {
    try {
      chrome.storage.local.get(
        [THEME_KEY, ANN_OPACITY_KEY, LINE_OPACITY_KEY, FONT_MODE_KEY, POPUP_SIZE_KEY],
        (data: any) => {
          const tid    = data?.[THEME_KEY] as string | undefined;
          currentTheme = (tid && THEME_MAP[tid]) ? THEME_MAP[tid]! : THEME_MAP['lavender']!;
          annOpacity   = typeof data?.[ANN_OPACITY_KEY]  === 'number' ? data[ANN_OPACITY_KEY]  : 0.50;
          lineOpacity  = typeof data?.[LINE_OPACITY_KEY] === 'number' ? data[LINE_OPACITY_KEY] : 0.30;
          currentFont  = data?.[FONT_MODE_KEY] === 'normal' ? FONT_NORMAL : FONT_HANDWRITTEN;
          const saved = data?.[POPUP_SIZE_KEY] as { w?: number; h?: number } | undefined;
          if (saved?.w && saved?.h) { preferredW = saved.w; preferredH = saved.h; }
          resolve();
        }
      );
    } catch { resolve(); }
  });
}

function getHighlightStyle(): string {
  return `background:${currentTheme.primary}28!important;` +
    `border-bottom:2px solid ${currentTheme.primary}!important;` +
    `border-radius:2px!important;cursor:pointer!important;` +
    `color:inherit!important;display:inline!important;`;
}

/** Inject Patrick Hand font into the page head for annotation labels. */
function ensureFontLoaded(): void {
  if (document.getElementById(FONT_HOST_ID)) return;
  const link  = document.createElement('link');
  link.id     = FONT_HOST_ID;
  link.rel    = 'stylesheet';
  link.href   = 'https://fonts.googleapis.com/css2?family=Patrick+Hand&display=swap';
  (document.head || document.documentElement).appendChild(link);
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SavedHighlight {
  id:               string;
  url:              string;
  serializedRange:  SerializedRange | null;
  selectedText:     string;
  occurrence:       number;
  note:             string;
  savedAt:          number;
  summary?:         string;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let savedRange: Range | null = null;
let activeResizeObserver: ResizeObserver | null = null; // track popup ResizeObserver for cleanup

const restoredIds   = new Set<string>();
const annotationMap = new Map<string, { pathEl: SVGPathElement; labelEl: HTMLDivElement }>();

// ---------------------------------------------------------------------------
// In-memory cache + serialised storage writes
// ---------------------------------------------------------------------------

let memCache: SavedHighlight[] | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function flushToStorage(): void {
  const snapshot = [...(memCache ?? [])];
  writeQueue = writeQueue.then(() =>
    new Promise<void>(resolve => {
      try {
        chrome.storage.local.set({ [STORAGE_KEY]: snapshot }, () => {
          if (chrome.runtime?.lastError) console.error('[Extension] storage.set error:', chrome.runtime.lastError);
          resolve();
        });
      } catch (e) { console.error('[Extension] storage.set threw:', e); resolve(); }
    })
  );
}

function loadHighlights(): Promise<SavedHighlight[]> {
  if (memCache !== null) return Promise.resolve(memCache);
  return new Promise(resolve => {
    try {
      chrome.storage.local.get(STORAGE_KEY, (data: any) => {
        if (chrome.runtime?.lastError) {
          console.error('[Extension] storage.get error:', chrome.runtime.lastError);
          memCache = [];
        } else {
          if (memCache === null) memCache = data?.[STORAGE_KEY] ?? [];
        }
        resolve(memCache!);
      });
    } catch (e) {
      console.error('[Extension] storage.get threw:', e);
      if (memCache === null) memCache = [];
      resolve(memCache);
    }
  });
}

// ---------------------------------------------------------------------------
// Text-search restoration
// ---------------------------------------------------------------------------

function collectTextNodes(root: Node): { nodes: Text[]; offsets: number[]; fullText: string } {
  const nodes: Text[] = [], offsets: number[] = [];
  let fullText = '';

  function walk(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      offsets.push(fullText.length);
      fullText += (node as Text).nodeValue ?? '';
      nodes.push(node as Text);
      return;
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element, tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return;
      const id = (el as HTMLElement).id;
      if (id === HOST_ID || id === POPUP_HOST_ID || id === ANNOTATION_SVG_ID) return;
    }
    for (const child of Array.from(node.childNodes)) walk(child);
  }
  walk(root);
  return { nodes, offsets, fullText };
}

function nodeAtOffset(nodes: Text[], offsets: number[], pos: number): { node: Text; offset: number } | null {
  if (!nodes.length) return null;
  let lo = 0, hi = nodes.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (offsets[mid] <= pos) lo = mid; else hi = mid - 1;
  }
  return { node: nodes[lo], offset: pos - offsets[lo] };
}

function findTextRange(searchText: string, occurrence = 0): Range | null {
  if (!searchText) return null;
  const { nodes, offsets, fullText } = collectTextNodes(document.body);
  let matchCount = 0, searchPos = 0;
  while (searchPos <= fullText.length - searchText.length) {
    const pos = fullText.indexOf(searchText, searchPos);
    if (pos === -1) break;
    if (matchCount === occurrence) {
      const start = nodeAtOffset(nodes, offsets, pos);
      const end   = nodeAtOffset(nodes, offsets, pos + searchText.length);
      if (!start || !end) return null;
      const range = document.createRange();
      range.setStart(start.node, start.offset);
      range.setEnd(end.node, end.offset);
      return range;
    }
    matchCount++;
    searchPos = pos + 1;
  }
  return null;
}

function countOccurrencesBefore(text: string, range: Range): number {
  const { nodes, offsets, fullText } = collectTextNodes(document.body);
  const startNodeIdx   = nodes.indexOf(range.startContainer as Text);
  if (startNodeIdx === -1) return 0;
  const startPosInFull = offsets[startNodeIdx] + range.startOffset;
  let count = 0, searchPos = 0;
  while (searchPos < startPosInFull) {
    const pos = fullText.indexOf(text, searchPos);
    if (pos === -1 || pos >= startPosInFull) break;
    count++;
    searchPos = pos + 1;
  }
  return count;
}

// ---------------------------------------------------------------------------
// Highlight application
// ---------------------------------------------------------------------------

function makeMarkEl(text: string, id: string): HTMLElement {
  const mark = document.createElement('mark');
  mark.style.cssText           = getHighlightStyle();
  mark.dataset['selectedText'] = text;
  mark.dataset['highlightId']  = id;
  mark.dataset['note']         = '';
  return mark;
}

function applyHighlight(range: Range, text: string, id: string): HTMLElement {
  const common = range.commonAncestorContainer;
  const root   = common.nodeType === Node.TEXT_NODE ? common.parentElement! : (common as Element);

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const overlapping: Text[] = [];
  let n: Node | null;
  while ((n = walker.nextNode())) { if (range.intersectsNode(n)) overlapping.push(n as Text); }
  if (!overlapping.length) return makeMarkEl(text, id);

  let firstMark: HTMLElement | null = null;
  for (const tn of overlapping) {
    const start = tn === range.startContainer ? range.startOffset : 0;
    const end   = tn === range.endContainer   ? range.endOffset   : tn.length;
    if (start >= end) continue;

    const afterNode  = tn.splitText(end);
    const middleNode = tn.splitText(start);
    const m          = makeMarkEl(text, id);
    middleNode.parentNode!.insertBefore(m, middleNode);
    m.appendChild(middleNode);
    if (!tn.length)        tn.remove();
    if (!afterNode.length) afterNode.remove();
    if (!firstMark) firstMark = m;
  }
  return firstMark ?? makeMarkEl(text, id);
}

// ---------------------------------------------------------------------------
// Storage helpers
// ---------------------------------------------------------------------------

function persistHighlight(entry: SavedHighlight): void {
  if (memCache === null) memCache = [];
  const idx = memCache.findIndex(h => h.id === entry.id);
  if (idx >= 0) memCache[idx] = entry; else memCache.push(entry);
  flushToStorage();
}

function persistNoteUpdate(id: string, note: string): void {
  if (memCache === null) memCache = [];
  const idx = memCache.findIndex(h => h.id === id);
  if (idx >= 0) { memCache[idx].note = note; memCache[idx].savedAt = Date.now(); flushToStorage(); }
}

function persistSummaryUpdate(id: string, summary: string): void {
  if (memCache === null) return;
  const idx = memCache.findIndex(h => h.id === id);
  if (idx >= 0) { memCache[idx].summary = summary; flushToStorage(); }
}

function generateSummary(id: string, selectedText: string, note: string): void {
  try {
    chrome.runtime.sendMessage(
      { type: 'GENERATE_SUMMARY', selectedText, note },
      (resp: { ok: boolean; summary?: string }) => {
        if (resp?.ok && resp.summary) persistSummaryUpdate(id, resp.summary);
      }
    );
  } catch { /* no key or offline */ }
}

// ---------------------------------------------------------------------------
// Margin annotation (SVG line + floating label)
// ---------------------------------------------------------------------------

function ensureAnnotationSvg(): SVGSVGElement {
  let svg = document.getElementById(ANNOTATION_SVG_ID) as SVGSVGElement | null;
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = ANNOTATION_SVG_ID;
    Object.assign(svg.style, {
      position: 'fixed', inset: '0', width: '100vw', height: '100vh',
      pointerEvents: 'none', overflow: 'visible', zIndex: '2147483640',
    });
    document.body.appendChild(svg);
  }
  return svg;
}

function updateAnnotationPosition(id: string): void {
  const ann = annotationMap.get(id);
  if (!ann) return;

  const marks = Array.from(document.querySelectorAll<HTMLElement>(`[data-highlight-id="${id}"]`));
  if (!marks.length) return;

  const last = marks[marks.length - 1];
  const r    = last.getBoundingClientRect();
  const sx   = r.right, sy = r.bottom;

  const lx          = window.innerWidth - LABEL_RIGHT - LABEL_WIDTH;
  const labelHeight = ann.labelEl.offsetHeight || 52;
  const ly          = Math.max(8, Math.min(sy - labelHeight / 2, window.innerHeight - labelHeight - 8));
  ann.labelEl.style.top = `${ly}px`;

  const ey   = ly + labelHeight / 2;
  const midX = sx + (lx - sx) * 0.55;
  ann.pathEl.setAttribute('d', `M ${sx} ${sy} C ${midX} ${sy}, ${midX} ${ey}, ${lx} ${ey}`);
}

function createAnnotation(id: string, note: string): void {
  removeAnnotation(id);

  const svg  = ensureAnnotationSvg();
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', currentTheme.lineColor);
  path.setAttribute('stroke-width', '1.5');
  path.setAttribute('stroke-dasharray', '4 3');
  path.setAttribute('opacity', String(lineOpacity));
  svg.appendChild(path);

  const label       = document.createElement('div') as HTMLDivElement;
  const notePreview = note.length > 68 ? note.slice(0, 68) + '…' : note;

  // Use functions so hover handlers always read the *current* opacity (not stale closure)
  const getBg      = () => `rgba(${currentTheme.cardRgb},${annOpacity})`;
  const getHoverBg = () => `rgba(${currentTheme.cardRgb},${Math.min(annOpacity + 0.22, 0.96)})`;
  const getShadow  = () => currentTheme.isDark
    ? `0 0 18px ${currentTheme.primary}30, 0 2px 14px rgba(0,0,0,.6)`
    : `0 2px 16px ${currentTheme.primary}10`;
  const getHoverShadow = () => currentTheme.isDark
    ? `0 0 28px ${currentTheme.primary}55, 0 4px 20px rgba(0,0,0,.7)`
    : `0 4px 22px ${currentTheme.primary}22`;

  Object.assign(label.style, {
    position:             'fixed',
    right:                `${LABEL_RIGHT}px`,
    width:                `${LABEL_WIDTH}px`,
    background:           getBg(),
    backdropFilter:       'blur(14px)',
    WebkitBackdropFilter: 'blur(14px)',
    border:               `1px solid ${currentTheme.primary}22`,
    borderLeft:           `3px solid ${currentTheme.primary}70`,
    borderRadius:         '12px',
    padding:              '7px 8px 7px 10px',
    fontSize:             '13px',
    fontFamily:           currentFont,
    fontWeight:           '600',
    lineHeight:           '1.45',
    color:                currentTheme.text,
    boxShadow:            getShadow(),
    zIndex:               '2147483641',
    cursor:               'pointer',
    display:              'flex',
    alignItems:           'flex-start',
    gap:                  '5px',
    transition:           'box-shadow .2s, background .2s',
  });

  label.dataset['annotationId'] = id;

  const delColor = `${currentTheme.primary}66`;
  label.innerHTML = `
    <span style="flex:1;word-break:break-word;padding-top:1px">${escHtml(notePreview)}</span>
    <button title="Delete" style="
      background:none;border:none;cursor:pointer;
      color:${delColor};font-size:14px;line-height:1;padding:2px 0;flex-shrink:0;
      border-radius:4px;transition:color .15s;font-family:inherit;
    ">✕</button>
  `;

  label.addEventListener('mouseenter', () => {
    label.style.boxShadow  = getHoverShadow();
    label.style.background = getHoverBg();
  });
  label.addEventListener('mouseleave', () => {
    label.style.boxShadow  = getShadow();
    label.style.background = getBg();
  });

  const delBtn = label.querySelector('button')!;
  delBtn.addEventListener('mouseenter', () => { (delBtn as HTMLElement).style.color = '#ef4444'; });
  delBtn.addEventListener('mouseleave', () => { (delBtn as HTMLElement).style.color = delColor;  });
  delBtn.addEventListener('click', e => { e.stopPropagation(); deleteHighlightById(id); });

  label.addEventListener('click', () => {
    const mark = document.querySelector<HTMLElement>(`[data-highlight-id="${id}"]`);
    if (mark) mark.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  document.body.appendChild(label);
  annotationMap.set(id, { pathEl: path, labelEl: label });
  requestAnimationFrame(() => updateAnnotationPosition(id));
}

function removeAnnotation(id: string): void {
  const ann = annotationMap.get(id);
  if (!ann) return;
  ann.pathEl.remove();
  ann.labelEl.remove();
  annotationMap.delete(id);
}

function deleteHighlightById(id: string): void {
  document.querySelectorAll<HTMLElement>(`[data-highlight-id="${id}"]`).forEach(m => {
    const parent = m.parentNode!;
    while (m.firstChild) parent.insertBefore(m.firstChild, m);
    m.remove();
  });
  removeAnnotation(id);
  if (memCache !== null) { memCache = memCache.filter(h => h.id !== id); flushToStorage(); }
  restoredIds.delete(id);
  removeEl(POPUP_HOST_ID);
}

// ---------------------------------------------------------------------------
// Restore saved highlights on page load
// ---------------------------------------------------------------------------

async function restoreSavedHighlights(): Promise<void> {
  let all: SavedHighlight[];
  try { all = await loadHighlights(); } catch { return; }

  const pageUrl = location.href.replace(/\/$/, '');
  for (const h of all.filter(x => x.url.replace(/\/$/, '') === pageUrl)) {
    if (restoredIds.has(h.id)) continue;
    let range: Range | null = null;
    if (h.serializedRange) { try { range = restoreRangeFromXPath(h.serializedRange); } catch { /* fall through */ } }
    if (!range) range = findTextRange(h.selectedText, h.occurrence ?? 0);
    if (!range) continue;

    restoredIds.add(h.id);
    applyHighlight(range, h.selectedText, h.id);
    document.querySelectorAll<HTMLElement>(`[data-highlight-id="${h.id}"]`)
      .forEach(m => { m.dataset['note'] = h.note; });
    if (h.note) createAnnotation(h.id, h.note);
  }
}

// ---------------------------------------------------------------------------
// Popup CSS — Notebook aesthetic
// ---------------------------------------------------------------------------

function buildPopupCSS(t: ThemeConfig): string {
  const f           = currentFont;
  const fontImport  = currentFont === FONT_HANDWRITTEN
    ? `@import url('https://fonts.googleapis.com/css2?family=Patrick+Hand&display=swap');` : '';
  const saveFg  = t.isDark ? t.bg : '#fff';
  const cyberAi = t.isDark ? `${t.primary}cc` : '#fff';
  const paperBg = t.isDark ? t.card : '#fefcf5';
  const inputBg = t.isDark ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.9)';

  return `
    ${fontImport}
    *, *::before, *::after { box-sizing:border-box; margin:0; padding:0; }

    /* host fills whatever size the outer div is */
    .popup {
      width:100%; height:100%;
      display:flex; flex-direction:column;
      background:${t.isDark ? '#0a0a18' : '#e8e4d8'};
      border-radius:10px;
      overflow:hidden;
      box-shadow:0 20px 60px rgba(0,0,0,.28), 0 4px 12px rgba(0,0,0,.14)
                 ${t.isDark ? `, 0 0 40px ${t.primary}18` : ''};
      font-family:${f};
      animation:up .22s cubic-bezier(.22,.68,0,1.2);
    }
    @keyframes up { from{opacity:0;transform:translateY(14px) scale(.95)} to{opacity:1;transform:none} }

    /* ── Spiral binding strip ── */
    .spiral {
      flex-shrink:0; height:13px;
      background:linear-gradient(to bottom, #d0cfc8 0%, #b8b5aa 60%, #ccc8be 100%);
      background-image:
        linear-gradient(to bottom, #d0cfc8 0%, #b8b5aa 60%, #ccc8be 100%),
        radial-gradient(circle at 50% 50%, #555 3px, #909090 3px, #c8c4bc 5px, transparent 5px);
      background-size:100% 100%, 20px 13px;
      background-repeat:no-repeat, repeat-x;
      background-position:0 0, 8px 0;
      border-bottom:1px solid #9a9890;
    }

    /* ── Cover / Header ── */
    .hdr {
      flex-shrink:0;
      display:flex; align-items:center; justify-content:space-between;
      padding:7px 12px;
      background:${t.gradient}; color:#fff;
      cursor:grab; user-select:none;
      ${t.isDark ? `box-shadow:inset 0 -1px 0 ${t.primary}44;` : ''}
    }
    .hdr:active { cursor:grabbing; }
    .title { font-size:15px; font-weight:700; pointer-events:none; letter-spacing:.2px; }
    .hdr-right { display:flex; align-items:center; gap:6px; flex-shrink:0; }

    /* ── Size buttons ── */
    .size-btns { display:flex; gap:3px; }
    .sz-btn {
      padding:2px 6px;
      background:rgba(255,255,255,.18); border:1px solid rgba(255,255,255,.28);
      border-radius:4px; color:#fff; font-size:10px; font-family:monospace;
      cursor:pointer; font-weight:700; line-height:1.5;
      transition:background .12s; pointer-events:auto;
    }
    .sz-btn:hover  { background:rgba(255,255,255,.32); }
    .sz-btn.active { background:rgba(255,255,255,.5); border-color:rgba(255,255,255,.8); }

    .close {
      background:none; border:none; color:rgba(255,255,255,.8);
      font-size:18px; cursor:pointer; line-height:1; padding:0 2px;
      font-family:inherit; transition:color .12s; pointer-events:auto;
    }
    .close:hover { color:#fff; }

    /* ── Highlighted-text quote bar ── */
    .quote {
      flex-shrink:0;
      padding:5px 12px 5px 14px;
      background:${t.isDark ? 'rgba(255,255,200,.06)' : '#fffde8'};
      border-left:4px solid ${t.primary};
      border-bottom:1px solid ${t.border};
      font-size:12px; color:${t.text};
      line-height:1.5; font-style:italic; font-weight:600;
      max-height:52px; overflow-y:auto; word-break:break-word;
    }

    /* ── Body — flex column, no lines, single scroll via textarea ── */
    .body {
      flex:1; display:flex; flex-direction:column; min-height:0;
      overflow:hidden;
      padding:8px 12px 6px 12px;
      background-color:${paperBg};
    }
    .ai-row { display:flex; gap:6px; margin-bottom:4px; flex-shrink:0; }
    .ai-input {
      flex:1; padding:5px 10px;
      border:1.5px solid ${t.border}; border-radius:7px;
      font-size:13px; font-family:${f}; font-weight:600; outline:none;
      transition:border-color .15s; color:${t.text}; background:${inputBg};
    }
    .ai-input:focus { border-color:${t.primary}; }
    .ai-input::placeholder { color:${t.textMuted}; font-style:italic; }
    .ai-btn {
      padding:5px 12px; background:${t.primary}; color:${cyberAi};
      border:none; border-radius:7px; font-size:13px;
      font-family:${f}; font-weight:700; cursor:pointer; white-space:nowrap;
      transition:filter .12s; ${t.isDark ? `box-shadow:0 0 10px ${t.primary}44;` : ''}
    }
    .ai-btn:hover:not(:disabled) { filter:brightness(1.1); }
    .ai-btn:disabled { opacity:.4; cursor:default; }
    .ai-status { font-size:11px; color:${t.textMuted}; margin-bottom:4px; min-height:14px;
      line-height:1.4; font-weight:600; flex-shrink:0; }
    .ai-status.err { color:#f87171; }
    .ai-status.ok  { color:${t.isDark ? '#4ade80' : '#16a34a'}; }

    /* textarea fills ALL remaining body space — single scrollbar here */
    textarea {
      flex:1; display:block; width:100%; min-height:0;
      padding:8px 10px;
      border:1.5px solid ${t.border}; border-radius:8px;
      outline:none; resize:none;
      overflow-y:auto; overflow-x:hidden;
      font-size:14px; font-family:${f}; font-weight:600;
      line-height:1.65;
      color:${t.text}; background:${inputBg};
    }
    textarea::placeholder { color:${t.textMuted}; font-style:italic; }

    /* ── Actions bar ── */
    .actions {
      flex-shrink:0;
      display:flex; align-items:center; gap:8px;
      padding:6px 14px 7px 14px;
      background:${t.isDark ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.03)'};
      border-top:1px solid ${t.border};
    }
    .save {
      padding:5px 18px; background:${t.primary}; color:${saveFg};
      border:none; border-radius:8px; font-size:14px;
      font-family:${f}; font-weight:700; cursor:pointer;
      transition:filter .12s; ${t.isDark ? `box-shadow:0 0 12px ${t.primary}44;` : ''}
    }
    .save:hover:not(:disabled) { filter:brightness(1.1); }
    .save:disabled { opacity:.4; cursor:default; }
    .del-hl {
      padding:5px 11px; background:none; color:#f87171;
      border:1.5px solid #fca5a5; border-radius:8px;
      font-size:13px; font-family:${f}; font-weight:600; cursor:pointer; margin-left:auto;
      transition:background .12s;
    }
    .del-hl:hover { background:${t.isDark ? '#3a1010' : '#fef2f2'}; }
  `;
}

// ---------------------------------------------------------------------------
// Anchor icon (Shadow DOM)
// ---------------------------------------------------------------------------

function injectAnchorIcon(rect: DOMRect): void {
  removeEl(HOST_ID);
  const host = document.createElement('div');
  host.id = HOST_ID;
  Object.assign(host.style, {
    all: 'initial', position: 'fixed',
    top:  `${rect.bottom + ICON_OFFSET}px`,
    left: `${rect.right  + ICON_OFFSET}px`,
    width: '34px', height: '34px',
    zIndex: '2147483647', pointerEvents: 'auto',
  });

  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      button {
        position:absolute; top:0; left:0;
        display:flex; align-items:center; justify-content:center;
        width:34px; height:34px; border-radius:50%; border:none;
        background:${currentTheme.gradient}; color:#fff; font-size:16px;
        cursor:pointer; font-family:${currentFont}; font-weight:700;
        box-shadow:0 3px 14px ${currentTheme.primary}55;
        transition:transform .15s, box-shadow .15s;
      }
      button:hover { transform:scale(1.15); box-shadow:0 5px 20px ${currentTheme.primary}99; ${currentTheme.isDark ? `0 0 30px ${currentTheme.primary}66;` : ''} }
    </style>
    <button title="Add note">✦</button>
  `;
  shadow.querySelector('button')!.addEventListener('mousedown', e => e.stopPropagation());
  shadow.querySelector('button')!.addEventListener('click', e => { e.stopPropagation(); handleIconClick(); });
  document.body.appendChild(host);
}

// ---------------------------------------------------------------------------
// Popup (Shadow DOM)
// ---------------------------------------------------------------------------

function injectPopup(
  viewportRect: DOMRect,
  selectedText: string,
  pendingRange: Range | null,
  hlId: string,
  hlSR: SerializedRange | null,
  hlOccurrence: number,
  noteText = '',
): void {
  removeEl(POPUP_HOST_ID);

  const isNew   = pendingRange !== null;
  const pw      = preferredW;
  const ph      = preferredH;

  // Existing highlights: center on screen. New highlights: position near the text.
  let left: number, top: number;
  if (!isNew) {
    left = Math.max(8, Math.round((window.innerWidth  - pw) / 2));
    top  = Math.max(8, Math.round((window.innerHeight - ph) / 2));
  } else {
    const cx  = viewportRect.left + viewportRect.width / 2;
    const maxL = window.innerWidth - pw - LABEL_WIDTH - LABEL_RIGHT - 8;
    left = Math.max(8, Math.min(cx - pw / 2, maxL));
    const aboveTop = viewportRect.top - ph - 12;
    const belowTop = viewportRect.bottom + 8;
    // Prefer above if it fits; fall back to below; clamp so popup never leaves viewport
    top = aboveTop >= 8
      ? aboveTop
      : Math.min(belowTop, window.innerHeight - ph - 8);
    top = Math.max(8, top);
  }

  const host = document.createElement('div');
  host.id = POPUP_HOST_ID;
  Object.assign(host.style, {
    all: 'initial', position: 'fixed',
    top: `${top}px`, left: `${left}px`,
    width: `${pw}px`, height: `${ph}px`,
    minWidth: '280px', minHeight: '200px',
    maxWidth: '860px',
    resize: 'both', overflow: 'hidden',
    zIndex: '2147483646', pointerEvents: 'auto',
  });

  const shadow   = host.attachShadow({ mode: 'open' });
  const snippet  = escHtml(selectedText.slice(0, 120));
  const ellipsis = selectedText.length > 120 ? '…' : '';

  const sizeBtnsHtml = SIZE_PRESETS.map(([label, w, h]) =>
    `<button class="sz-btn${w === pw ? ' active' : ''}" data-w="${w}" data-h="${h}">${label}</button>`
  ).join('');

  shadow.innerHTML = `
    <style>${buildPopupCSS(currentTheme)}</style>
    <div class="popup">
      <div class="spiral"></div>
      <div class="hdr">
        <span class="title">✦ ${isNew ? 'Add Note' : 'Edit Note'}</span>
        <div class="hdr-right">
          <div class="size-btns">${sizeBtnsHtml}</div>
          <button class="close">×</button>
        </div>
      </div>
      <div class="quote">"${snippet}${ellipsis}"</div>
      <div class="body">
        <div class="ai-row">
          <input class="ai-input" type="text" placeholder="Ask AI about this…" />
          <button class="ai-btn">Ask AI</button>
        </div>
        <div class="ai-status"></div>
        <textarea placeholder="Write your note here…">${escHtml(noteText)}</textarea>
      </div>
      <div class="actions">
        <button class="save" ${noteText.trim() ? '' : 'disabled'}>Save Note</button>
        ${!isNew ? '<button class="del-hl">Delete</button>' : ''}
      </div>
    </div>
  `;

  const ta       = shadow.querySelector('textarea')!    as HTMLTextAreaElement;
  const saveBtn  = shadow.querySelector('.save')!       as HTMLButtonElement;
  const aiInput  = shadow.querySelector('.ai-input')!   as HTMLInputElement;
  const askBtn   = shadow.querySelector('.ai-btn')!     as HTMLButtonElement;
  const aiStatus = shadow.querySelector('.ai-status')!  as HTMLElement;
  const delBtn   = shadow.querySelector('.del-hl')      as HTMLButtonElement | null;

  ta.addEventListener('input', () => { saveBtn.disabled = ta.value.trim().length === 0; });
  shadow.querySelector('.close')!.addEventListener('click', () => { ro.disconnect(); removeEl(POPUP_HOST_ID); });

  // Size preset buttons
  shadow.querySelectorAll<HTMLButtonElement>('.sz-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const w = parseInt(btn.dataset['w'] ?? '440');
      const h = parseInt(btn.dataset['h'] ?? '390');
      preferredW = w; preferredH = h;
      host.style.width  = `${w}px`;
      host.style.height = `${h}px`;
      shadow.querySelectorAll('.sz-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      try { chrome.storage.local.set({ [POPUP_SIZE_KEY]: { w, h } }); } catch { /* ok */ }
    });
  });

  // Persist manual resize (drag handle) — debounced
  // Disconnect any previous observer before creating a new one
  if (activeResizeObserver) { activeResizeObserver.disconnect(); activeResizeObserver = null; }
  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  const ro = new ResizeObserver(() => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const w = host.offsetWidth;
      const h = host.offsetHeight;
      if (w > 0 && h > 0) {
        preferredW = w; preferredH = h;
        // Clear active state on preset buttons since size is now custom
        shadow.querySelectorAll('.sz-btn').forEach(b => {
          const bw = parseInt((b as HTMLElement).dataset['w'] ?? '0');
          const bh = parseInt((b as HTMLElement).dataset['h'] ?? '0');
          b.classList.toggle('active', bw === w && bh === h);
        });
        try { chrome.storage.local.set({ [POPUP_SIZE_KEY]: { w, h } }); } catch { /* ok */ }
      }
    }, 400);
  });
  ro.observe(host);
  activeResizeObserver = ro;

  // Ask AI
  askBtn.addEventListener('click', async () => {
    const prompt = aiInput.value.trim();
    if (!prompt) {
      aiStatus.className   = 'ai-status err';
      aiStatus.textContent = 'Please enter a question first.';
      return;
    }
    askBtn.disabled = true;
    aiStatus.className   = 'ai-status';
    aiStatus.textContent = 'Thinking…';

    try {
      const response = await new Promise<{ ok: boolean; reply?: string; error?: string }>(
        resolve => chrome.runtime.sendMessage({ type: 'ASK_AI', selectedText, prompt }, resolve)
      );
      if (!response.ok) {
        throw new Error(response.error === 'NO_KEY'
          ? 'No API key — open Settings to add one.'
          : (response.error ?? 'Unknown error'));
      }
      const reply = response.reply ?? '';
      if (!reply) throw new Error('Empty response from API.');
      ta.value             = reply;
      saveBtn.disabled     = false;
      aiStatus.className   = 'ai-status ok';
      aiStatus.textContent = 'Response ready — review and save!';
    } catch (e: any) {
      aiStatus.className   = 'ai-status err';
      aiStatus.textContent = `Error: ${e.message}`;
    } finally { askBtn.disabled = false; }
  });

  aiInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); askBtn.click(); } });

  // Save Note
  saveBtn.addEventListener('click', () => {
    const note = ta.value.trim();
    if (!note) return;

    if (isNew && pendingRange) {
      applyHighlight(pendingRange, selectedText, hlId);
      restoredIds.add(hlId);
      persistHighlight({
        id: hlId, url: location.href, serializedRange: hlSR,
        selectedText, occurrence: hlOccurrence, note, savedAt: Date.now(),
      });
    } else {
      document.querySelectorAll<HTMLElement>(`[data-highlight-id="${hlId}"]`)
        .forEach(m => { m.dataset['note'] = note; });
      persistNoteUpdate(hlId, note);
    }

    createAnnotation(hlId, note);
    // Only auto-generate summary on first save to avoid redundant API calls on edits
    if (isNew) generateSummary(hlId, selectedText, note);
    removeEl(POPUP_HOST_ID);
  });

  delBtn?.addEventListener('click', () => deleteHighlightById(hlId));
  host.addEventListener('keydown', e => e.stopPropagation());

  // ── Drag by header ────────────────────────────────────────────────────────
  const hdrEl = shadow.querySelector('.hdr') as HTMLElement;
  hdrEl.addEventListener('mousedown', (e: MouseEvent) => {
    const target = e.target as Element;
    if (target.closest('.close') || target.closest('.sz-btn')) return;
    e.preventDefault();

    const startX    = e.clientX;
    const startY    = e.clientY;
    const startLeft = parseFloat(host.style.left) || 0;
    const startTop  = parseFloat(host.style.top)  || 0;

    const onMove = (me: MouseEvent) => {
      const newLeft = Math.max(0, Math.min(
        startLeft + (me.clientX - startX),
        window.innerWidth  - (parseFloat(host.style.width) || preferredW) - 4,
      ));
      const newTop = Math.max(0, Math.min(
        startTop  + (me.clientY - startY),
        window.innerHeight - 80,
      ));
      host.style.left = `${newLeft}px`;
      host.style.top  = `${newTop}px`;
    };

    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup',   onUp);
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup',   onUp);
  });

  document.body.appendChild(host);
  setTimeout(() => ta.focus(), 60);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function escHtml(s: string): string {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function getSelectionRect(): DOMRect | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !sel.toString().trim()) return null;
  const r = sel.getRangeAt(0).getBoundingClientRect();
  return (r.width > 0 || r.height > 0) ? r : null;
}

function removeEl(id: string): void {
  document.getElementById(id)?.remove();
  // Disconnect the popup ResizeObserver whenever the popup is removed by any path
  if (id === POPUP_HOST_ID && activeResizeObserver) {
    activeResizeObserver.disconnect();
    activeResizeObserver = null;
  }
}

function isInsideEl(event: Event, id: string): boolean {
  const el = document.getElementById(id);
  return !!el && event.composedPath().includes(el);
}

function getHighlightMark(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  return target.closest('[data-highlight-id]') as HTMLElement | null;
}

// ---------------------------------------------------------------------------
// Core click handler
// ---------------------------------------------------------------------------

function handleIconClick(): void {
  if (!savedRange) return;
  const text = savedRange.toString().trim();
  if (!text) return;

  const rangeRect = savedRange.getBoundingClientRect();
  const id        = `hl-${Date.now()}`;

  let occurrence = 0;
  try { occurrence = countOccurrencesBefore(text, savedRange); } catch { /* ok */ }

  let sr: SerializedRange | null = null;
  try { sr = generateXPathFromRange(savedRange); } catch { /* text search fallback */ }

  const capturedRange = savedRange;
  savedRange = null;
  removeEl(HOST_ID);
  injectPopup(rangeRect, text, capturedRange, id, sr, occurrence);
}

// ---------------------------------------------------------------------------
// Event handlers
// ---------------------------------------------------------------------------

function onMouseUp(event: MouseEvent): void {
  if (isInsideEl(event, HOST_ID)) return;
  const sel  = window.getSelection();
  const live = sel && sel.rangeCount > 0 && sel.toString().trim().length > 0;
  savedRange = live ? sel!.getRangeAt(0).cloneRange() : null;
  const rect = getSelectionRect();

  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    removeEl(HOST_ID);
    if (rect) injectAnchorIcon(rect);
  }, DEBOUNCE_MS);
}

function onMouseDown(event: MouseEvent): void {
  if (isInsideEl(event, HOST_ID)) return;
  const clickedAnnotationLabel = (event.target instanceof Element) &&
    !!event.target.closest('[data-annotation-id]');
  if (!isInsideEl(event, POPUP_HOST_ID) && !getHighlightMark(event.target) && !clickedAnnotationLabel) {
    removeEl(POPUP_HOST_ID);
  }
  if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null; }
  removeEl(HOST_ID);
}

function onClickHighlight(event: Event): void {
  const mark = getHighlightMark(event.target);
  if (!mark) return;
  const text   = mark.dataset['selectedText'] ?? mark.textContent?.trim() ?? '';
  const id     = mark.dataset['highlightId']  ?? '';
  const cached = memCache?.find(h => h.id === id);
  const note   = cached?.note ?? mark.dataset['note'] ?? '';
  injectPopup(mark.getBoundingClientRect(), text, null, id, null, 0, note);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function initInjector(): void {
  ensureFontLoaded();

  // Load theme before restoring highlights so colours are correct
  loadThemeSettings().then(() => {
    restoreSavedHighlights();
    setTimeout(() => restoreSavedHighlights(), 1000);
    setTimeout(() => restoreSavedHighlights(), 3000);
  });

  const updateAll = (): void => { for (const id of annotationMap.keys()) updateAnnotationPosition(id); };
  window.addEventListener('scroll', updateAll, { passive: true });
  window.addEventListener('resize', updateAll, { passive: true });

  // Live-update theme/opacity/font when settings change in the Options page
  try {
    chrome.storage.onChanged.addListener((changes: any, area: string) => {
      if (area !== 'local') return;

      let themeChanged = false;

      // Check if theme actually switched to a different value
      if (changes[THEME_KEY]) {
        const tid = changes[THEME_KEY].newValue as string;
        const next = THEME_MAP[tid];
        if (next && next !== currentTheme) { currentTheme = next; themeChanged = true; }
      }

      // Check font change
      if (changes[FONT_MODE_KEY]) {
        currentFont = changes[FONT_MODE_KEY].newValue === 'normal' ? FONT_NORMAL : FONT_HANDWRITTEN;
        themeChanged = true;
      }

      // Always pick up fresh opacity values
      if (typeof changes[ANN_OPACITY_KEY]?.newValue === 'number') {
        annOpacity = changes[ANN_OPACITY_KEY].newValue;
      }
      if (typeof changes[LINE_OPACITY_KEY]?.newValue === 'number') {
        lineOpacity = changes[LINE_OPACITY_KEY].newValue;
      }

      if (themeChanged) {
        // Theme/font changed — full rebuild so colours update
        document.querySelectorAll<HTMLElement>('[data-highlight-id]').forEach(m => {
          m.style.cssText = getHighlightStyle();
        });
        const ids = Array.from(annotationMap.keys());
        for (const id of ids) {
          const cached = memCache?.find(h => h.id === id);
          if (cached?.note) createAnnotation(id, cached.note);
          // if no cached note, leave the annotation as-is
        }
      } else {
        // Opacity-only: directly mutate existing elements — no rebuild needed
        for (const ann of annotationMap.values()) {
          ann.labelEl.style.background = `rgba(${currentTheme.cardRgb},${annOpacity})`;
          ann.pathEl.setAttribute('opacity', String(lineOpacity));
        }
      }
    });
  } catch { /* storage API unavailable */ }

  document.addEventListener('mouseup',   onMouseUp);
  document.addEventListener('mousedown', onMouseDown);
  document.addEventListener('click',     onClickHighlight);
}

export function destroyInjector(): void {
  if (debounceTimer) { clearTimeout(debounceTimer); debounceTimer = null; }
  document.removeEventListener('mouseup',   onMouseUp);
  document.removeEventListener('mousedown', onMouseDown);
  document.removeEventListener('click',     onClickHighlight);
  removeEl(HOST_ID);
  removeEl(POPUP_HOST_ID);
  removeEl(ANNOTATION_SVG_ID);
  removeEl(FONT_HOST_ID);
  for (const id of annotationMap.keys()) removeAnnotation(id);
  savedRange = null;
}
