/**
 * Incremental Server-Sent-Events parser. Feed it decoded text in arbitrary chunks
 * (a frame may be split anywhere, including in the middle of "\r\n") and it returns
 * the `data` payload of every frame completed so far.
 *
 * Only `data:` fields are used by this contract; `event:`, `id:`, `retry:` and
 * comment lines (": ...") are ignored. An incomplete trailing frame is discarded
 * on end-of-stream, as the SSE spec requires.
 */
export class SseParser {
  private buffer = '';
  private dataLines: string[] = [];
  private pendingCr = false;

  push(chunk: string): string[] {
    // A "\r" at the end of the previous chunk may be the first half of "\r\n".
    if (this.pendingCr && chunk.startsWith('\n')) chunk = chunk.slice(1);
    this.pendingCr = chunk.endsWith('\r');

    this.buffer += chunk;
    const frames: string[] = [];
    let match: RegExpExecArray | null;
    const lineEnd = /\r\n|\n|\r/g;
    let start = 0;

    while ((match = lineEnd.exec(this.buffer))) {
      // A trailing lone "\r" could still become "\r\n"; the pendingCr logic above handles that
      // by swallowing the "\n" in the next chunk, so treating it as a line end here is safe.
      const line = this.buffer.slice(start, match.index);
      start = match.index + match[0].length;
      const frame = this.processLine(line);
      if (frame !== null) frames.push(frame);
    }
    this.buffer = this.buffer.slice(start);
    return frames;
  }

  private processLine(line: string): string | null {
    if (line === '') {
      if (this.dataLines.length === 0) return null;
      const data = this.dataLines.join('\n');
      this.dataLines = [];
      return data;
    }
    if (line.startsWith(':')) return null;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    if (field !== 'data') return null;
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    this.dataLines.push(value);
    return null;
  }
}
