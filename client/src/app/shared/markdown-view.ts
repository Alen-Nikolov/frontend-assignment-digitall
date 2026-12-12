import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { renderMarkdown } from '../core/markdown';

/**
 * Renders untrusted Markdown. DOMPurify (inside `renderMarkdown`) is the sanitizer; we then mark
 * the result trusted so Angular's own sanitizer doesn't strip the `target`/`rel` we add to links.
 */
@Component({
  selector: 'app-markdown-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="markdown" [innerHTML]="html()"></div>`,
})
export class MarkdownView {
  private readonly sanitizer = inject(DomSanitizer);
  readonly source = input.required<string>();
  protected readonly html = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(renderMarkdown(this.source())),
  );
}
