import {
  BattleState,
  RelayModelScore,
  RelayReviewScore,
  RelayRoundRecord,
  RelayState,
} from '../types/battle.js';
import { createInitialState, reducer, Action, ActionType } from './state-machine.js';
import { Dispatcher } from './dispatcher.js';
import type { AIProvider } from '../types/adapters.js';

interface RelayExecutionOptions {
  qualityThreshold?: number;
  maxRelayRounds?: number;
  stabilizationDelta?: number;
  seed?: number;
  modelTimeoutMs?: number;
  onProgress?: (event: RelayProgressEvent) => void;
  shouldStop?: () => boolean;
  abortSignal?: AbortSignal;
}

type RelayProgressEvent =
  | { stage: 'start'; message: string }
  | { stage: 'round_start'; round: number; role: 'draft' | 'improve'; actorId: string; reviewerId: string }
  | { stage: 'actor_done'; round: number; actorId: string; answerLength: number; answerPreview: string }
  | { stage: 'review_done'; round: number; reviewerId: string; score: number; delta: number }
  | { stage: 'complete'; finalized: boolean; reason: string; finalScore: number };

export class Orchestrator {
  private models: Map<string, AIProvider>;
  private maxRounds: number;
  private dispatcher: Dispatcher;

  constructor(models: Map<string, AIProvider>, maxRounds: number) {
    this.models = models;
    this.maxRounds = maxRounds;
    this.dispatcher = new Dispatcher();
    this.dispatcher.setAnonymizationMap(Array.from(this.models.keys()));
  }

  async executeRound1(prompt: string): Promise<BattleState> {
    let state = createInitialState(this.maxRounds, Array.from(this.models.keys()));
    state = reducer(state, { type: ActionType.START_ROUND });
    state = reducer(state, {
      type: ActionType.ADD_MESSAGE,
      payload: {
        role: 'user',
        content: prompt,
        model_id: 'user',
        timestamp: String(Date.now())
      }
    });
    return this.executeForAllModels(state, prompt);
  }

  async executeRoundN(state: BattleState, userFeedback: string = ''): Promise<BattleState> {
    if (state.current_round >= state.max_rounds) {
      return state;
    }

    let nextState = reducer(state, { type: ActionType.START_ROUND });

    if (userFeedback.trim()) {
      nextState = reducer(nextState, {
        type: ActionType.ADD_MESSAGE,
        payload: {
          role: 'user',
          content: userFeedback,
          model_id: 'user',
          timestamp: String(Date.now())
        }
      });
    }

    const latestUserPrompt = this.getLatestUserPrompt(nextState);
    return this.executeForAllModels(nextState, latestUserPrompt, userFeedback);
  }

