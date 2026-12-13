import { TestBed } from '@angular/core/testing';
import { ApiService } from '../core/api.service';
import type { RunEnvelope, RunOutcome } from '../core/models';
import { WorkflowStore } from './workflow.store';

type Handler = (body: any, signal: AbortSignal, emit: (e: Partial<RunEnvelope>) => void) => Promise<RunOutcome>;

class FakeApi {
  analyzeImpl: Handler = async (_b, _s, emit) => {
    emit({ type: 'priorities.proposed', payload: { priorities: [{ id: 'a', text: 'One' }, { id: 'b', text: 'Two' }] } });
    return { status: 'completed' };
  };
  generateImpl: Handler = async (_b, _s, emit) => {
    emit({ type: 'response.delta', payload: { text: 'Hello' } });
    return { status: 'completed' };
  };
  generateCalls: any[] = [];
  analyze(body: any, signal: AbortSignal, onEvent: (e: RunEnvelope) => void) {
    return this.analyzeImpl(body, signal, (e) => onEvent(e as RunEnvelope));
  }
  generate(body: any, signal: AbortSignal, onEvent: (e: RunEnvelope) => void) {
    this.generateCalls.push(body);
    return this.generateImpl(body, signal, (e) => onEvent(e as RunEnvelope));
  }
}

describe('WorkflowStore', () => {
  let api: FakeApi;
  let store: WorkflowStore;

  beforeEach(() => {
    api = new FakeApi();
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    store = TestBed.inject(WorkflowStore);
    store.setBriefing('A briefing');
  });

  it('analyses and stays on the briefing step until the user continues', async () => {
    await store.submitBriefing();
    expect(store.step()).toBe('briefing');
    expect(store.hasAnalysis()).toBeTrue();
    expect(store.priorities().map((p) => p.text)).toEqual(['One', 'Two']);
    await store.submitBriefing(); // "Continue"
    expect(store.step()).toBe('priorities');
  });

  it('shows an error and allows retry with a fresh runId after a failed analysis', async () => {
    const ids: string[] = [];
    api.analyzeImpl = async (body) => {
      ids.push(body.runId);
      return ids.length === 1
        ? { status: 'failed', error: { code: 'x', message: 'boom', retryable: true } }
        : { status: 'completed' };
    };
    await store.submitBriefing();
    expect(store.analysisStatus()).toBe('failed');
    expect(store.step()).toBe('briefing');
    api.analyzeImpl = async (body, _s, emit) => {
      ids.push(body.runId);
      emit({ type: 'priorities.proposed', payload: { priorities: [{ id: 'a', text: 'One' }] } });
      return { status: 'completed' };
    };
    await store.submitBriefing();
    expect(store.analysisStatus()).toBe('done');
    expect(store.step()).toBe('briefing');
    expect(new Set(ids).size).toBe(2);
  });

  it('sends the approved (edited) priorities and streams the response into a turn', async () => {
    await store.submitBriefing();
    store.updatePriority('a', '  Edited  ');
    store.removePriority('b');
    await store.approvePriorities();
    expect(api.generateCalls[0].priorities).toEqual([{ id: 'a', text: 'Edited' }]);
    expect(api.generateCalls[0].messages.length).toBe(1);
    expect(store.lastTurn()?.status).toBe('done');
    expect(store.lastTurn()?.response).toBe('Hello');
  });

  it('includes history in follow-ups', async () => {
    await store.submitBriefing();
    await store.approvePriorities();
    await store.askFollowUp('Why?');
    const msgs = api.generateCalls[1].messages;
    expect(msgs.map((m: any) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(msgs[2].content).toBe('Why?');
  });

  it('marks the turn failed on run.failed and interrupted on a dropped stream, and retry recovers', async () => {
    await store.submitBriefing();
    api.generateImpl = async () => ({ status: 'interrupted' });
    await store.approvePriorities();
    expect(store.lastTurn()?.status).toBe('interrupted');
    expect(store.canAskFollowUp()).toBeFalse();

    api.generateImpl = async (_b, _s, emit) => {
      emit({ type: 'response.delta', payload: { text: 'Recovered' } });
      return { status: 'completed' };
    };
    await store.retryLast();
    expect(store.lastTurn()?.response).toBe('Recovered');
    expect(store.lastTurn()?.status).toBe('done');
  });

  it('stop() keeps partial text, marks the turn stopped and ignores late events', async () => {
    await store.submitBriefing();
    let release!: () => void;
    let lateEmit!: (e: Partial<RunEnvelope>) => void;
    api.generateImpl = (_b, _s, emit) => {
      lateEmit = emit;
      emit({ type: 'response.delta', payload: { text: 'Part' } });
      return new Promise((resolve) => (release = () => resolve({ status: 'aborted' })));
    };
    const pending = store.approvePriorities();
    store.stop();
    lateEmit({ type: 'response.delta', payload: { text: ' LATE' } });
    release();
    await pending;
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    expect(store.lastTurn()?.status).toBe('stopped');
    expect(store.lastTurn()?.response).toBe('Part');
  });

  it('ignores a superseded run that resolves late (stale request)', async () => {
    const resolvers: Array<(o: RunOutcome) => void> = [];
    api.analyzeImpl = (_b, _s, emit) => {
      emit({ type: 'priorities.proposed', payload: { priorities: [{ id: `p${resolvers.length}`, text: 'x' }] } });
      return new Promise((r) => resolvers.push(r));
    };
    const first = store.analyze();
    store.setBriefing('Different briefing');
    const second = store.analyze();
    resolvers[0]({ status: 'completed' }); // first (stale) finishes after being superseded
    resolvers[1]({ status: 'completed' });
    await Promise.all([first, second]);
    expect(store.priorities().map((p) => p.id)).toEqual(['p1']);
    expect(store.hasAnalysis()).toBeTrue();
  });

  it('discards downstream work when the briefing is re-analysed, but not when unchanged', async () => {
    await store.submitBriefing();
    await store.approvePriorities();
    store.goTo('briefing');
    await store.submitBriefing(); // unchanged -> just continue
    expect(store.step()).toBe('priorities');
    expect(store.turns().length).toBe(1);

    store.goTo('briefing');
    store.setBriefing('Changed');
    expect(store.briefingChanged()).toBeTrue();
    await store.submitBriefing();
    expect(store.turns().length).toBe(0);
  });

  it('does not regenerate when priorities are unchanged, and does when they change', async () => {
    await store.submitBriefing();
    await store.approvePriorities();
    store.goTo('priorities');
    await store.approvePriorities();
    expect(api.generateCalls.length).toBe(1);
    store.goTo('priorities');
    store.updatePriority('a', 'Different');
    await store.approvePriorities();
    expect(api.generateCalls.length).toBe(2);
  });
});
