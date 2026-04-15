export class Scorer {
  score(expertResponses: Map<string, string>, excludeModelId?: string): Map<string, number> {
    const scores = new Map<string, number>();

    for (const [modelId, response] of expertResponses.entries()) {
      if (modelId === excludeModelId) {
        continue;
      }

      let score = 0;
      score += this.evaluateLogicalCoherence(response);
      score += this.evaluateEvidenceSupport(response);
      score += this.evaluateConsensusContribution(response);
      score += this.evaluateClarity(response);
      score += this.evaluateNovelty(response);
      score += this.evaluateRebuttalStrength(response);

      const normalizedScore = score / 6;
      scores.set(modelId, normalizedScore);
    }

    return scores;
  }

  private evaluateLogicalCoherence(response: string): number {
    if (response.length < 50) return 2;
    if (response.length < 100) return 4;
    if (response.length < 200) return 6;
    if (response.length < 400) return 8;
    return 10;
  }

  private evaluateEvidenceSupport(response: string): number {
    const mentions = ['because', 'for example', 'such as', 'therefore', 'furthermore'];
    const count = mentions.filter(mention => response.toLowerCase().includes(mention)).length;
    if (count >= 3) return 10;
    if (count >= 2) return 7;
    if (count >= 1) return 5;
    return 3;
  }

  private evaluateConsensusContribution(response: string): number {
    const indicators = ['disagree', 'however', 'on the other hand', 'builds upon', 'extends'];
    const count = indicators.filter(ind => response.toLowerCase().includes(ind)).length;
    if (count >= 2) return 10;
    if (count >= 1) return 7;
    return 4;
  }

  private evaluateClarity(response: string): number {
    const sentences = response.split(/[.!?]+/);
    const avgLength = sentences.reduce((sum, s) => sum + s.length, 0) / sentences.length;
    if (avgLength < 50) return 10;
    if (avgLength < 80) return 8;
    if (avgLength < 120) return 6;
    return 4;
  }

  private evaluateNovelty(response: string): number {
    const words = response.toLowerCase().split(/\s+/);
    const uniqueWords = new Set(words);
    const lengthRatio = uniqueWords.size / words.length;
    if (lengthRatio > 0.8) return 10;
    if (lengthRatio > 0.6) return 8;
    if (lengthRatio > 0.4) return 6;
    return 4;
  }

  private evaluateRebuttalStrength(response: string): number {
    const rebuttalIndicators = ['not necessarily', 'however', 'on the contrary', 'actually', 'in fact'];
    const count = rebuttalIndicators.filter(ind => response.toLowerCase().includes(ind)).length;
    if (count >= 2) return 10;
    if (count >= 1) return 8;
    return 5;
  }
}
