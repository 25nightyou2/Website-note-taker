import { Component, ElementRef, OnInit } from '@angular/core';

/**
 * <ai-anchor-icon>
 * Floating trigger button that appears after text selection.
 * On click, dispatches a composed CustomEvent ('ai-icon-click') that
 * bubbles through all Shadow DOM boundaries to the document-level listener
 * in injector.ts.
 */
@Component({
  standalone: true,
  selector: 'ai-anchor-icon',
  template: `
    <button class="anchor-btn" title="Ask AI" (click)="onClick()">
      ✦
    </button>
  `,
  styles: [`
    :host {
      display: block;
    }

    .anchor-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: none;
      background: #6c63ff;
      color: #fff;
      font-size: 14px;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }

    .anchor-btn:hover {
      transform: scale(1.15);
      box-shadow: 0 4px 12px rgba(108, 99, 255, 0.5);
    }
  `],
})
export class AnchorIconElement implements OnInit {
  constructor(private readonly el: ElementRef<HTMLElement>) {}

  ngOnInit(): void {
    console.log('[ai-anchor-icon] mounted');
  }

  onClick(): void {
    // composed: true lets the event cross Shadow DOM boundaries up to document
    this.el.nativeElement.dispatchEvent(
      new CustomEvent('ai-icon-click', { bubbles: true, composed: true }),
    );
  }
}
