import { input } from '@inquirer/prompts';
import chalk from 'chalk';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import readline from 'node:readline';
import type { AppConfig } from '../../types/config.js';
import type { BattleState } from '../../types/battle.js';
import { ConfigManager } from '../../config/manager.js';
import { AdapterFactory } from '../../adapters/factory.js';
import { Orchestrator } from '../../core/orchestrator.js';
import { Scorer } from '../../scoring/scorer.js';
import { RankingSystem } from '../../scoring/ranking.js';
import type { AIProvider, ProviderType } from '../../types/adapters.js';

type BattleMode = 'classic' | 'relay';

interface BattleOptions {
  rounds?: number;
  topic?: string;
  mode?: BattleMode;
  qualityThreshold?: number;
  maxRelayRounds?: number;
  stabilizationDelta?: number;
  modelTimeoutMs?: number;
}

interface EscInterrupt {
  isStopRequested: () => boolean;
  abortController: AbortController;
  cleanup: () => void;
}

function createEscInterrupt(): EscInterrupt {
  const stdin = process.stdin;
  const abortController = new AbortController();
  let stopRequested = false;
  let enabled = false;
  const wasRawMode = stdin.isTTY ? stdin.isRaw : undefined;
  const wasPaused = stdin.isPaused();

  const onKeypress = (_str: string, key: { name?: string; ctrl?: boolean } | undefined): void => {
    if (!key) {
      return;
    }
    if (key.name === 'escape' && !stopRequested) {
      stopRequested = true;
      abortController.abort();
      process.stdout.write(`\n${chalk.yellow('⏹️  Stop requested (Esc), finishing current round...')}\n`);
    }
  };

  if (stdin.isTTY) {
    enabled = true;
    readline.emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('keypress', onKeypress);
  }

  return {
    isStopRequested: () => stopRequested,
    abortController,
    cleanup: () => {
      if (!enabled) {
        return;
      }
      stdin.off('keypress', onKeypress);
      if (stdin.isTTY && wasRawMode !== undefined) {
        stdin.setRawMode(wasRawMode);
      }
      if (wasPaused) {
        stdin.pause();
      }
    },
  };
}