  async executeRelaySession(prompt: string, options: RelayExecutionOptions = {}): Promise<BattleState> {
    const modelIds = Array.from(this.models.keys());
    let state = createInitialState(this.maxRounds, modelIds);

    const qualityThreshold = this.normalizeBounded(options.qualityThreshold, 9.0, 0, 10);
    const stabilizationDelta = this.normalizeBounded(options.stabilizationDelta, 0.3, 0, 10);
    const relayRoundDefault = Math.max(modelIds.length, 1);
    const maxRelayRounds = this.normalizeBounded(options.maxRelayRounds, relayRoundDefault, 1, 50);
    const modelTimeoutMs = this.normalizeBounded(options.modelTimeoutMs, 120000, 10000, 600000);
    const onProgress = options.onProgress;
    const shouldStop = options.shouldStop;
    const abortSignal = options.abortSignal;
    onProgress?.({
      stage: 'start',
      message: `Relay started (threshold=${qualityThreshold}, maxRounds=${maxRelayRounds})`,
    });

    state = reducer(state, { type: ActionType.START_ROUND });
    state = reducer(state, {
      type: ActionType.ADD_MESSAGE,
      payload: {
        role: 'user',
        content: prompt,
        model_id: 'user',
        timestamp: String(Date.now())
      }
    });
    state = {
      ...state,
      current_round: 0,
      max_rounds: maxRelayRounds,
    };

    if (modelIds.length === 0) {
      return {
        ...state,
        relay: this.createEmptyRelayState(qualityThreshold, stabilizationDelta, maxRelayRounds, 'No active models'),
      };
    }

    let currentAnswer = '';
    let relayScore = 0;
    const relayRounds: RelayRoundRecord[] = [];
    const modelScoreMap = this.initializeRelayScores(modelIds);
    const startIndex = 0;

    for (let relayRound = 1; relayRound <= maxRelayRounds; relayRound++) {
      if (shouldStop?.()) {
        break;
      }

      const role = relayRound === 1 ? 'draft' : 'improve';
      const actorIndex = (startIndex + relayRound - 1) % modelIds.length;
      const actorId = modelIds[actorIndex] ?? '';
      const reviewerId = modelIds.length > 1
        ? modelIds[(actorIndex + 1) % modelIds.length] ?? actorId
        : actorId;
      onProgress?.({ stage: 'round_start', round: relayRound, role, actorId, reviewerId });

      const actor = this.models.get(actorId);
      if (!actor) {
        continue;
      }

      const actorPrompt = this.buildRelayActorPrompt({
        question: prompt,
        currentAnswer,
        role,
      });
      const answer = await this.collectModelResponse(actor, actorPrompt, modelTimeoutMs, abortSignal);
      if (!answer.trim()) {
        if (shouldStop?.()) {
          break;
        }
        continue;
      }
      currentAnswer = answer.trim();
      onProgress?.({
        stage: 'actor_done',
        round: relayRound,
        actorId,
        answerLength: currentAnswer.length,
        answerPreview: currentAnswer.slice(0, 180),
      });

      state = reducer(state, {
        type: ActionType.ADD_MESSAGE,
        payload: {
          role: 'assistant',
          content: currentAnswer,
          model_id: actorId,
          timestamp: String(Date.now())
        }
      });

      const reviewer = this.models.get(reviewerId);
      const fallbackReview = this.heuristicReview(currentAnswer, relayScore);
      let review = fallbackReview;
      let rawReview = '';

      if (reviewer) {
        const reviewPrompt = this.buildRelayReviewPrompt(prompt, currentAnswer, relayScore);
        rawReview = await this.collectModelResponse(reviewer, reviewPrompt, modelTimeoutMs, abortSignal);
        if (rawReview.trim()) {
          const parsed = this.parseRelayReview(rawReview, relayScore);
          if (parsed) {
            review = parsed;
          }
        }
      }

      relayScore = review.total;
      onProgress?.({
        stage: 'review_done',
        round: relayRound,
        reviewerId,
        score: review.total,
        delta: review.delta,
      });
      this.updateRelayModelScores(modelScoreMap, actorId, reviewerId, role, review);

      relayRounds.push({
        round: relayRound,
        actor_model_id: actorId,
        reviewer_model_id: reviewerId,
        role,
        answer: currentAnswer,
        review,
        raw_review: rawReview,
        timestamp: String(Date.now()),
      });

      state = {
        ...state,
        current_round: relayRounds.length,
      };

      if (review.total >= qualityThreshold && review.delta < stabilizationDelta) {
        const reason = `Reached quality ${qualityThreshold} with delta < ${stabilizationDelta}`;
        const relayState: RelayState = {
          mode: 'relay',
          quality_threshold: qualityThreshold,
          stabilization_delta: stabilizationDelta,
          max_relay_rounds: maxRelayRounds,
          current_answer: currentAnswer,
          final_answer: currentAnswer,
          final_score: review.total,
          finalized: true,
          stop_reason: reason,
          rounds: relayRounds,
          model_scores: this.toSortedRelayScores(modelScoreMap),
        };
        onProgress?.({ stage: 'complete', finalized: true, reason, finalScore: review.total });
        return {
          ...state,
          relay: relayState,
        };
      }
    }

    const reason = `Reached max relay rounds (${maxRelayRounds})`;
    const finalReason = shouldStop?.() ? 'Stopped by user (Esc)' : reason;
    onProgress?.({ stage: 'complete', finalized: false, reason: finalReason, finalScore: relayScore });
    return {
      ...state,
      current_round: relayRounds.length,
      relay: {
        mode: 'relay',
        quality_threshold: qualityThreshold,
        stabilization_delta: stabilizationDelta,
        max_relay_rounds: maxRelayRounds,
        current_answer: currentAnswer,
        final_answer: currentAnswer,
        final_score: relayScore,
        finalized: false,
        stop_reason: finalReason,
        rounds: relayRounds,
        model_scores: this.toSortedRelayScores(modelScoreMap),
      },
    };
  }

  private async executeForAllModels(
    state: BattleState,
    latestTopic: string,
    userFeedback: string = ''
  ): Promise<BattleState> {
    const tasks = Array.from(this.models.entries()).map(async ([modelId, adapter]) => {
      const prompt = this.buildPromptForModel(state, modelId, latestTopic, userFeedback);
      const content = await this.collectModelResponse(adapter, prompt);
      return { modelId, content };
    });

    const results = await Promise.all(tasks);

    let nextState = state;
    for (const result of results) {
      if (!result.content) {
        continue;
      }

      const action: Action = {
        type: ActionType.ADD_MESSAGE,
        payload: {
          role: 'assistant',
          content: result.content,
          model_id: result.modelId,
          timestamp: String(Date.now())
        }
      };
      nextState = reducer(nextState, action);
    }

    return nextState;
  }

