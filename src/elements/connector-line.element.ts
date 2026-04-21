import { Component, OnDestroy, OnInit, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { ConnectorService } from '../services/connector.service';

/**
 * <ai-connector-line>
 *
 * A fixed-position, full-viewport SVG overlay that renders a single cubic
 * Bezier curve connecting the highlighted text to the AI sidebar card.
 *
 * It is intentionally a "dumb" visual component: all coordinate logic lives
 * in ConnectorService. This component only subscribes to path$ and renders.
 *
 * The SVG is `pointer-events: none` so it never blocks clicks on the host page.
 * The `<path>` uses `pointer-events: stroke` so the line itself can still be
 * targeted if you later want hover effects on the connector.
 *
 * Usage:
 *   // 1. Inject into Shadow DOM (same pattern as <ai-anchor-icon>):
 *   const el = document.createElement('ai-connector-line');
 *   shadowRoot.appendChild(el);
 *
 *   // 2. Tell the service which elements to connect:
 *   connectorService.connect(highlightedSpan, sidebarCard);
 *
 *   // 3. To remove:
 *   connectorService.disconnect();
 */
@Component({
  standalone: true,
  selector: 'ai-connector-line',
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      *ngIf="currentPath !== null"
      xmlns="http://www.w3.org/2000/svg"
      class="connector-svg"
      aria-hidden="true">

      <!--
        Decorative gradient: line fades from the brand purple (source side)
        to a softer indigo (target side). The gradient id is namespaced to
        avoid collisions with gradients in the host page.
      -->
      <defs>
        <linearGradient id="ai-conn-grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%"   stop-color="#6c63ff" stop-opacity="0.9" />
          <stop offset="100%" stop-color="#a78bfa" stop-opacity="0.6" />
        </linearGradient>
      </defs>

      <!-- Soft glow layer — slightly wider, very low opacity -->
      <path
        class="connector-glow"
        [attr.d]="currentPath"
        stroke="url(#ai-conn-grad)"
        stroke-width="8"
        stroke-linecap="round"
        fill="none"
        stroke-opacity="0.2"
        pointer-events="none" />

      <!-- Main visible line -->
      <path
        class="connector-path"
        [attr.d]="currentPath"
        stroke="url(#ai-conn-grad)"
        stroke-width="2"
        stroke-linecap="round"
        stroke-dasharray="5 4"
        fill="none"
        pointer-events="stroke" />

    </svg>
  `,
  styles: [`
    :host {
      /* The host takes no layout space itself. */
      display: contents;
    }

    .connector-svg {
      /* Fixed overlay: sits above everything, never participates in layout. */
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      overflow: visible;
      pointer-events: none;
      z-index: 2147483646; /* one below the anchor icon host */
    }

    .connector-path {
      /* Animate the dash offset to give the line a "marching ants" flow feel. */
      animation: flow 1.2s linear infinite;
    }

    @keyframes flow {
      from { stroke-dashoffset: 0; }
      to   { stroke-dashoffset: -18; }
    }
  `],
})
export class ConnectorLineElement implements OnInit, OnDestroy {

  /** The current SVG path `d` attribute value, or null to hide the SVG. */
  currentPath: string | null = null;

  private pathSubscription!: Subscription;

  constructor(
    private readonly connectorService: ConnectorService,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.pathSubscription = this.connectorService.path$.subscribe(path => {
      this.currentPath = path;
      // OnPush: manually mark for check because the event comes from outside
      // Angular's zone (rAF callback in ConnectorService).
      this.cdr.markForCheck();
    });
  }

  ngOnDestroy(): void {
    this.pathSubscription.unsubscribe();
  }
}