export const execute = async (options: BattleOptions = {}): Promise<void> => {
  try {
    console.log(chalk.cyan.bold('\n🎮 OpenBattle Arena\n'));

    const configManager = new ConfigManager();
    const config = await configManager.load();

    if (config.active_models.length === 0) {
      throw new Error('No active models configured. Use "openbattle models" to enable models.');
    }

    const topic = options.topic || await input({
      message: chalk.yellow('Enter battle topic:'),
      validate: (input) => input.trim().length > 0 || 'Topic cannot be empty',
    });

    const models = await initializeModels(config);
    if (models.size === 0) {
      throw new Error('Failed to initialize any models. Please check your API keys.');
    }

    console.log(chalk.green(`\n✓ Initialized ${models.size} models:`));
    models.forEach((_, modelId) => {
      console.log(chalk.gray(`  - ${modelId}`));
    });

    const rawRounds = options.rounds ?? config.battle_settings.max_rounds;
    const maxRounds = typeof rawRounds === 'number' ? rawRounds : Number(rawRounds);
    if (!Number.isFinite(maxRounds) || maxRounds < 1) {
      throw new Error('Invalid rounds value. Please provide a positive integer.');
    }
    const mode = options.mode ?? 'relay';
    const orchestrator = new Orchestrator(models, maxRounds);

    console.log(chalk.cyan(`\n⚔️  Starting battle: ${topic}`));
    console.log(chalk.gray(`   Mode: ${mode}`));
    console.log(chalk.gray(`   Max rounds: ${maxRounds}\n`));

    if (mode === 'relay') {
      const qualityThreshold = options.qualityThreshold ?? 9.0;
      const derivedRelayRounds = Math.max(models.size, 1);
      const manualRelayRounds =
        typeof options.maxRelayRounds === 'number' && Number.isFinite(options.maxRelayRounds)
          ? options.maxRelayRounds
          : undefined;
      const hasManualRelayRounds = manualRelayRounds !== undefined;
      const maxRelayRounds = hasManualRelayRounds
        ? Math.max(1, Math.floor(manualRelayRounds))
        : derivedRelayRounds;
      const stabilizationDelta = options.stabilizationDelta ?? 0.3;
      const modelTimeoutMs = options.modelTimeoutMs ?? 120000;
      console.log(chalk.gray(`   Relay max rounds: ${maxRelayRounds} (${hasManualRelayRounds ? 'manual' : 'by active model count'})`));

      const escInterrupt = createEscInterrupt();
      let relayState: BattleState;
      try {
        relayState = await orchestrator.executeRelaySession(topic, {
          qualityThreshold,
          maxRelayRounds,
          stabilizationDelta,
          modelTimeoutMs,
          shouldStop: escInterrupt.isStopRequested,
          abortSignal: escInterrupt.abortController.signal,
          onProgress: (event) => {
            if (event.stage === 'start') {
              console.log(chalk.dim(`   ${event.message}`));
              return;
            }
            if (event.stage === 'round_start') {
              console.log(chalk.cyan(`\n[relay] Round ${event.round}: ${event.actorId} (${event.role})`));
              console.log(chalk.gray(`        reviewer: ${event.reviewerId}`));
              return;
            }
            if (event.stage === 'actor_done') {
              console.log(chalk.gray(`        actor done, answer length: ${event.answerLength}`));
              console.log(chalk.dim(`        preview: ${event.answerPreview.replace(/\n/g, ' ')}`));
              return;
            }
            if (event.stage === 'review_done') {
              console.log(chalk.gray(`        review done, score: ${event.score.toFixed(2)} (delta ${event.delta.toFixed(2)})`));
              return;
            }
            console.log(chalk.gray(`   relay complete: ${event.reason}, final score ${event.finalScore.toFixed(2)}`));
          },
        });
      } finally {
        escInterrupt.cleanup();
      }

      await displayRelayResult(relayState);
      await saveBattleState(relayState, topic);

      console.log(chalk.cyan.bold('\n🏁 Relay complete!\n'));
      return;
    }

    let state = await executeRound(orchestrator, topic, 1);

    let round = 2;
    let shouldContinue = true;

    while (round <= maxRounds && shouldContinue) {
      const moderationResult = await userModeration(round, state);
      if (moderationResult.shouldStop) {
        shouldContinue = false;
        break;
      }

      state = await executeRound(orchestrator, moderationResult.userFeedback || '', round, state);
      round++;
    }

    await saveBattleState(state, topic);
    await displayFinalScoring(state);

    console.log(chalk.cyan.bold('\n🏁 Battle complete!\n'));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Error executing battle: ${message}`);
  }
};

async function initializeModels(config: AppConfig): Promise<Map<string, AIProvider>> {
  const models = new Map<string, AIProvider>();

  for (const modelId of config.active_models) {
    const modelConfig = config.models.find((m) => m.id === modelId);
    if (!modelConfig) {
      console.log(chalk.yellow(`Warning: Model configuration not found for ${modelId}`));
      continue;
    }

    if (!modelConfig.enabled || !modelConfig.api_key) {
      console.log(chalk.yellow(`Warning: Model ${modelId} is disabled or has no API key`));
      continue;
    }

    try {
      const adapter = AdapterFactory.create(
        modelConfig.provider as ProviderType,
        modelConfig.api_key,
        modelConfig.id
      );
      models.set(modelId, adapter);
    } catch (error) {
      console.log(chalk.yellow(`Warning: Failed to initialize ${modelId}: ${(error as Error).message}`));
    }
  }

  return models;
}

async function executeRound(
  orchestrator: Orchestrator,
  prompt: string,
  roundNumber: number,
  previousState?: BattleState
): Promise<BattleState> {
  console.log(chalk.cyan.bold(`\n─── Round ${roundNumber} ───\n`));

  if (roundNumber === 1) {
    const state = await orchestrator.executeRound1(prompt);
    await displayStreamingResponses(state, roundNumber);
    return state;
  }

  if (!previousState) {
    throw new Error('Previous state is required for round >= 2');
  }

  const state = await orchestrator.executeRoundN(previousState, prompt);
  await displayStreamingResponses(state, roundNumber);
  return state;
}

async function displayStreamingResponses(state: BattleState, roundNumber: number): Promise<void> {
  const modelColors = [
    chalk.blue,
    chalk.green,
    chalk.magenta,
    chalk.yellow,
    chalk.cyan,
  ];

  let colorIndex = 0;
  const modelColorMap = new Map<string, typeof chalk.blue>();

  state.models.forEach((modelId) => {
    modelColorMap.set(modelId, modelColors[colorIndex % modelColors.length]);
    colorIndex++;
  });

  const messagesByModel = new Map<string, string[]>();
  state.models.forEach((modelId) => {
    messagesByModel.set(modelId, []);
  });

  const roundAssistantMessages = state.messages.filter(
    (message) => message.role === 'assistant'
  ).slice(-state.models.length);

  roundAssistantMessages.forEach((message) => {
    if (message.role === 'assistant') {
      const messages = messagesByModel.get(message.model_id) || [];
      messages.push(message.content);
      messagesByModel.set(message.model_id, messages);
    }
  });

  for (const [modelId, messages] of messagesByModel.entries()) {
    const color = modelColorMap.get(modelId) || chalk.white;
    const displayName = modelId.split('-')[0] || modelId;
    const tag = chalk.dim(`[round ${roundNumber}]`);

    console.log(color.bold(`\n${displayName}: ${tag}`));

    for (const message of messages) {
      console.log(color(message));
    }

    console.log(color.dim('\n✓ Done\n'));
  }
}

async function displayRelayResult(state: BattleState): Promise<void> {
  const relay = state.relay;
  if (!relay) {
    return;
  }

  console.log(chalk.cyan.bold('\n─── Relay Rounds ───\n'));

  relay.rounds.forEach((round) => {
    console.log(
      chalk.white(
        `Round ${round.round} · ${round.role.toUpperCase()} · ${round.actor_model_id} -> Review by ${round.reviewer_model_id}`
      )
    );
    console.log(chalk.gray('Answer:'));
    console.log(chalk.white(round.answer));
    console.log(chalk.dim(`Score: ${round.review.total.toFixed(2)} (delta ${round.review.delta.toFixed(2)})`));
    console.log(chalk.dim(`Reviewer note: ${round.review.summary}`));
    console.log();
  });

  if (relay.stop_reason) {
    console.log(chalk.gray(`Stop reason: ${relay.stop_reason}`));
  }
  console.log(chalk.gray(`Final score: ${relay.final_score.toFixed(2)} / 10`));

  console.log(chalk.cyan.bold('\n🧠 Final Answer\n'));
  console.log(chalk.white(relay.final_answer || '(empty answer)'));

  console.log(chalk.cyan.bold('\n📊 Model Leaderboard\n'));
  relay.model_scores.forEach((score, index) => {
    const rank = `${index + 1}.`.padEnd(3);
    console.log(
      chalk.white(
        `${rank}${score.model_id.padEnd(24)} total=${score.total_score.toFixed(2)} `
        + `contrib=${score.contribution_score.toFixed(2)} review=${score.review_score.toFixed(2)} `
        + `(${score.contributions} contrib/${score.reviews} reviews)`
      )
    );
  });
  console.log();
}

interface ModerationResult {
  shouldStop: boolean;
  userFeedback?: string;
}

async function userModeration(round: number, state: BattleState): Promise<ModerationResult> {
  console.log(chalk.gray(`\n─── User Moderation (Round ${round}) ───\n`));
  console.log(chalk.dim('Commands: /stop (end battle), /info (show status), /save (save battle)\n'));

  const inputText = await input({
    message: chalk.yellow('Enter feedback or command (or press Enter to continue):'),
    default: '',
  });

  if (inputText.trim() === '/stop') {
    console.log(chalk.red('\n⏹️  Battle stopped by user\n'));
    return { shouldStop: true };
  }

  if (inputText.trim() === '/info') {
    displayBattleInfo(state);
    return await userModeration(round, state);
  }

  if (inputText.trim() === '/save') {
    const outputPath = await saveBattleState(state);
    console.log(chalk.green(`\n💾 Battle saved to: ${outputPath}\n`));
    return await userModeration(round, state);
  }

  return { shouldStop: false, userFeedback: inputText };
}

function displayBattleInfo(state: BattleState): void {
  console.log(chalk.cyan.bold('\n📊 Battle Status:\n'));
  console.log(chalk.white(`Current Round: ${state.current_round}`));
  console.log(chalk.white(`Max Rounds: ${state.max_rounds}`));
  console.log(chalk.white(`Active Models: ${state.models.join(', ')}`));
  console.log(chalk.white(`Total Messages: ${state.messages.length}`));

  if (state.messages.length > 0) {
    console.log(chalk.cyan.bold('\n📝 Recent Messages:\n'));
    state.messages.slice(-5).forEach((msg, i) => {
      console.log(chalk.gray(`${i + 1}. [${msg.model_id}] ${msg.content.slice(0, 50)}...`));
    });
  }

  console.log();
}

async function saveBattleState(state: BattleState, topic?: string): Promise<string> {
  const battleLogsDir = path.join(process.cwd(), 'battle-logs');
  await fs.mkdir(battleLogsDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const topicSlug = topic
    ? topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
    : 'battle';
  const filePath = path.join(battleLogsDir, `${topicSlug || 'battle'}-${timestamp}.json`);

  await fs.writeFile(filePath, JSON.stringify(state, null, 2), 'utf-8');
  return filePath;
}

async function displayFinalScoring(state: BattleState): Promise<void> {
  console.log(chalk.cyan.bold('\n📊 Final Scoring\n'));

  const responses = new Map<string, string>();
  state.messages.forEach((message) => {
    if (message.role === 'assistant') {
      const existing = responses.get(message.model_id) || '';
      responses.set(message.model_id, existing + message.content);
    }
  });

  const scorer = new Scorer();
  const scores = scorer.score(responses);

  const rankingSystem = new RankingSystem();
  const expertIds = Array.from(state.models);
  const probabilities = rankingSystem.calculateBradleyTerry(expertIds);

  console.log(chalk.cyan.bold('Leaderboard:\n'));

  const leaderboard = expertIds.map((id) => ({
    id,
    score: scores.get(id) || 0,
    probability: probabilities.get(id) || 0,
  }));

  leaderboard.sort((a, b) => b.score - a.score);

  const tableData = leaderboard.map((entry, index) => {
    const color = index === 0 ? chalk.green : chalk.white;
    const rankIcon = index === 0 ? '👑' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`;

    return color(
      `${rankIcon} ${entry.id.padEnd(20)} Score: ${(entry.score * 10).toFixed(2)} | Win Probability: ${(entry.probability * 100).toFixed(1)}%`
    );
  });

  console.log(tableData.join('\n'));

  if (leaderboard.length > 0) {
    const winner = leaderboard[0];
    console.log(chalk.cyan.bold('\n🏆 Winner:'));
    console.log(chalk.green.bold(`  ${winner.id}`));
    console.log(chalk.white(`  Score: ${(winner.score * 10).toFixed(2)}/10`));
    console.log(chalk.white(`  Win Probability: ${(winner.probability * 100).toFixed(1)}%`));
  }

  console.log();
}