  private async collectModelResponse(
    adapter: AIProvider,
    prompt: string,
    timeoutMs = 120000,
    abortSignal?: AbortSignal
  ): Promise<string> {
    const controller = new AbortController();
    let timeoutHandle: NodeJS.Timeout | null = null;
    let abortListener: (() => void) | null = null;

    const streamTask = async (): Promise<string> => {
      let content = '';
      const chunks = adapter.stream(prompt, { signal: controller.signal });
      for await (const chunk of chunks) {
        if (chunk.content) {
          content += chunk.content;
        }
      }
      return content;
    };

    try {
      if (abortSignal) {
        if (abortSignal.aborted) {
          controller.abort();
        } else {
          abortListener = () => controller.abort();
          abortSignal.addEventListener('abort', abortListener, { once: true });
        }
      }

      const timeoutTask = new Promise<never>((_resolve, reject) => {
        timeoutHandle = setTimeout(() => {
          controller.abort();
          reject(new Error(`Model response timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      });
      return await Promise.race([streamTask(), timeoutTask]);
    } catch (error) {
      if (abortSignal?.aborted) {
        return '';
      }
      if (error instanceof Error && error.message.includes('timed out')) {
        console.warn(error.message);
        return '';
      }
      console.error('Error while streaming model response:', error);
      return '';
    } finally {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle);
      }
      if (abortSignal && abortListener) {
        abortSignal.removeEventListener('abort', abortListener);
      }
    }
  }

  private getLatestUserPrompt(state: BattleState): string {
    for (let i = state.messages.length - 1; i >= 0; i--) {
      const message = state.messages[i];
      if (message.role === 'user') {
        return message.content;
      }
    }
    return '';
  }

  private buildPromptForModel(
    state: BattleState,
    modelId: string,
    latestTopic: string,
    userFeedback: string
  ): string {
    const dispatchContext = this.dispatcher.dispatch(state, modelId);
    const references = dispatchContext.messages
      .filter((msg) => msg.role === 'assistant')
      .map((msg, index) => `Expert ${index + 1}: ${msg.content}`)
      .join('\n\n');

    const feedbackBlock = userFeedback.trim()
      ? `\nModerator feedback:\n${userFeedback}\n`
      : '';

    if (!references) {
      return latestTopic;
    }

    return [
      `Topic: ${latestTopic}`,
      feedbackBlock,
      'Review other experts and improve your answer. Keep it concise and evidence-based.',
      references
    ].join('\n\n');
  }

  private createEmptyRelayState(
    qualityThreshold: number,
    stabilizationDelta: number,
    maxRelayRounds: number,
    reason: string
  ): RelayState {
    return {
      mode: 'relay',
      quality_threshold: qualityThreshold,
      stabilization_delta: stabilizationDelta,
      max_relay_rounds: maxRelayRounds,
      current_answer: '',
      final_answer: '',
      final_score: 0,
      finalized: false,
      stop_reason: reason,
      rounds: [],
      model_scores: [],
    };
  }

  private initializeRelayScores(modelIds: string[]): Map<string, RelayModelScore> {
    const scores = new Map<string, RelayModelScore>();
    modelIds.forEach((modelId) => {
      scores.set(modelId, {
        model_id: modelId,
        contribution_score: 0,
        review_score: 0,
        total_score: 0,
        contributions: 0,
        reviews: 0,
        notes: [],
      });
    });
    return scores;
  }

  private toSortedRelayScores(scoreMap: Map<string, RelayModelScore>): RelayModelScore[] {
    return Array.from(scoreMap.values())
      .map((score) => ({
        ...score,
        contribution_score: Number(score.contribution_score.toFixed(2)),
        review_score: Number(score.review_score.toFixed(2)),
        total_score: Number(score.total_score.toFixed(2)),
      }))
      .sort((a, b) => b.total_score - a.total_score);
  }

  private buildRelayActorPrompt(input: { question: string; currentAnswer: string; role: 'draft' | 'improve' }): string {
    if (input.role === 'draft') {
      return [
        'You are participating in a multi-model relay to produce one final answer.',
        `Question: ${input.question}`,
        'Write the best possible first draft. Be accurate, practical, and concise.',
      ].join('\n\n');
    }

    return [
      'You are improving an existing answer in a multi-model relay.',
      `Question: ${input.question}`,
      'Current answer:',
      input.currentAnswer,
      'Return an improved final answer only. Fix mistakes, add missing key points, and keep concise structure.',
    ].join('\n\n');
  }

  private buildRelayReviewPrompt(question: string, candidateAnswer: string, previousScore: number): string {
    return [
      'You are a strict reviewer. Evaluate the candidate answer and return JSON only.',
      'Scoring dimensions are 0-10:',
      '- correctness (weight 0.4)',
      '- completeness (weight 0.25)',
      '- actionability (weight 0.2)',
      '- clarity (weight 0.15)',
      `Question: ${question}`,
      'Candidate answer:',
      candidateAnswer,
      `Previous total score: ${previousScore.toFixed(2)}`,
      'Return JSON with exact keys:',
      '{"correctness":number,"completeness":number,"actionability":number,"clarity":number,"summary":string,"needs_improvement":boolean}'
    ].join('\n\n');
  }

  private parseRelayReview(raw: string, previousScore: number): RelayReviewScore | null {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) {
      return null;
    }

    try {
      const parsed = JSON.parse(match[0]) as Record<string, unknown>;
      const correctness = this.normalizeBounded(parsed.correctness, 0, 0, 10);
      const completeness = this.normalizeBounded(parsed.completeness, 0, 0, 10);
      const actionability = this.normalizeBounded(parsed.actionability, 0, 0, 10);
      const clarity = this.normalizeBounded(parsed.clarity, 0, 0, 10);
      const summary = typeof parsed.summary === 'string' ? parsed.summary.trim() : '';
      const needsImprovement = typeof parsed.needs_improvement === 'boolean'
        ? parsed.needs_improvement
        : true;

      const total = Number((correctness * 0.4 + completeness * 0.25 + actionability * 0.2 + clarity * 0.15).toFixed(2));

      return {
        correctness,
        completeness,
        actionability,
        clarity,
        total,
        delta: Number((total - previousScore).toFixed(2)),
        summary: summary || 'No summary provided',
        needs_improvement: needsImprovement,
      };
    } catch {
      return null;
    }
  }

  private heuristicReview(answer: string, previousScore: number): RelayReviewScore {
    const length = answer.length;
    const hasStructuredMarkers = /(^|\n)(\d+\.|-|\*)\s+/.test(answer);
    const hasActionWords = /(should|must|steps|plan|implement|recommend)/i.test(answer);
    const hasConfidence = /(because|therefore|so that|for example|tradeoff)/i.test(answer);

    const correctness = length > 200 ? 8 : length > 100 ? 7 : 6;
    const completeness = hasStructuredMarkers ? 8 : 6.5;
    const actionability = hasActionWords ? 8 : 6;
    const clarity = hasConfidence ? 8 : 7;
    const total = Number((correctness * 0.4 + completeness * 0.25 + actionability * 0.2 + clarity * 0.15).toFixed(2));
    const delta = Number((total - previousScore).toFixed(2));

    return {
      correctness,
      completeness,
      actionability,
      clarity,
      total,
      delta,
      summary: 'Heuristic fallback review applied.',
      needs_improvement: total < 9 || delta >= 0.3,
    };
  }

  private updateRelayModelScores(
    scoreMap: Map<string, RelayModelScore>,
    actorId: string,
    reviewerId: string,
    role: 'draft' | 'improve',
    review: RelayReviewScore
  ): void {
    const actor = scoreMap.get(actorId);
    if (actor) {
      const roleBoost = role === 'draft' ? 0.8 : 1.0;
      const gainFromQuality = review.total * roleBoost;
      const gainFromDelta = Math.max(0, review.delta) * 1.5;
      actor.contribution_score += gainFromQuality + gainFromDelta;
      actor.contributions += 1;
      actor.notes.push(`${role} round score=${review.total.toFixed(2)} delta=${review.delta.toFixed(2)}`);
      actor.total_score = actor.contribution_score + actor.review_score;
    }

    const reviewer = scoreMap.get(reviewerId);
    if (reviewer) {
      reviewer.review_score += Math.max(0.5, review.total * 0.2);
      reviewer.reviews += 1;
      reviewer.notes.push(`reviewed round score=${review.total.toFixed(2)}`);
      reviewer.total_score = reviewer.contribution_score + reviewer.review_score;
    }
  }

  private normalizeBounded(value: unknown, fallback: number, min: number, max: number): number {
    const numeric = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(numeric)) {
      return fallback;
    }
    return Math.max(min, Math.min(max, numeric));
  }

}
