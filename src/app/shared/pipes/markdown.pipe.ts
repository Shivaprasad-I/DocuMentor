import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

/**
 * Lightweight, XSS-safe Markdown-to-HTML pipe for step "More details" notes.
 * Supports headings (#/##/###), **bold**, *italic*, `code`, bullet lists (- / *),
 * numbered lists (1.), and paragraphs.
 */
@Pipe({
  name: 'simpleMarkdown',
  standalone: true,
})
export class SimpleMarkdownPipe implements PipeTransform {
  private readonly sanitizer = inject(DomSanitizer);

  transform(raw: string | null | undefined): SafeHtml {
    if (!raw || !raw.trim()) {
      return '';
    }

    const escaped = this.escapeHtml(raw.replace(/\r\n/g, '\n'));
    const lines = escaped.split('\n');
    const html: string[] = [];
    let listTag: 'ul' | 'ol' | null = null;

    const closeList = () => {
      if (listTag) {
        html.push(`</${listTag}>`);
        listTag = null;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeList();
        continue;
      }

      const headingMatch = /^(#{1,3})\s+(.*)$/.exec(line);
      if (headingMatch) {
        closeList();
        const level = Math.min(headingMatch[1].length + 2, 5); // h3..h5 inside card
        html.push(`<h${level}>${this.formatInline(headingMatch[2])}</h${level}>`);
        continue;
      }

      const taskMatch = /^[-*]\s+\[([ xX])\]\s+(.*)$/.exec(line);
      if (taskMatch) {
        if (listTag !== 'ul') {
          closeList();
          listTag = 'ul';
          html.push('<ul class="vd-task-list">');
        }
        const checked = taskMatch[1].toLowerCase() === 'x' ? ' checked' : '';
        html.push(
          `<li class="vd-task-item"><input type="checkbox" disabled${checked} /> <span>${this.formatInline(taskMatch[2])}</span></li>`,
        );
        continue;
      }

      const ulMatch = /^[-*]\s+(.*)$/.exec(line);
      if (ulMatch) {
        if (listTag !== 'ul') {
          closeList();
          listTag = 'ul';
          html.push('<ul>');
        }
        html.push(`<li>${this.formatInline(ulMatch[1])}</li>`);
        continue;
      }

      const olMatch = /^\d+\.\s+(.*)$/.exec(line);
      if (olMatch) {
        if (listTag !== 'ol') {
          closeList();
          listTag = 'ol';
          html.push('<ol>');
        }
        html.push(`<li>${this.formatInline(olMatch[1])}</li>`);
        continue;
      }

      closeList();
      html.push(`<p>${this.formatInline(line)}</p>`);
    }

    closeList();
    return this.sanitizer.bypassSecurityTrustHtml(html.join('\n'));
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private formatInline(text: string): string {
    return text
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  }
}
