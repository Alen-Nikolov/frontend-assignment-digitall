import { SseParser } from './sse-parser';

describe('SseParser', () => {
  it('parses complete frames', () => {
    const p = new SseParser();
    expect(p.push('data: {"a":1}\n\ndata: {"a":2}\n\n')).toEqual(['{"a":1}', '{"a":2}']);
  });

  it('reassembles a frame split at every possible position', () => {
    const input = 'data: {"text":"héllo"}\n\ndata: {"n":2}\n\n';
    for (let cut = 1; cut < input.length; cut++) {
      const p = new SseParser();
      const out = [...p.push(input.slice(0, cut)), ...p.push(input.slice(cut))];
      expect(out).toEqual(['{"text":"héllo"}', '{"n":2}']);
    }
  });

  it('handles CRLF, including a CRLF split across chunks', () => {
    const p = new SseParser();
    const out = [...p.push('data: one\r'), ...p.push('\n\r'), ...p.push('\ndata: two\r\n\r\n')];
    expect(out).toEqual(['one', 'two']);
  });

  it('joins multi-line data, ignores comments and other fields', () => {
    const p = new SseParser();
    expect(p.push(': ping\nevent: x\nid: 7\ndata: a\ndata: b\n\n')).toEqual(['a\nb']);
  });

  it('does not emit an incomplete trailing frame', () => {
    const p = new SseParser();
    expect(p.push('data: partial')).toEqual([]);
  });
});
