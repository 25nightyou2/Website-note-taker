/**
 * xpath.util.ts
 *
 * Two pure functions (zero framework dependencies) for persisting and
 * restoring a user's text selection across page reloads.
 *
 * Strategy overview:
 *  - A Range has a start node + offset and an end node + offset.
 *  - Both nodes can be either Text nodes or Element nodes.
 *  - We generate an XPath that uniquely identifies each node in the document
 *    tree, then store the XPath + character offset.
 *  - On restore we evaluate the XPath to re-acquire the node and rebuild the Range.
 *
 * XPath format examples produced:
 *   Element : /html[1]/body[1]/article[1]/p[2]
 *   TextNode: /html[1]/body[1]/article[1]/p[2]/text()[1]
 */

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

/**
 * Serialised representation of a Range, safe to store in chrome.storage.local.
 */
export interface SerializedRange {
  startXPath: string;
  startOffset: number;
  endXPath: string;
  endOffset: number;
}

// ---------------------------------------------------------------------------
// Internal helpers — building XPath segments
// ---------------------------------------------------------------------------

/**
 * Returns the 1-based position of `element` among its siblings that share
 * the same tag name.  XPath positional predicates are 1-indexed.
 *
 * Example: the third <p> inside a <div> → 3
 */
function getSameTagSiblingIndex(element: Element): number {
  const tagName = element.tagName;

  const allSiblings = Array.from(element.parentElement?.children ?? []);
  const sameTagSiblings = allSiblings.filter(sibling => sibling.tagName === tagName);

  const indexAmongSameTag = sameTagSiblings.indexOf(element);
  return indexAmongSameTag + 1; // convert to 1-based
}

/**
 * Returns the 1-based position of `textNode` among all Text node siblings
 * inside the same parent element.
 *
 * We only count Text nodes (nodeType === 3) because XPath's `text()` axis
 * selects only text nodes, ignoring element children.
 */
function getTextNodeSiblingIndex(textNode: Text): number {
  const parentChildNodes = Array.from(textNode.parentNode?.childNodes ?? []);
  const textSiblings = parentChildNodes.filter(node => node.nodeType === Node.TEXT_NODE);

  const indexAmongTextSiblings = textSiblings.indexOf(textNode);
  return indexAmongTextSiblings + 1; // convert to 1-based
}

/**
 * Builds the XPath for a single Element node by walking up the DOM tree,
 * accumulating one tag+index segment per ancestor.
 *
 * Walk order: element → parent → grandparent → ... → <html>
 * Segment order: reversed so the final string reads root-to-leaf.
 *
 * Example output: /html[1]/body[1]/div[2]/section[1]/p[3]
 */
function buildElementXPath(element: Element): string {
  const segments: string[] = [];

  let current: Element | null = element;

  while (current !== null && current.nodeType === Node.ELEMENT_NODE) {
    const tagName = current.tagName.toLowerCase();
    const index = getSameTagSiblingIndex(current);

    segments.unshift(`${tagName}[${index}]`); // prepend to keep root-first order

    current = current.parentElement;
  }

  return '/' + segments.join('/');
}

// ---------------------------------------------------------------------------
// Internal helper — building XPath for any node type
// ---------------------------------------------------------------------------

/**
 * Returns an XPath string that uniquely identifies `node` in the document.
 *
 * - Element nodes  → /html[1]/body[1]/.../tagname[n]
 * - Text nodes     → /html[1]/body[1]/.../tagname[n]/text()[m]
 *
 * Throws if the node type is unsupported (should not happen with Range endpoints).
 */
function buildNodeXPath(node: Node): string {
  if (node.nodeType === Node.ELEMENT_NODE) {
    return buildElementXPath(node as Element);
  }

  if (node.nodeType === Node.TEXT_NODE) {
    const textNode = node as Text;

    // A Text node must have a parent Element; no Text node floats at root level.
    const parentElement = textNode.parentElement;
    if (!parentElement) {
      throw new Error('[xpath.util] Text node has no parent element.');
    }

    const parentXPath = buildElementXPath(parentElement);
    const textIndex = getTextNodeSiblingIndex(textNode);

    return `${parentXPath}/text()[${textIndex}]`;
  }

  throw new Error(`[xpath.util] Unsupported node type: ${node.nodeType}`);
}

