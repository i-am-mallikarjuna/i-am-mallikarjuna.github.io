import { Component, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { ThoughtsService } from '../../core/services/thoughts';

export interface Thought {
  date: string;
  text: string;
  /** Written in the rich editor; Angular sanitizes it when it's rendered. */
  html: boolean;
}

// The editor always produces block-level HTML; older thoughts are plain text.
const HTML_START = /^\s*<(p|h[1-6]|ul|ol|blockquote|pre|hr|a)[\s>/]/i;

export function toThought(item: { date: string; text: unknown }): Thought {
  const text = String(item.text ?? '');
  return { date: item.date, text, html: HTML_START.test(text) };
}

@Component({
  selector: 'app-thoughts',
  imports: [CommonModule, DatePipe, MatIconModule],
  templateUrl: './thoughts.html',
  styleUrl: './thoughts.scss',
})
export class Thoughts implements OnInit {
  private thoughtsService = inject(ThoughtsService);
  private cdr = inject(ChangeDetectorRef);
  pageContent: Thought[] = [];
  isLoading = true;
  errorMessage = '';

  async ngOnInit() {
    try {
      this.pageContent = (await this.thoughtsService.getContent()).map(toThought);
    } catch (err) {
      console.error('Failed to load content', err);
      this.errorMessage = 'Failed to load content from Google Sheets.';
    } finally {
      this.isLoading = false;
      this.cdr.detectChanges(); // Force Angular to redraw the screen immediately!
    }
  }
}
