import type { BattleState, Message } from '../types/battle.js';

export const BattleFormatters = {
  toJSON(state: BattleState): string {
    return JSON.stringify(state, null, 2);
  },

  toMarkdown(state: BattleState): string {
    const lines: string[] = [];

    lines.push('---');
    lines.push('title: Battle Log');
    lines.push(`date: ${new Date().toISOString()}`);
    lines.push(`rounds: ${state.current_round}/${state.max_rounds}`);
    lines.push(`models: ${state.models.join(', ')}`);
    lines.push('---');
    lines.push('');

    lines.push('# Battle Summary');
    lines.push('');
    lines.push(`- **Current Round:** ${state.current_round} / ${state.max_rounds}`);
    lines.push(`- **Models:** ${state.models.join(', ')}`);
    lines.push(`- **User Intervention Needed:** ${state.user_intervention_needed ? 'Yes' : 'No'}`);
    if (state.relay) {
      lines.push(`- **Mode:** relay`);
      lines.push(`- **Relay Final Score:** ${state.relay.final_score.toFixed(2)} / 10`);
      lines.push(`- **Relay Finalized:** ${state.relay.finalized ? 'Yes' : 'No'}`);
    }
    lines.push('');
    lines.push('---');
    lines.push('');

    if (state.relay) {
      lines.push('# Relay Summary');
      lines.push('');
      lines.push(`- **Quality Threshold:** ${state.relay.quality_threshold}`);
      lines.push(`- **Stabilization Delta:** ${state.relay.stabilization_delta}`);
      lines.push(`- **Stop Reason:** ${state.relay.stop_reason || 'N/A'}`);
      lines.push('');
      lines.push('## Final Answer');
      lines.push('');
      lines.push('```');
      lines.push(state.relay.final_answer || '(empty answer)');
      lines.push('```');
      lines.push('');
      lines.push('## Model Scores');
      lines.push('');
      state.relay.model_scores.forEach((score) => {
        lines.push(
          `- **${score.model_id}** total=${score.total_score.toFixed(2)} `
          + `(contrib=${score.contribution_score.toFixed(2)}, review=${score.review_score.toFixed(2)})`
        );
      });
      lines.push('');
      lines.push('## Relay Rounds');
      lines.push('');
      state.relay.rounds.forEach((round) => {
        lines.push(`### Round ${round.round} (${round.role})`);
        lines.push(`- Actor: ${round.actor_model_id}`);
        lines.push(`- Reviewer: ${round.reviewer_model_id}`);
        lines.push(`- Score: ${round.review.total.toFixed(2)} (delta ${round.review.delta.toFixed(2)})`);
        lines.push(`- Summary: ${round.review.summary}`);
        lines.push('');
      });
      lines.push('---');
      lines.push('');
    }

    if (!state.relay) {
      const rounds = groupMessagesByRound(state.messages);

      for (const [roundNum, messages] of rounds) {
        lines.push(`## Round ${roundNum}`);
        lines.push('');

        for (const msg of messages) {
          const modelName = getModelName(msg.model_id);
          const timestamp = formatTimestamp(msg.timestamp);

          lines.push(`### ${modelName}`);
          lines.push('');
          lines.push(`*${msg.role}* - ${timestamp}`);
          lines.push('');
          lines.push('```');
          lines.push(msg.content);
          lines.push('```');
          lines.push('');
        }

        lines.push('---');
        lines.push('');
      }
    }

    return lines.join('\n');
  },

  generateFilename(format: 'json' | 'markdown', battleId?: string): string {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    const id = battleId || 'battle';
    const ext = format === 'json' ? 'json' : 'md';
    return `${id}-${timestamp}.${ext}`;
  }
};

function groupMessagesByRound(messages: Message[]): Map<number, Message[]> {
  const rounds = new Map<number, Message[]>();
  let currentRound = 0;

  for (const msg of messages) {
    if (msg.role === 'user') {
      if (currentRound === 0) {
        currentRound = 1;
      } else {
        const existing = rounds.get(currentRound) || [];
        const hasAssistant = existing.some((item) => item.role === 'assistant' || item.role === 'model');
        if (hasAssistant) {
          currentRound += 1;
        }
      }
    }

    if (currentRound === 0) {
      currentRound = 1;
    }

    if (!rounds.has(currentRound)) {
      rounds.set(currentRound, []);
    }
    const roundMessages = rounds.get(currentRound);
    if (roundMessages) {
      roundMessages.push(msg);
    }
  }

  return rounds;
}

function getModelName(modelId: string): string {
  const parts = modelId.split('/');
  return parts[parts.length - 1] || modelId;
}

function formatTimestamp(timestamp: string): string {
  try {
    const date = new Date(timestamp);
    return date.toLocaleString();
  } catch {
    return timestamp;
  }
}
