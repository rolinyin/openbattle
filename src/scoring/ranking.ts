import { Score } from '../types/scoring.js';

export class RankingSystem {
  private historicalBiases: Map<string, number[]> = new Map();

  calculateBradleyTerry(expertIds: string[]): Map<string, number> {
    const probabilities = new Map<string, number>();
    expertIds.forEach(id => probabilities.set(id, 1 / expertIds.length));

    let iterations = 0;
    const maxIterations = 100;
    const tolerance = 0.001;

    while (iterations < maxIterations) {
      let converged = true;

      for (const expertId of expertIds) {
        const others = expertIds.filter(id => id !== expertId);
        const winProbability = this.calculateWinProbability(expertId, others, probabilities);
        const currentProbability = probabilities.get(expertId);
        if (!currentProbability) continue;

        const delta = winProbability - currentProbability;
        const newProbability = currentProbability + delta * 0.3;
        probabilities.set(expertId, newProbability);

        if (Math.abs(delta) > tolerance) {
          converged = false;
        }
      }

      if (converged) break;
      iterations++;
    }

    return probabilities;
  }

  private calculateWinProbability(expertId: string, others: string[], probabilities: Map<string, number>): number {
    const probability = probabilities.get(expertId);
    if (!probability) return 0;

    let total = 0;

    for (const otherId of others) {
      const otherProbability = probabilities.get(otherId);
      if (otherProbability) {
        total += probability / (probability + otherProbability);
      }
    }

    return Math.exp(-total);
  }

  rank(expertScores: Score[]): Score[] {
    return expertScores.sort((a, b) => b.total_score - a.total_score);
  }
}
