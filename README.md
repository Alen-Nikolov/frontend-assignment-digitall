# Regional Analysis Assistant

> **Demo video:** [Watch the app in use](https://drive.google.com/file/d/1ebEggRnDVct_YaVdDLQuR5D9Fa5zl1N9/view?usp=sharing)

A single-page app that turns a country/region briefing into recommendations in three steps:
**Briefing → Priorities → Recommendations**. Built with Angular 20 + Angular Material (standalone components, signals) and a
dependency-free Node.js SSE server.

## Setup

Requirements: Node ≥ 22.18 (tested on 24), and Chrome for the client tests.

```bash
npm install            # root: concurrently / cross-env
npm run install:all    # server + client dependencies
cp .env.example .env   # then set LLM_API_KEY (see below)
npm run dev            # server on :3001, client on http://localhost:4200
```

No API key yet? `npm run dev:mock` runs everything with an offline mock model (analysis is always mocked;
this also mocks generation so you can demo the UI).

**Providers.** Generation uses any OpenAI-compatible `chat/completions` streaming endpoint. `.env.example`
has ready-to-uncomment settings for **Groq** (free tier, default), **Google Gemini** (free tier) and a **local
Ollama** model. The key lives only in the server's environment; the browser never receives it, and the Angular
dev server proxies `/api` to the Node server.

**Tests**

```bash
npm test                      # both suites
npm test --prefix server      # node:test — 7 tests
npm test --prefix client      # Karma/Jasmine — 26 specs
```

## Design decisions

- **Three sequential steps** (Briefing, Priorities, Recommendations), one visible at a time, with a Material-styled stepper that only unlocks steps you have reached. Focus moves to the new step heading on navigation; each step has one clear primary action.
- **UI:** Angular Material (cards, form fields, buttons, chips, progress, snackbar) with the Material 3 theme; light/dark follows the OS.
- **Analysis progress** shows each step as it starts and completes (spinner → check with the summary).
- **Priorities** are fully editable: edit, add, remove, reorder (buttons rather than drag-and-drop, so it works by
  keyboard and on touch). Empty priorities block continuing.
- **Recommendations** stream into rendered Markdown. Each answer has Stop, Copy (raw Markdown) and Regenerate/Retry;
  a follow-up box continues the conversation. A stopped or interrupted answer keeps what was received.
- **Changing input**
  - Edit the briefing after analysing → the primary button becomes "Re-analyse" and a note warns that priorities and
    recommendations will be replaced. Unchanged → "Continue" just moves on (no wasted call).
  - Go back and change priorities → re-approving regenerates; approving unchanged priorities just returns.
  - Starting any new run aborts the previous one.
- **Responsive/a11y:** single column, 44px touch targets, 
  labelled controls, `role="alert"` for errors, a polite live region for status (deltas are
  *not* announced token-by-token; `aria-busy` is set while streaming), `aria-current="step"` on the stepper, visible focus, skip link, dark mode, reduced motion.

## Technical approach

```
client/src/app/
  core/    models · sse-parser · run-stream (fetch + ReadableStream) · markdown · api.service
  state/   workflow.store.ts      – all workflow state as signals
  features/ briefing-step · priorities-step · recommendations-step
  shared/  markdown-view
server/src/
  app.ts · http/(sse, body) · handlers/(analyze, generate) · providers/(types, openai-compatible, mock, index)
```

**Streaming reliability**
- `SseParser` is a pure incremental parser; it handles frames split at any byte boundary, CRLF split across chunks,
  multi-line `data:`, and comments. `TextDecoder({stream:true})` keeps multi-byte characters intact.
- `consumeRun` returns exactly one outcome: `completed | failed | interrupted | aborted`. It drops events from other
  `runId`s or with non-increasing `seq`, and stops reading at the first terminal event. A close without a terminal
  event is `interrupted` unless the user aborted. HTTP errors (e.g. 400) become `failed` with a retryable flag.
- **Stale-request protection:** the store keeps one active run. `startRun` aborts the previous controller and hands back
  an `isCurrent()` guard checked by every callback and continuation, so a superseded request can't write state.
- Deltas are coalesced per animation frame, so Markdown is parsed ~60×/s at most rather than per token.
- Server: validates before opening the stream (plain 400), owns `seq`, never writes after a terminal event, aborts the
  upstream LLM request when the client disconnects, and fails with `empty_response` if the model returns no text.
  Provider failures map to `run.failed` codes (`rate_limited`, `provider_auth`, `provider_unavailable`, …) with correct
  `retryable` flags and no provider internals.

**Safe handling of model output.** Markdown is parsed with **marked**, then sanitised with **DOMPurify** using an
allow-list of tags/attributes and only `http(s)`/`mailto` URLs. Images are removed entirely (remote images are an
exfiltration channel), links get `target=_blank rel="noopener noreferrer nofollow"`. Because DOMPurify has already
sanitised the HTML, the result is passed to `[innerHTML]` via `bypassSecurityTrustHtml` — otherwise Angular's own
sanitiser would strip the link attributes. On the prompt side, briefing/priorities are fenced in tags and the model is
told to treat them as data (a mitigation, not a guarantee).

**Provider abstraction.** Handlers depend only on `LlmProvider.stream(request, signal): AsyncIterable<string>`.
`providers/index.ts` is the single place that picks an implementation. Azure OpenAI would be a sibling
`azure-openai.ts` (different URL and `api-key` header, same wire format, reusing `parseChatCompletionStream`) plus one
`case` in the factory.

## Tradeoffs / not done

- Node server uses type-stripping (no build step, zero runtime deps) — this is why the server TS is "erasable syntax only".
- No automatic reconnect or token-level resume (explicitly out of scope): an interrupted answer shows what arrived and
  offers Retry, which restarts the generation with a new `runId`.
- Conversation history is sent in full each time and is not truncated/summarised; the server caps message count/size.
- Analysis is keyword-matching against the sample reference notes, not real retrieval.
- Priorities are reordered with buttons, not drag-and-drop.
- Tests cover the parser, stream consumer, store workflow, Markdown sanitisation and the server contract. There are no
  component/DOM or Playwright e2e tests.
- Verification status: both test suites pass and the production build succeeds; the server contract was exercised with
  the mock provider. Real-provider streaming depends on your key/endpoint.

## AI tools used

Built with Claude Code (Anthropic) as a pair-programmer for scaffolding, implementation and tests. I reviewed the
architecture and code and can explain each part.

