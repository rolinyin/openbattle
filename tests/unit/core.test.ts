import { describe, it, expect } from 'vitest';
import { Orchestrator } from '../../src/core/orchestrator.js';
import type { AIProvider, StreamChunk } from '../../src/types/adapters.js';

class FakeProvider implements AIProvider {
  name: string;
  private responses: string[];
  private cursor = 0;

  constructor(name: string, responses: string[]) {
    this.name = name;
    this.responses = responses;
  }

  async complete(): Promise<string> {
    return this.nextResponse();
  }

  async *stream(): AsyncGenerator<StreamChunk> {
    yield { content: this.nextResponse(), done: true };
  }

  private nextResponse(): string {
    const value = this.responses[this.cursor] ?? this.responses[this.responses.length - 1] ?? '';
    this.cursor += 1;
    return value;
  }
}

describe('Core Module', () => {
  it('should run relay mode and produce final answer with model scores', async () => {
    const models = new Map<string, AIProvider>([
      ['model-a', new FakeProvider('model-a', ['A draft answer'])],
      ['model-b', new FakeProvider('model-b', [
        '{"correctness":9.5,"completeness":9.2,"actionability":9.1,"clarity":9.0,"summary":"Good enough","needs_improvement":false}'
      ])],
      ['model-c', new FakeProvider('model-c', ['C improvement answer'])],
    ]);

    const orchestrator = new Orchestrator(models, 3);
    const state = await orchestrator.executeRelaySession('How to optimize CI speed?', {
      qualityThreshold: 9.0,
      stabilizationDelta: 1.0,
      maxRelayRounds: 4,
      seed: 42,
    });

    expect(state.relay).toBeDefined();
    expect(state.relay?.rounds.length).toBeGreaterThan(0);
    expect(state.relay?.final_answer.length).toBeGreaterThan(0);
    expect(state.relay?.model_scores.length).toBe(3);
    expect(state.messages.filter((m) => m.role === 'assistant').length).toBe(state.relay?.rounds.length);
  });

  it('should stop relay when max rounds reached without threshold', async () => {
    const lowScoreJson = '{"correctness":4,"completeness":4,"actionability":4,"clarity":4,"summary":"Need improvement","needs_improvement":true}';
    const models = new Map<string, AIProvider>([
      ['model-a', new FakeProvider('model-a', ['Initial answer', 'Improved answer'])],
      ['model-b', new FakeProvider('model-b', [lowScoreJson, lowScoreJson, lowScoreJson])],
    ]);

    const orchestrator = new Orchestrator(models, 3);
    const state = await orchestrator.executeRelaySession('Design a caching strategy', {
      qualityThreshold: 9.0,
      stabilizationDelta: 0.3,
      maxRelayRounds: 2,
      seed: 1,
    });

    expect(state.relay?.finalized).toBe(false);
    expect(state.relay?.rounds.length).toBe(2);
    expect(state.relay?.stop_reason).toContain('max relay rounds');
  });
});
