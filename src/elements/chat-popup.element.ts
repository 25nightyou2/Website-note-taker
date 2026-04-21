import {
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnInit,
  SimpleChanges,
  ViewEncapsulation,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

/**
 * <ai-chat-popup>
 *
 * Floating dialog that appears after text is highlighted.
 * Shows the selected quote, a textarea for notes, and a Save button.
 *
 * Dispatches two composed CustomEvents (bubble through Shadow DOM):
 *  - 'ai-popup-close'  → user clicked ×
 *  - 'ai-save-note'    → user saved a note  (detail: { note: string })
 */
@Component({
  standalone: true,
  imports: [FormsModule],
  selector: 'ai-chat-popup',
  encapsulation: ViewEncapsulation.ShadowDom,
  template: `
    <div class="popup">
      <div class="header">
        <span class="header-title">✦ AI Assistant</span>
        <button class="close-btn" title="Close" (click)="close()">×</button>
      </div>

      <div class="quote">"{{ snippet }}{{ selectedText.length > 80 ? '…' : '' }}"</div>

      <div class="notes-section">
        <textarea
          class="notes-input"
          placeholder="Add a note…"
          [(ngModel)]="note"
          rows="3">
        </textarea>

        <div class="actions">
          <button
            class="save-btn"
            (click)="saveNote()"
            [disabled]="!note.trim()">
            Save Note
          </button>
          @if (showSaved) {
            <span class="saved-msg">Saved ✓</span>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    :host { display: block; }

    .popup {
      width: 300px;
      background: #fff;
      border-radius: 12px;
      box-shadow: 0 8px 32px rgba(0,0,0,.18), 0 2px 8px rgba(108,99,255,.12);
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      animation: slideUp .18s ease;
    }

    @keyframes slideUp {
      from { opacity: 0; transform: translateY(8px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 14px;
      background: linear-gradient(135deg, #6c63ff, #a78bfa);
      color: #fff;
    }

    .header-title {
      font-size: 13px;
      font-weight: 600;
      letter-spacing: .3px;
    }

    .close-btn {
      background: none;
      border: none;
      color: rgba(255,255,255,.8);
      font-size: 18px;
      cursor: pointer;
      line-height: 1;
      padding: 0 2px;
      transition: color .1s;
    }
    .close-btn:hover { color: #fff; }

    .quote {
      margin: 12px 14px 8px;
      padding: 8px 10px;
      background: #f5f3ff;
      border-left: 3px solid #6c63ff;
      border-radius: 4px;
      font-size: 12px;
      color: #4c4a6d;
      line-height: 1.5;
      word-break: break-word;
    }

    .notes-section {
      padding: 8px 14px 14px;
    }

    .notes-input {
      width: 100%;
      padding: 8px 10px;
      border: 1.5px solid #e0dff5;
      border-radius: 8px;
      font-size: 13px;
      font-family: inherit;
      resize: vertical;
      outline: none;
      transition: border-color .15s;
      line-height: 1.5;
    }
    .notes-input:focus { border-color: #6c63ff; }

    .actions {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 8px;
    }

    .save-btn {
      padding: 7px 14px;
      background: #6c63ff;
      color: #fff;
      border: none;
      border-radius: 8px;
      font-size: 13px;
      cursor: pointer;
      transition: background .15s;
      white-space: nowrap;
    }
    .save-btn:hover:not(:disabled) { background: #5b52e0; }
    .save-btn:disabled { opacity: .45; cursor: default; }

    .saved-msg {
      font-size: 12px;
      color: #16a34a;
      font-weight: 500;
    }
  `],
})
export class ChatPopupElement implements OnInit, OnChanges {
  /** The highlighted text shown in the quote block. */
  @Input() selectedText = '';

  /** Pre-filled note from storage (populated when reopening a saved highlight). */
  @Input() noteText = '';

  note = '';
  showSaved = false;

  get snippet(): string {
    return this.selectedText.slice(0, 80);
  }

  constructor(private readonly el: ElementRef<HTMLElement>) {}

  ngOnInit(): void {
    this.note = this.noteText;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['noteText']) {
      this.note = this.noteText;
    }
  }

  close(): void {
    this.el.nativeElement.dispatchEvent(
      new CustomEvent('ai-popup-close', { bubbles: true, composed: true }),
    );
  }

  saveNote(): void {
    const trimmed = this.note.trim();
    if (!trimmed) return;

    this.el.nativeElement.dispatchEvent(
      new CustomEvent('ai-save-note', {
        bubbles: true,
        composed: true,
        detail: { note: trimmed },
      }),
    );

    this.showSaved = true;
    setTimeout(() => { this.showSaved = false; }, 2000);
  }
}
