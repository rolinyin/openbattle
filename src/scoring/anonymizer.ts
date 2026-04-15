import { Score } from '../types/scoring.js';

export class BlindReviewManager {
  private anonymizationMap: Map<string, string> = new Map();

  anonymize(content: string, modelId: string): string {
    const expertId = this.anonymizationMap.get(modelId) || modelId;
    let anonymized = content.replace(new RegExp(modelId, 'g'), expertId);
    anonymized = anonymized.replace(/anthropic|openai|deepseek|claude|gpt/gi, '[REDACTED]');
    return anonymized;
  }

  sanitize(content: string): string {
    return content.replace(/anthropic|openai|deepseek|claude|gpt/gi, '[REDACTED]');
  }

  setAnonymizationMap(modelIds: string[]): void {
    this.anonymizationMap.clear();
    modelIds.forEach((id, index) => {
      this.anonymizationMap.set(id, `Expert ${index + 1}`);
    });
  }

  score(expertResponses: Map<string, string>): Score {
    const scores: Record<string, number> = {
      LOGICAL_COHERENCE: this.evaluateDimension(expertResponses),
      EVIDENCE_SUPPORT: this.evaluateDimension(expertResponses),
      CONSENSUS_CONTRIBUTIONES: this.evaluateDimension(expertResponses),
      CLARITY: this.evaluateDimension(expertResponses),
      NOVELTY: this.evaluateDimension(expertResponses),
      REBUTTAL_STRENGTH: this.evaluateDimension(expertResponses)
    };

    const totalScore = this.calculateWeightedScore(scores);

    return {
      expert_id: Array.from(expertResponses.keys())[0],
      anonymous_id: this.anonymizationMap.get(Array.from(expertResponses.keys())[0]) || 'Unknown',
      total_score: totalScore,
      criterion_scores: scores,
      raw_scores: Object.values(scores)
    };
  }

  private evaluateDimension(responses: Map<string, string>): number {
    const responsesArray = Array.from(responses.values());
    const avg = responsesArray.reduce((sum, r) => sum + r.length, 0) / responsesArray.length;
    return Math.min(10, Math.max(0, avg));
  }

  private calculateWeightedScore(scores: Record<string, number>): number {
    const weights = {
      LOGICAL_COHERENCE: 0.25,
      EVIDENCE_SUPPORT: 0.20,
      CONSENSUS_CONTRIBUTIONES: 0.20,
      CLARITY: 0.15,
      NOVELTY: 0.10,
      REBUTTAL_STRENGTH: 0.10
    };

    let weighted = 0;
    for (const [dimension, score] of Object.entries(scores)) {
      weighted += score * (weights[dimension as keyof typeof weights] || 0);
    }

    return weighted;
  }
}
