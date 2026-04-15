import type { Message, BattleState } from '../types/battle.js';

export type DispatchContext = {
  messages: Message[];
  currentModel: string;
  anonymizedMapping: Map<string, string>;
};

export class Dispatcher {
  private anonymizationMap: Map<string, string> = new Map();

  filterOwnResponses(state: BattleState, modelId: string): Message[] {
    return state.messages.filter(msg => msg.model_id !== modelId);
  }

  aggregateOtherResponses(state: BattleState, modelId: string): Message[] {
    return state.messages.filter(msg => msg.model_id !== modelId);
  }

  anonymize(content: string, modelId: string): string {
    const expertId = this.anonymizationMap.get(modelId) || modelId;
    let anonymized = content.replace(new RegExp(modelId, 'g'), expertId);
    anonymized = anonymized.replace(/anthropic|openai|deepseek|claude|gpt/gi, '[REDACTED]');
    return anonymized;
  }

  buildContext(prompt: string, otherResponses: Message[], currentModel: string): Message[] {
    const context: Message[] = [
      {
        role: 'system',
        content: `You are ${currentModel}. Below are responses from other experts.`,
        model_id: 'system',
        timestamp: String(Date.now())
      },
      ...otherResponses.map(msg => ({
        ...msg,
        content: this.anonymize(msg.content, msg.model_id)
      }))
    ];

    return context;
  }

  dispatch(state: BattleState, currentModelId: string): DispatchContext {
    const otherResponses = this.aggregateOtherResponses(state, currentModelId);
    const context = this.buildContext('', otherResponses, currentModelId);

    return {
      messages: context,
      currentModel: currentModelId,
      anonymizedMapping: this.anonymizationMap
    };
  }

  setAnonymizationMap(modelIds: string[]): void {
    this.anonymizationMap.clear();
    modelIds.forEach((id, index) => {
      this.anonymizationMap.set(id, `Expert ${index + 1}`);
    });
  }
}