// ---------------------------------------------------------------------------
// Internal helper — resolving an XPath back to a DOM node
// ---------------------------------------------------------------------------

/**
 * Evaluates an XPath expression against `document` and returns the first
 * matching node, or null if nothing was found or the XPath is invalid.
 *
 * All errors are caught and surfaced as null so callers get a clean
 * "restore failed" signal rather than an uncaught exception.
 */
function resolveXPath(xpath: string): Node | null {
  try {
    const result = document.evaluate(
      xpath,
      document,
      null,
      XPathResult.FIRST_ORDERED_NODE_TYPE,
      null,
    );
    return result.singleNodeValue;
  } catch (error) {
    console.debug('[xpath.util] Failed to evaluate XPath:', xpath, error);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * generateXPathFromRange
 *
 * Converts a live browser Range into a serialisable object that can be
 * stored in chrome.storage.local and used to recreate the selection later.
 *
 * @param range  The Range returned by window.getSelection()?.getRangeAt(0).
 * @returns      A plain SerializedRange object safe for JSON serialisation.
 *
 * @example
 * const selection = window.getSelection();
 * if (selection && selection.rangeCount > 0) {
 *   const serialized = generateXPathFromRange(selection.getRangeAt(0));
 *   await chrome.storage.local.set({ savedRange: serialized });
 * }
 */
export function generateXPathFromRange(range: Range): SerializedRange {
  const startXPath = buildNodeXPath(range.startContainer);
  const endXPath   = buildNodeXPath(range.endContainer);

  return {
    startXPath,
    startOffset: range.startOffset,
    endXPath,
    endOffset: range.endOffset,
  };
}

/**
 * restoreRangeFromXPath
 *
 * Recreates a browser Range from a previously serialised SerializedRange.
 * Returns null if either endpoint node can no longer be found in the current
 * DOM (e.g. the page structure changed since the range was saved).
 *
 * @param serialized  The value previously returned by generateXPathFromRange.
 * @returns           A live Range, or null on failure.
 *
 * @example
 * const { savedRange } = await chrome.storage.local.get('savedRange');
 * if (savedRange) {
 *   const range = restoreRangeFromXPath(savedRange);
 *   if (range) {
 *     const selection = window.getSelection();
 *     selection?.removeAllRanges();
 *     selection?.addRange(range);
 *   }
 * }
 */
export function restoreRangeFromXPath(serialized: SerializedRange): Range | null {
  // Step 1: Re-acquire both boundary nodes from the current live DOM.
  const startNode = resolveXPath(serialized.startXPath);
  const endNode   = resolveXPath(serialized.endXPath);

  // Step 2: If either node is missing the DOM has changed; bail out cleanly.
  if (!startNode || !endNode) {
    console.debug('[xpath.util] Could not restore Range: one or both nodes not found.', {
      startXPath: serialized.startXPath,
      endXPath:   serialized.endXPath,
    });
    return null;
  }

  // Step 3: Validate that the stored offsets are still within bounds.
  // Text node length may have changed; clamp to avoid DOMException.
  const maxStartOffset = startNode.nodeType === Node.TEXT_NODE
    ? (startNode as Text).length
    : (startNode as Element).childNodes.length;

  const maxEndOffset = endNode.nodeType === Node.TEXT_NODE
    ? (endNode as Text).length
    : (endNode as Element).childNodes.length;

  const clampedStartOffset = Math.min(serialized.startOffset, maxStartOffset);
  const clampedEndOffset   = Math.min(serialized.endOffset,   maxEndOffset);

  // Step 4: Build and return the live Range.
  const range = document.createRange();
  range.setStart(startNode, clampedStartOffset);
  range.setEnd(endNode, clampedEndOffset);

  return range;
}
