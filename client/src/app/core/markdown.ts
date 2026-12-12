import { marked } from 'marked';
import DOMPurify from 'dompurify';

// Model output is untrusted: it may contain raw HTML or hostile links/images, either by
// accident or via prompt injection from the briefing. We therefore (1) parse Markdown with
// `marked`, (2) sanitize the resulting HTML with DOMPurify using a strict allow-list, and
// (3) force safe link attributes. Images are removed entirely, since a remote image URL is a
// classic data-exfiltration channel.
const ALLOWED_TAGS = [
  'p', 'br', 'hr', 'strong', 'em', 'del', 'code', 'pre', 'blockquote',
  'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
];

const purifier = DOMPurify;
purifier.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer nofollow');
  }
});

export function renderMarkdown(markdown: string): string {
  const html = marked.parse(markdown, { async: false, gfm: true, breaks: false }) as string;
  return purifier.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR: ['href', 'title', 'target', 'rel'],
    ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
  });
}
