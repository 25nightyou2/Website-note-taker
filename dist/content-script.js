"use strict";
(() => {
  // src/utils/xpath.util.ts
  function getSameTagSiblingIndex(element) {
    const tagName = element.tagName;
    const allSiblings = Array.from(element.parentElement?.children ?? []);
    const sameTagSiblings = allSiblings.filter((sibling) => sibling.tagName === tagName);
    const indexAmongSameTag = sameTagSiblings.indexOf(element);
    return indexAmongSameTag + 1;
  }
  function getTextNodeSiblingIndex(textNode) {
    const parentChildNodes = Array.from(textNode.parentNode?.childNodes ?? []);
    const textSiblings = parentChildNodes.filter((node) => node.nodeType === Node.TEXT_NODE);
    const indexAmongTextSiblings = textSiblings.indexOf(textNode);
    return indexAmongTextSiblings + 1;
  }
  function buildElementXPath(element) {
    const segments = [];
    let current = element;
    while (current !== null && current.nodeType === Node.ELEMENT_NODE) {
      const tagName = current.tagName.toLowerCase();
      const index = getSameTagSiblingIndex(current);
      segments.unshift(`${tagName}[${index}]`);
      current = current.parentElement;
    }
    return "/" + segments.join("/");
  }
  function buildNodeXPath(node) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      return buildElementXPath(node);
    }
    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node;
      const parentElement = textNode.parentElement;
      if (!parentElement) {
        throw new Error("[xpath.util] Text node has no parent element.");
      }
      const parentXPath = buildElementXPath(parentElement);
      const textIndex = getTextNodeSiblingIndex(textNode);
      return `${parentXPath}/text()[${textIndex}]`;
    }
    throw new Error(`[xpath.util] Unsupported node type: ${node.nodeType}`);
  }
  function resolveXPath(xpath) {
    try {
      const result = document.evaluate(
        xpath,
        document,
        null,
        XPathResult.FIRST_ORDERED_NODE_TYPE,
        null
      );
      return result.singleNodeValue;
    } catch (error) {
      console.debug("[xpath.util] Failed to evaluate XPath:", xpath, error);
      return null;
    }
  }
  function generateXPathFromRange(range) {
    const startXPath = buildNodeXPath(range.startContainer);
    const endXPath = buildNodeXPath(range.endContainer);
    return {
      startXPath,
      startOffset: range.startOffset,
      endXPath,
      endOffset: range.endOffset
    };
  }
  function restoreRangeFromXPath(serialized) {
    const startNode = resolveXPath(serialized.startXPath);
    const endNode = resolveXPath(serialized.endXPath);
    if (!startNode || !endNode) {
      console.debug("[xpath.util] Could not restore Range: one or both nodes not found.", {
        startXPath: serialized.startXPath,
        endXPath: serialized.endXPath
      });
      return null;
    }
    const maxStartOffset = startNode.nodeType === Node.TEXT_NODE ? startNode.length : startNode.childNodes.length;
    const maxEndOffset = endNode.nodeType === Node.TEXT_NODE ? endNode.length : endNode.childNodes.length;
    const clampedStartOffset = Math.min(serialized.startOffset, maxStartOffset);
    const clampedEndOffset = Math.min(serialized.endOffset, maxEndOffset);
    const range = document.createRange();
    range.setStart(startNode, clampedStartOffset);
    range.setEnd(endNode, clampedEndOffset);
    return range;
  }

  // src/content/injector.ts
  var HOST_ID = "ai-anchor-icon-host";
  var POPUP_HOST_ID = "ai-chat-popup-host";
  var ANNOTATION_SVG_ID = "ai-annotation-svg";
  var FONT_HOST_ID = "ai-caveat-font";
  var STORAGE_KEY = "ai-highlights";
  var THEME_KEY = "extension-theme";
  var ANN_OPACITY_KEY = "annotation-opacity";
  var LINE_OPACITY_KEY = "line-opacity";
  var FONT_MODE_KEY = "font-mode";
  var FONT_HANDWRITTEN = "'Patrick Hand', cursive";
  var FONT_NORMAL = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  var DEBOUNCE_MS = 150;
  var ICON_OFFSET = 8;
  var POPUP_SIZE_KEY = "popup-size";
  var SIZE_PRESETS = [
    ["S", 320, 270],
    ["M", 440, 390],
    ["L", 580, 510],
    ["\u229E", 720, 620]
  ];
  var DEFAULT_SIZE_IDX = 1;
  var preferredW = SIZE_PRESETS[DEFAULT_SIZE_IDX][1];
  var preferredH = SIZE_PRESETS[DEFAULT_SIZE_IDX][2];
  var LABEL_WIDTH = 172;
  var LABEL_RIGHT = 14;
  var THEME_MAP = {
    lavender: {
      primary: "#6c63ff",
      primaryLight: "#a78bfa",
      gradient: "linear-gradient(135deg,#6c63ff,#a78bfa)",
      bg: "#f8f7ff",
      card: "#ffffff",
      cardRgb: "255,255,255",
      accent: "#ede9fe",
      border: "#e0dcfc",
      text: "#4c4a6d",
      textMuted: "#9ca3af",
      lineColor: "#a78bfa",
      isDark: false
    },
    honey: {
      primary: "#d97706",
      primaryLight: "#fbbf24",
      gradient: "linear-gradient(135deg,#d97706,#fbbf24)",
      bg: "#fffbeb",
      card: "#ffffff",
      cardRgb: "255,255,255",
      accent: "#fef3c7",
      border: "#fde68a",
      text: "#78350f",
      textMuted: "#b45309",
      lineColor: "#fbbf24",
      isDark: false
    },
    mint: {
      primary: "#10b981",
      primaryLight: "#6ee7b7",
      gradient: "linear-gradient(135deg,#059669,#6ee7b7)",
      bg: "#f0fdf4",
      card: "#ffffff",
      cardRgb: "255,255,255",
      accent: "#d1fae5",
      border: "#a7f3d0",
      text: "#065f46",
      textMuted: "#6b7280",
      lineColor: "#6ee7b7",
      isDark: false
    },
    rose: {
      primary: "#f43f5e",
      primaryLight: "#fb7185",
      gradient: "linear-gradient(135deg,#f43f5e,#fb7185)",
      bg: "#fff1f2",
      card: "#ffffff",
      cardRgb: "255,255,255",
      accent: "#ffe4e6",
      border: "#fecdd3",
      text: "#881337",
      textMuted: "#9f6677",
      lineColor: "#fb7185",
      isDark: false
    },
    cyber: {
      primary: "#00e5ff",
      primaryLight: "#7b2fff",
      gradient: "linear-gradient(135deg,#7b2fff,#00e5ff)",
      bg: "#080818",
      card: "#10102a",
      cardRgb: "16,16,42",
      accent: "#1a1a3a",
      border: "#2d2d60",
      text: "#d0e8ff",
      textMuted: "#5577aa",
      lineColor: "#00e5ff",
      isDark: true
    },
    pencil: {
      primary: "#555555",
      primaryLight: "#999999",
      gradient: "linear-gradient(135deg,#555555,#aaaaaa)",
      bg: "#faf8f4",
      card: "#ffffff",
      cardRgb: "255,255,255",
      accent: "#f0ece6",
      border: "#d0c8bc",
      text: "#2a2520",
      textMuted: "#9a948c",
      lineColor: "#aaaaaa",
      isDark: false
    }
  };
  var currentTheme = THEME_MAP["lavender"];
  var annOpacity = 0.5;
  var lineOpacity = 0.3;
  var currentFont = FONT_HANDWRITTEN;
  async function loadThemeSettings() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(
          [THEME_KEY, ANN_OPACITY_KEY, LINE_OPACITY_KEY, FONT_MODE_KEY, POPUP_SIZE_KEY],
          (data) => {
            const tid = data?.[THEME_KEY];
            currentTheme = tid && THEME_MAP[tid] ? THEME_MAP[tid] : THEME_MAP["lavender"];
            annOpacity = typeof data?.[ANN_OPACITY_KEY] === "number" ? data[ANN_OPACITY_KEY] : 0.5;
            lineOpacity = typeof data?.[LINE_OPACITY_KEY] === "number" ? data[LINE_OPACITY_KEY] : 0.3;
            currentFont = data?.[FONT_MODE_KEY] === "normal" ? FONT_NORMAL : FONT_HANDWRITTEN;
            const saved = data?.[POPUP_SIZE_KEY];
            if (saved?.w && saved?.h) {
              preferredW = saved.w;
              preferredH = saved.h;
            }
            resolve();
          }
        );
      } catch {
        resolve();
      }
    });
  }
  function getHighlightStyle() {
    return `background:${currentTheme.primary}28!important;border-bottom:2px solid ${currentTheme.primary}!important;border-radius:2px!important;cursor:pointer!important;color:inherit!important;display:inline!important;`;
  }
  function ensureFontLoaded() {
    if (document.getElementById(FONT_HOST_ID))
      return;
    const link = document.createElement("link");
    link.id = FONT_HOST_ID;
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Patrick+Hand&display=swap";
    (document.head || document.documentElement).appendChild(link);
  }
  var debounceTimer = null;
  var savedRange = null;
  var activeResizeObserver = null;
  var restoredIds = /* @__PURE__ */ new Set();
  var annotationMap = /* @__PURE__ */ new Map();
  var memCache = null;
  var writeQueue = Promise.resolve();
  function flushToStorage() {
    const snapshot = [...memCache ?? []];
    writeQueue = writeQueue.then(
      () => new Promise((resolve) => {
        try {
          chrome.storage.local.set({ [STORAGE_KEY]: snapshot }, () => {
            if (chrome.runtime?.lastError)
              console.error("[Extension] storage.set error:", chrome.runtime.lastError);
            resolve();
          });
        } catch (e) {
          console.error("[Extension] storage.set threw:", e);
          resolve();
        }
      })
    );
  }
  function loadHighlights() {
    if (memCache !== null)
      return Promise.resolve(memCache);
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(STORAGE_KEY, (data) => {
          if (chrome.runtime?.lastError) {
            console.error("[Extension] storage.get error:", chrome.runtime.lastError);
            memCache = [];
          } else {
            if (memCache === null)
              memCache = data?.[STORAGE_KEY] ?? [];
          }
          resolve(memCache);
        });
      } catch (e) {
        console.error("[Extension] storage.get threw:", e);
        if (memCache === null)
          memCache = [];
        resolve(memCache);
      }
    });
  }
  function collectTextNodes(root) {
    const nodes = [], offsets = [];
    let fullText = "";
    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        offsets.push(fullText.length);
        fullText += node.nodeValue ?? "";
        nodes.push(node);
        return;
      }
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node, tag = el.tagName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT")
          return;
        const id = el.id;
        if (id === HOST_ID || id === POPUP_HOST_ID || id === ANNOTATION_SVG_ID)
          return;
      }
      for (const child of Array.from(node.childNodes))
        walk(child);
    }
    walk(root);
    return { nodes, offsets, fullText };
  }
  function nodeAtOffset(nodes, offsets, pos) {
    if (!nodes.length)
      return null;
    let lo = 0, hi = nodes.length - 1;
    while (lo < hi) {
      const mid = lo + hi + 1 >> 1;
      if (offsets[mid] <= pos)
        lo = mid;
      else
        hi = mid - 1;
    }
    return { node: nodes[lo], offset: pos - offsets[lo] };
  }
  function findTextRange(searchText, occurrence = 0) {
    if (!searchText)
      return null;
    const { nodes, offsets, fullText } = collectTextNodes(document.body);
    let matchCount = 0, searchPos = 0;
    while (searchPos <= fullText.length - searchText.length) {
      const pos = fullText.indexOf(searchText, searchPos);
      if (pos === -1)
        break;
      if (matchCount === occurrence) {
        const start = nodeAtOffset(nodes, offsets, pos);
        const end = nodeAtOffset(nodes, offsets, pos + searchText.length);
        if (!start || !end)
          return null;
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
  function countOccurrencesBefore(text, range) {
    const { nodes, offsets, fullText } = collectTextNodes(document.body);
    const startNodeIdx = nodes.indexOf(range.startContainer);
    if (startNodeIdx === -1)
      return 0;
    const startPosInFull = offsets[startNodeIdx] + range.startOffset;
    let count = 0, searchPos = 0;
    while (searchPos < startPosInFull) {
      const pos = fullText.indexOf(text, searchPos);
      if (pos === -1 || pos >= startPosInFull)
        break;
      count++;
      searchPos = pos + 1;
    }
    return count;
  }
  function makeMarkEl(text, id) {
    const mark = document.createElement("mark");
    mark.style.cssText = getHighlightStyle();
    mark.dataset["selectedText"] = text;
    mark.dataset["highlightId"] = id;
    mark.dataset["note"] = "";
    return mark;
  }
  function applyHighlight(range, text, id) {
    const common = range.commonAncestorContainer;
    const root = common.nodeType === Node.TEXT_NODE ? common.parentElement : common;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const overlapping = [];
    let n;
    while (n = walker.nextNode()) {
      if (range.intersectsNode(n))
        overlapping.push(n);
    }
    if (!overlapping.length)
      return makeMarkEl(text, id);
    let firstMark = null;
    for (const tn of overlapping) {
      const start = tn === range.startContainer ? range.startOffset : 0;
      const end = tn === range.endContainer ? range.endOffset : tn.length;
      if (start >= end)
        continue;
      const afterNode = tn.splitText(end);
      const middleNode = tn.splitText(start);
      const m = makeMarkEl(text, id);
      middleNode.parentNode.insertBefore(m, middleNode);
      m.appendChild(middleNode);
      if (!tn.length)
        tn.remove();
      if (!afterNode.length)
        afterNode.remove();
      if (!firstMark)
        firstMark = m;
    }
    return firstMark ?? makeMarkEl(text, id);
  }
  function persistHighlight(entry) {
    if (memCache === null)
      memCache = [];
    const idx = memCache.findIndex((h) => h.id === entry.id);
    if (idx >= 0)
      memCache[idx] = entry;
    else
      memCache.push(entry);
    flushToStorage();
  }
  function persistNoteUpdate(id, note) {
    if (memCache === null)
      memCache = [];
    const idx = memCache.findIndex((h) => h.id === id);
    if (idx >= 0) {
      memCache[idx].note = note;
      memCache[idx].savedAt = Date.now();
      flushToStorage();
    }
  }
  function persistSummaryUpdate(id, summary) {
    if (memCache === null)
      return;
    const idx = memCache.findIndex((h) => h.id === id);
    if (idx >= 0) {
      memCache[idx].summary = summary;
      flushToStorage();
    }
  }
  function generateSummary(id, selectedText, note) {
    try {
      chrome.runtime.sendMessage(
        { type: "GENERATE_SUMMARY", selectedText, note },
        (resp) => {
          if (resp?.ok && resp.summary)
            persistSummaryUpdate(id, resp.summary);
        }
      );
    } catch {
    }
  }
  function ensureAnnotationSvg() {
    let svg = document.getElementById(ANNOTATION_SVG_ID);
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.id = ANNOTATION_SVG_ID;
      Object.assign(svg.style, {
        position: "fixed",
        inset: "0",
        width: "100vw",
        height: "100vh",
        pointerEvents: "none",
        overflow: "visible",
        zIndex: "2147483640"
      });
      document.body.appendChild(svg);
    }
    return svg;
  }
  function updateAnnotationPosition(id) {
    const ann = annotationMap.get(id);
    if (!ann)
      return;
    const marks = Array.from(document.querySelectorAll(`[data-highlight-id="${id}"]`));
    if (!marks.length)
      return;
    const last = marks[marks.length - 1];
    const r = last.getBoundingClientRect();
    const sx = r.right, sy = r.bottom;
    const lx = window.innerWidth - LABEL_RIGHT - LABEL_WIDTH;
    const labelHeight = ann.labelEl.offsetHeight || 52;
    const ly = Math.max(8, Math.min(sy - labelHeight / 2, window.innerHeight - labelHeight - 8));
    ann.labelEl.style.top = `${ly}px`;
    const ey = ly + labelHeight / 2;
    const midX = sx + (lx - sx) * 0.55;
    ann.pathEl.setAttribute("d", `M ${sx} ${sy} C ${midX} ${sy}, ${midX} ${ey}, ${lx} ${ey}`);
  }
  function createAnnotation(id, note) {
    removeAnnotation(id);
    const svg = ensureAnnotationSvg();
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", currentTheme.lineColor);
    path.setAttribute("stroke-width", "1.5");
    path.setAttribute("stroke-dasharray", "4 3");
    path.setAttribute("opacity", String(lineOpacity));
    svg.appendChild(path);
    const label = document.createElement("div");
    const notePreview = note.length > 68 ? note.slice(0, 68) + "\u2026" : note;
    const getBg = () => `rgba(${currentTheme.cardRgb},${annOpacity})`;
    const getHoverBg = () => `rgba(${currentTheme.cardRgb},${Math.min(annOpacity + 0.22, 0.96)})`;
    const getShadow = () => currentTheme.isDark ? `0 0 18px ${currentTheme.primary}30, 0 2px 14px rgba(0,0,0,.6)` : `0 2px 16px ${currentTheme.primary}10`;
    const getHoverShadow = () => currentTheme.isDark ? `0 0 28px ${currentTheme.primary}55, 0 4px 20px rgba(0,0,0,.7)` : `0 4px 22px ${currentTheme.primary}22`;
    Object.assign(label.style, {
      position: "fixed",
      right: `${LABEL_RIGHT}px`,
      width: `${LABEL_WIDTH}px`,
      background: getBg(),
      backdropFilter: "blur(14px)",
      WebkitBackdropFilter: "blur(14px)",
      border: `1px solid ${currentTheme.primary}22`,
      borderLeft: `3px solid ${currentTheme.primary}70`,
      borderRadius: "12px",
      padding: "7px 8px 7px 10px",
      fontSize: "13px",
      fontFamily: currentFont,
      fontWeight: "600",
      lineHeight: "1.45",
      color: currentTheme.text,
      boxShadow: getShadow(),
      zIndex: "2147483641",
      cursor: "pointer",
      display: "flex",
      alignItems: "flex-start",
      gap: "5px",
      transition: "box-shadow .2s, background .2s"
    });
    label.dataset["annotationId"] = id;
    const delColor = `${currentTheme.primary}66`;
    label.innerHTML = `
    <span style="flex:1;word-break:break-word;padding-top:1px">${escHtml(notePreview)}</span>
    <button title="Delete" style="
      background:none;border:none;cursor:pointer;
      color:${delColor};font-size:14px;line-height:1;padding:2px 0;flex-shrink:0;
      border-radius:4px;transition:color .15s;font-family:inherit;
    ">\u2715</button>
  `;
    label.addEventListener("mouseenter", () => {
      label.style.boxShadow = getHoverShadow();
      label.style.background = getHoverBg();
    });
    label.addEventListener("mouseleave", () => {
      label.style.boxShadow = getShadow();
      label.style.background = getBg();
    });
    const delBtn = label.querySelector("button");
    delBtn.addEventListener("mouseenter", () => {
      delBtn.style.color = "#ef4444";
    });
    delBtn.addEventListener("mouseleave", () => {
      delBtn.style.color = delColor;
    });
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      deleteHighlightById(id);
    });
    label.addEventListener("click", () => {
      const mark = document.querySelector(`[data-highlight-id="${id}"]`);
      if (mark)
        mark.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    document.body.appendChild(label);
    annotationMap.set(id, { pathEl: path, labelEl: label });
    requestAnimationFrame(() => updateAnnotationPosition(id));
  }
  function removeAnnotation(id) {
    const ann = annotationMap.get(id);
    if (!ann)
      return;
    ann.pathEl.remove();
    ann.labelEl.remove();
    annotationMap.delete(id);
  }
  function deleteHighlightById(id) {
    document.querySelectorAll(`[data-highlight-id="${id}"]`).forEach((m) => {
      const parent = m.parentNode;
      while (m.firstChild)
        parent.insertBefore(m.firstChild, m);
      m.remove();
    });
    removeAnnotation(id);
    if (memCache !== null) {
      memCache = memCache.filter((h) => h.id !== id);
      flushToStorage();
    }
    restoredIds.delete(id);
    removeEl(POPUP_HOST_ID);
  }
  async function restoreSavedHighlights() {
    let all;
    try {
      all = await loadHighlights();
    } catch {
      return;
    }
    const pageUrl = location.href.replace(/\/$/, "");
    for (const h of all.filter((x) => x.url.replace(/\/$/, "") === pageUrl)) {
      if (restoredIds.has(h.id))
        continue;
      let range = null;
      if (h.serializedRange) {
        try {
          range = restoreRangeFromXPath(h.serializedRange);
        } catch {
        }
      }
      if (!range)
        range = findTextRange(h.selectedText, h.occurrence ?? 0);
      if (!range)
        continue;
      restoredIds.add(h.id);
      applyHighlight(range, h.selectedText, h.id);
      document.querySelectorAll(`[data-highlight-id="${h.id}"]`).forEach((m) => {
        m.dataset["note"] = h.note;
      });
      if (h.note)
        createAnnotation(h.id, h.note);
    }
  }
  function buildPopupCSS(t) {
    const f = currentFont;
    const fontImport = currentFont === FONT_HANDWRITTEN ? `@import url('https://fonts.googleapis.com/css2?family=Patrick+Hand&display=swap');` : "";
    const saveFg = t.isDark ? t.bg : "#fff";
    const cyberAi = t.isDark ? `${t.primary}cc` : "#fff";
    const paperBg = t.isDark ? t.card : "#fefcf5";
    const inputBg = t.isDark ? "rgba(255,255,255,.06)" : "rgba(255,255,255,.9)";
    return `
    ${fontImport}
    *, *::before, *::after { box-sizing:border-box; margin:0; padding:0; }

    /* host fills whatever size the outer div is */
    .popup {
      width:100%; height:100%;
      display:flex; flex-direction:column;
      background:${t.isDark ? "#0a0a18" : "#e8e4d8"};
      border-radius:10px;
      overflow:hidden;
      box-shadow:0 20px 60px rgba(0,0,0,.28), 0 4px 12px rgba(0,0,0,.14)
                 ${t.isDark ? `, 0 0 40px ${t.primary}18` : ""};
      font-family:${f};
      animation:up .22s cubic-bezier(.22,.68,0,1.2);
    }
    @keyframes up { from{opacity:0;transform:translateY(14px) scale(.95)} to{opacity:1;transform:none} }

    /* \u2500\u2500 Spiral binding strip \u2500\u2500 */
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

    /* \u2500\u2500 Cover / Header \u2500\u2500 */
    .hdr {
      flex-shrink:0;
      display:flex; align-items:center; justify-content:space-between;
      padding:7px 12px;
      background:${t.gradient}; color:#fff;
      cursor:grab; user-select:none;
      ${t.isDark ? `box-shadow:inset 0 -1px 0 ${t.primary}44;` : ""}
    }
    .hdr:active { cursor:grabbing; }
    .title { font-size:15px; font-weight:700; pointer-events:none; letter-spacing:.2px; }
    .hdr-right { display:flex; align-items:center; gap:6px; flex-shrink:0; }

    /* \u2500\u2500 Size buttons \u2500\u2500 */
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

    /* \u2500\u2500 Highlighted-text quote bar \u2500\u2500 */
    .quote {
      flex-shrink:0;
      padding:5px 12px 5px 14px;
      background:${t.isDark ? "rgba(255,255,200,.06)" : "#fffde8"};
      border-left:4px solid ${t.primary};
      border-bottom:1px solid ${t.border};
      font-size:12px; color:${t.text};
      line-height:1.5; font-style:italic; font-weight:600;
      max-height:52px; overflow-y:auto; word-break:break-word;
    }

    /* \u2500\u2500 Body \u2014 flex column, no lines, single scroll via textarea \u2500\u2500 */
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
      transition:filter .12s; ${t.isDark ? `box-shadow:0 0 10px ${t.primary}44;` : ""}
    }
    .ai-btn:hover:not(:disabled) { filter:brightness(1.1); }
    .ai-btn:disabled { opacity:.4; cursor:default; }
    .ai-status { font-size:11px; color:${t.textMuted}; margin-bottom:4px; min-height:14px;
      line-height:1.4; font-weight:600; flex-shrink:0; }
    .ai-status.err { color:#f87171; }
    .ai-status.ok  { color:${t.isDark ? "#4ade80" : "#16a34a"}; }

    /* textarea fills ALL remaining body space \u2014 single scrollbar here */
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

    /* \u2500\u2500 Actions bar \u2500\u2500 */
    .actions {
      flex-shrink:0;
      display:flex; align-items:center; gap:8px;
      padding:6px 14px 7px 14px;
      background:${t.isDark ? "rgba(255,255,255,.03)" : "rgba(0,0,0,.03)"};
      border-top:1px solid ${t.border};
    }
    .save {
      padding:5px 18px; background:${t.primary}; color:${saveFg};
      border:none; border-radius:8px; font-size:14px;
      font-family:${f}; font-weight:700; cursor:pointer;
      transition:filter .12s; ${t.isDark ? `box-shadow:0 0 12px ${t.primary}44;` : ""}
    }
    .save:hover:not(:disabled) { filter:brightness(1.1); }
    .save:disabled { opacity:.4; cursor:default; }
    .del-hl {
      padding:5px 11px; background:none; color:#f87171;
      border:1.5px solid #fca5a5; border-radius:8px;
      font-size:13px; font-family:${f}; font-weight:600; cursor:pointer; margin-left:auto;
      transition:background .12s;
    }
    .del-hl:hover { background:${t.isDark ? "#3a1010" : "#fef2f2"}; }
  `;
  }
  function injectAnchorIcon(rect) {
    removeEl(HOST_ID);
    const host = document.createElement("div");
    host.id = HOST_ID;
    Object.assign(host.style, {
      all: "initial",
      position: "fixed",
      top: `${rect.bottom + ICON_OFFSET}px`,
      left: `${rect.right + ICON_OFFSET}px`,
      width: "34px",
      height: "34px",
      zIndex: "2147483647",
      pointerEvents: "auto"
    });
    const shadow = host.attachShadow({ mode: "open" });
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
      button:hover { transform:scale(1.15); box-shadow:0 5px 20px ${currentTheme.primary}99; ${currentTheme.isDark ? `0 0 30px ${currentTheme.primary}66;` : ""} }
    </style>
    <button title="Add note">\u2726</button>
  `;
    shadow.querySelector("button").addEventListener("mousedown", (e) => e.stopPropagation());
    shadow.querySelector("button").addEventListener("click", (e) => {
      e.stopPropagation();
      handleIconClick();
    });
    document.body.appendChild(host);
  }
  function injectPopup(viewportRect, selectedText, pendingRange, hlId, hlSR, hlOccurrence, noteText = "") {
    removeEl(POPUP_HOST_ID);
    const isNew = pendingRange !== null;
    const pw = preferredW;
    const ph = preferredH;
    let left, top;
    if (!isNew) {
      left = Math.max(8, Math.round((window.innerWidth - pw) / 2));
      top = Math.max(8, Math.round((window.innerHeight - ph) / 2));
    } else {
      const cx = viewportRect.left + viewportRect.width / 2;
      const maxL = window.innerWidth - pw - LABEL_WIDTH - LABEL_RIGHT - 8;
      left = Math.max(8, Math.min(cx - pw / 2, maxL));
      const aboveTop = viewportRect.top - ph - 12;
      const belowTop = viewportRect.bottom + 8;
      top = aboveTop >= 8 ? aboveTop : Math.min(belowTop, window.innerHeight - ph - 8);
      top = Math.max(8, top);
    }
    const host = document.createElement("div");
    host.id = POPUP_HOST_ID;
    Object.assign(host.style, {
      all: "initial",
      position: "fixed",
      top: `${top}px`,
      left: `${left}px`,
      width: `${pw}px`,
      height: `${ph}px`,
      minWidth: "280px",
      minHeight: "200px",
      maxWidth: "860px",
      resize: "both",
      overflow: "hidden",
      zIndex: "2147483646",
      pointerEvents: "auto"
    });
    const shadow = host.attachShadow({ mode: "open" });
    const snippet = escHtml(selectedText.slice(0, 120));
    const ellipsis = selectedText.length > 120 ? "\u2026" : "";
    const sizeBtnsHtml = SIZE_PRESETS.map(
      ([label, w, h]) => `<button class="sz-btn${w === pw ? " active" : ""}" data-w="${w}" data-h="${h}">${label}</button>`
    ).join("");
    shadow.innerHTML = `
    <style>${buildPopupCSS(currentTheme)}</style>
    <div class="popup">
      <div class="spiral"></div>
      <div class="hdr">
        <span class="title">\u2726 ${isNew ? "Add Note" : "Edit Note"}</span>
        <div class="hdr-right">
          <div class="size-btns">${sizeBtnsHtml}</div>
          <button class="close">\xD7</button>
        </div>
      </div>
      <div class="quote">"${snippet}${ellipsis}"</div>
      <div class="body">
        <div class="ai-row">
          <input class="ai-input" type="text" placeholder="Ask AI about this\u2026" />
          <button class="ai-btn">Ask AI</button>
        </div>
        <div class="ai-status"></div>
        <textarea placeholder="Write your note here\u2026">${escHtml(noteText)}</textarea>
      </div>
      <div class="actions">
        <button class="save" ${noteText.trim() ? "" : "disabled"}>Save Note</button>
        ${!isNew ? '<button class="del-hl">Delete</button>' : ""}
      </div>
    </div>
  `;
    const ta = shadow.querySelector("textarea");
    const saveBtn = shadow.querySelector(".save");
    const aiInput = shadow.querySelector(".ai-input");
    const askBtn = shadow.querySelector(".ai-btn");
    const aiStatus = shadow.querySelector(".ai-status");
    const delBtn = shadow.querySelector(".del-hl");
    ta.addEventListener("input", () => {
      saveBtn.disabled = ta.value.trim().length === 0;
    });
    shadow.querySelector(".close").addEventListener("click", () => {
      ro.disconnect();
      removeEl(POPUP_HOST_ID);
    });
    shadow.querySelectorAll(".sz-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const w = parseInt(btn.dataset["w"] ?? "440");
        const h = parseInt(btn.dataset["h"] ?? "390");
        preferredW = w;
        preferredH = h;
        host.style.width = `${w}px`;
        host.style.height = `${h}px`;
        shadow.querySelectorAll(".sz-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        try {
          chrome.storage.local.set({ [POPUP_SIZE_KEY]: { w, h } });
        } catch {
        }
      });
    });
    if (activeResizeObserver) {
      activeResizeObserver.disconnect();
      activeResizeObserver = null;
    }
    let resizeTimer = null;
    const ro = new ResizeObserver(() => {
      if (resizeTimer)
        clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const w = host.offsetWidth;
        const h = host.offsetHeight;
        if (w > 0 && h > 0) {
          preferredW = w;
          preferredH = h;
          shadow.querySelectorAll(".sz-btn").forEach((b) => {
            const bw = parseInt(b.dataset["w"] ?? "0");
            const bh = parseInt(b.dataset["h"] ?? "0");
            b.classList.toggle("active", bw === w && bh === h);
          });
          try {
            chrome.storage.local.set({ [POPUP_SIZE_KEY]: { w, h } });
          } catch {
          }
        }
      }, 400);
    });
    ro.observe(host);
    activeResizeObserver = ro;
    askBtn.addEventListener("click", async () => {
      const prompt = aiInput.value.trim();
      if (!prompt) {
        aiStatus.className = "ai-status err";
        aiStatus.textContent = "Please enter a question first.";
        return;
      }
      askBtn.disabled = true;
      aiStatus.className = "ai-status";
      aiStatus.textContent = "Thinking\u2026";
      try {
        const response = await new Promise(
          (resolve) => chrome.runtime.sendMessage({ type: "ASK_AI", selectedText, prompt }, resolve)
        );
        if (!response.ok) {
          throw new Error(response.error === "NO_KEY" ? "No API key \u2014 open Settings to add one." : response.error ?? "Unknown error");
        }
        const reply = response.reply ?? "";
        if (!reply)
          throw new Error("Empty response from API.");
        ta.value = reply;
        saveBtn.disabled = false;
        aiStatus.className = "ai-status ok";
        aiStatus.textContent = "Response ready \u2014 review and save!";
      } catch (e) {
        aiStatus.className = "ai-status err";
        aiStatus.textContent = `Error: ${e.message}`;
      } finally {
        askBtn.disabled = false;
      }
    });
    aiInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        askBtn.click();
      }
    });
    saveBtn.addEventListener("click", () => {
      const note = ta.value.trim();
      if (!note)
        return;
      if (isNew && pendingRange) {
        applyHighlight(pendingRange, selectedText, hlId);
        restoredIds.add(hlId);
        persistHighlight({
          id: hlId,
          url: location.href,
          serializedRange: hlSR,
          selectedText,
          occurrence: hlOccurrence,
          note,
          savedAt: Date.now()
        });
      } else {
        document.querySelectorAll(`[data-highlight-id="${hlId}"]`).forEach((m) => {
          m.dataset["note"] = note;
        });
        persistNoteUpdate(hlId, note);
      }
      createAnnotation(hlId, note);
      if (isNew)
        generateSummary(hlId, selectedText, note);
      removeEl(POPUP_HOST_ID);
    });
    delBtn?.addEventListener("click", () => deleteHighlightById(hlId));
    host.addEventListener("keydown", (e) => e.stopPropagation());
    const hdrEl = shadow.querySelector(".hdr");
    hdrEl.addEventListener("mousedown", (e) => {
      const target = e.target;
      if (target.closest(".close") || target.closest(".sz-btn"))
        return;
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const startLeft = parseFloat(host.style.left) || 0;
      const startTop = parseFloat(host.style.top) || 0;
      const onMove = (me) => {
        const newLeft = Math.max(0, Math.min(
          startLeft + (me.clientX - startX),
          window.innerWidth - (parseFloat(host.style.width) || preferredW) - 4
        ));
        const newTop = Math.max(0, Math.min(
          startTop + (me.clientY - startY),
          window.innerHeight - 80
        ));
        host.style.left = `${newLeft}px`;
        host.style.top = `${newTop}px`;
      };
      const onUp = () => {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
    document.body.appendChild(host);
    setTimeout(() => ta.focus(), 60);
  }
  function escHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function getSelectionRect() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !sel.toString().trim())
      return null;
    const r = sel.getRangeAt(0).getBoundingClientRect();
    return r.width > 0 || r.height > 0 ? r : null;
  }
  function removeEl(id) {
    document.getElementById(id)?.remove();
    if (id === POPUP_HOST_ID && activeResizeObserver) {
      activeResizeObserver.disconnect();
      activeResizeObserver = null;
    }
  }
  function isInsideEl(event, id) {
    const el = document.getElementById(id);
    return !!el && event.composedPath().includes(el);
  }
  function getHighlightMark(target) {
    if (!(target instanceof Element))
      return null;
    return target.closest("[data-highlight-id]");
  }
  function handleIconClick() {
    if (!savedRange)
      return;
    const text = savedRange.toString().trim();
    if (!text)
      return;
    const rangeRect = savedRange.getBoundingClientRect();
    const id = `hl-${Date.now()}`;
    let occurrence = 0;
    try {
      occurrence = countOccurrencesBefore(text, savedRange);
    } catch {
    }
    let sr = null;
    try {
      sr = generateXPathFromRange(savedRange);
    } catch {
    }
    const capturedRange = savedRange;
    savedRange = null;
    removeEl(HOST_ID);
    injectPopup(rangeRect, text, capturedRange, id, sr, occurrence);
  }
  function onMouseUp(event) {
    if (isInsideEl(event, HOST_ID))
      return;
    const sel = window.getSelection();
    const live = sel && sel.rangeCount > 0 && sel.toString().trim().length > 0;
    savedRange = live ? sel.getRangeAt(0).cloneRange() : null;
    const rect = getSelectionRect();
    if (debounceTimer)
      clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      removeEl(HOST_ID);
      if (rect)
        injectAnchorIcon(rect);
    }, DEBOUNCE_MS);
  }
  function onMouseDown(event) {
    if (isInsideEl(event, HOST_ID))
      return;
    const clickedAnnotationLabel = event.target instanceof Element && !!event.target.closest("[data-annotation-id]");
    if (!isInsideEl(event, POPUP_HOST_ID) && !getHighlightMark(event.target) && !clickedAnnotationLabel) {
      removeEl(POPUP_HOST_ID);
    }
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    removeEl(HOST_ID);
  }
  function onClickHighlight(event) {
    const mark = getHighlightMark(event.target);
    if (!mark)
      return;
    const text = mark.dataset["selectedText"] ?? mark.textContent?.trim() ?? "";
    const id = mark.dataset["highlightId"] ?? "";
    const cached = memCache?.find((h) => h.id === id);
    const note = cached?.note ?? mark.dataset["note"] ?? "";
    injectPopup(mark.getBoundingClientRect(), text, null, id, null, 0, note);
  }
  function initInjector() {
    ensureFontLoaded();
    loadThemeSettings().then(() => {
      restoreSavedHighlights();
      setTimeout(() => restoreSavedHighlights(), 1e3);
      setTimeout(() => restoreSavedHighlights(), 3e3);
    });
    const updateAll = () => {
      for (const id of annotationMap.keys())
        updateAnnotationPosition(id);
    };
    window.addEventListener("scroll", updateAll, { passive: true });
    window.addEventListener("resize", updateAll, { passive: true });
    try {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "local")
          return;
        let themeChanged = false;
        if (changes[THEME_KEY]) {
          const tid = changes[THEME_KEY].newValue;
          const next = THEME_MAP[tid];
          if (next && next !== currentTheme) {
            currentTheme = next;
            themeChanged = true;
          }
        }
        if (changes[FONT_MODE_KEY]) {
          currentFont = changes[FONT_MODE_KEY].newValue === "normal" ? FONT_NORMAL : FONT_HANDWRITTEN;
          themeChanged = true;
        }
        if (typeof changes[ANN_OPACITY_KEY]?.newValue === "number") {
          annOpacity = changes[ANN_OPACITY_KEY].newValue;
        }
        if (typeof changes[LINE_OPACITY_KEY]?.newValue === "number") {
          lineOpacity = changes[LINE_OPACITY_KEY].newValue;
        }
        if (themeChanged) {
          document.querySelectorAll("[data-highlight-id]").forEach((m) => {
            m.style.cssText = getHighlightStyle();
          });
          const ids = Array.from(annotationMap.keys());
          for (const id of ids) {
            const cached = memCache?.find((h) => h.id === id);
            if (cached?.note)
              createAnnotation(id, cached.note);
          }
        } else {
          for (const ann of annotationMap.values()) {
            ann.labelEl.style.background = `rgba(${currentTheme.cardRgb},${annOpacity})`;
            ann.pathEl.setAttribute("opacity", String(lineOpacity));
          }
        }
      });
    } catch {
    }
    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("click", onClickHighlight);
  }

  // src/content/content-script.ts
  initInjector();
})();
