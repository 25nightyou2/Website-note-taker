import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

/**
 * ConnectorService
 *
 * Owns the logic that keeps the SVG Bezier connector line accurate at all times.
 * It takes two DOM elements (the highlighted text node and the sidebar card),
 * reads their viewport-relative positions, and emits an SVG path string via
 * a BehaviorSubject that the ConnectorLineElement subscribes to.
 *
 * Update triggers:
 *  - scroll (passive, captures true to catch sub-frame scrollers)
 *  - ResizeObserver on both endpoints
 * Both schedule a single requestAnimationFrame to batch rapid events
 * and keep redraws aligned with the browser's paint cycle.
 */
@Injectable({ providedIn: 'root' })
export class ConnectorService implements OnDestroy {

  // ---------------------------------------------------------------------------
  // Public stream
  // ---------------------------------------------------------------------------

  /** Emits the SVG `d` attribute string, or null when the line should be hidden. */
  private readonly pathSubject = new BehaviorSubject<string | null>(null);
  readonly path$: Observable<string | null> = this.pathSubject.asObservable();

  // ---------------------------------------------------------------------------
  // Private state
  // ---------------------------------------------------------------------------

  private sourceElement: Element | null = null;
  private targetElement: Element | null = null;

  /** Handle returned by requestAnimationFrame; null means no update is pending. */
  private rafHandle: number | null = null;

  private resizeObserver: ResizeObserver | null = null;

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Start tracking two elements and emitting path data.
   *
   * @param source  The highlighted text element (line starts at its right-center).
   * @param target  The AI sidebar card element (line ends at its left-center).
   */
  connect(source: Element, target: Element): void {
    this.detachListeners();

    this.sourceElement = source;
    this.targetElement = target;

    this.attachListeners();
    this.scheduleUpdate();
  }

  /**
   * Stop tracking and hide the connector line.
   */
  disconnect(): void {
    this.detachListeners();

    this.sourceElement = null;
    this.targetElement = null;

    this.pathSubject.next(null);
  }

  // ---------------------------------------------------------------------------
  // Coordinate calculation
  // ---------------------------------------------------------------------------

  /**
   * Reads the current viewport rects and emits a fresh SVG path string.
   *
   * We use viewport-relative coordinates throughout because the SVG overlay
   * is `position: fixed`, so there is no need to add scroll offsets here.
   *
   * Bezier control point strategy:
   *  - CP1 extends rightward from the source  (horizontal pull)
   *  - CP2 extends leftward  from the target  (horizontal pull)
   *  The horizontal tension equals half the horizontal distance between
   *  endpoints, which produces a smooth S-curve at all separation widths.
   */
  private computeAndEmitPath(): void {
    if (!this.sourceElement || !this.targetElement) return;

    const sourceRect = this.sourceElement.getBoundingClientRect();
    const targetRect = this.targetElement.getBoundingClientRect();

    // Point A: right edge, vertical center of the highlighted text block.
    const x1 = sourceRect.right;
    const y1 = sourceRect.top + sourceRect.height / 2;

    // Point B: left edge, vertical center of the sidebar card.
    const x2 = targetRect.left;
    const y2 = targetRect.top + targetRect.height / 2;

    // Guard: if either element is off-screen (rect is all zeros), hide the line.
    const sourceIsVisible = sourceRect.width > 0 || sourceRect.height > 0;
    const targetIsVisible = targetRect.width > 0 || targetRect.height > 0;
    if (!sourceIsVisible || !targetIsVisible) {
      this.pathSubject.next(null);
      return;
    }

    // Tension scales with separation so the curve always looks natural.
    const horizontalDistance = Math.abs(x2 - x1);
    const tension = horizontalDistance * 0.5;

    const cx1 = x1 + tension;  // CP1: pull right from source
    const cy1 = y1;
    const cx2 = x2 - tension;  // CP2: pull left from target
    const cy2 = y2;

    const d = `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`;
    this.pathSubject.next(d);
  }

  // ---------------------------------------------------------------------------
  // rAF scheduling
  // ---------------------------------------------------------------------------

  /**
   * Queues a single paint-cycle-aligned update.
   * If one is already queued this is a no-op, which naturally debounces
   * high-frequency scroll and resize events.
   */
  private scheduleUpdate(): void {
    if (this.rafHandle !== null) return;

    this.rafHandle = requestAnimationFrame(() => {
      this.rafHandle = null;
      this.computeAndEmitPath();
    });
  }

  // ---------------------------------------------------------------------------
  // Event listener management
  // ---------------------------------------------------------------------------

  // Arrow-function properties so `this` is always correct in removeEventListener.
  private readonly onScroll = (): void => { this.scheduleUpdate(); };

  private attachListeners(): void {
    // `capture: true` ensures we catch scroll events from any nested scroller,
    // not just the top-level window scroll.
    window.addEventListener('scroll', this.onScroll, { passive: true, capture: true });

    this.resizeObserver = new ResizeObserver(() => { this.scheduleUpdate(); });

    if (this.sourceElement) this.resizeObserver.observe(this.sourceElement);
    if (this.targetElement) this.resizeObserver.observe(this.targetElement);
  }

  private detachListeners(): void {
    window.removeEventListener('scroll', this.onScroll, { capture: true });

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    if (this.rafHandle !== null) {
      cancelAnimationFrame(this.rafHandle);
      this.rafHandle = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Lifecycle
  // ---------------------------------------------------------------------------

  ngOnDestroy(): void {
    this.detachListeners();
    this.pathSubject.complete();
  }
}
