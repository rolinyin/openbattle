import chalk from 'chalk';
import { execute as executeConnect } from './commands/connect.js';
import { execute as executeModels } from './commands/models.js';
import { ConfigCommand } from './commands/config.js';
import { execute as executeBattle } from './commands/battle.js';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { createInterface } from 'node:readline/promises';
import readline from 'node:readline';

const CONFIG_PATH = join(homedir(), '.config', 'openbattle', 'openbattle.json');

interface REPLState {
  running: boolean;
  battleActive: boolean;
}

interface KeyInfo {
  name?: string;
  ctrl?: boolean;
  meta?: boolean;
}
const OVERLAY_ROWS = 5;

const COMMAND_HINTS: Array<{ command: string; description: string }> = [
  { command: '/connect', description: 'Configure API keys' },
  { command: '/models', description: 'Show/toggle active models' },
  { command: '/config', description: 'Open config file' },
];

function getRunnableModelCount(config: {
  active_models?: string[];
  models?: Array<{ id?: string; enabled?: boolean; api_key?: string }>;
}): number {
  const activeSet = new Set(config.active_models ?? []);
  return (config.models ?? []).filter((model) =>
    Boolean(model.id && activeSet.has(model.id) && model.enabled && model.api_key)
  ).length;
}

export class REPL {
  private state: REPLState = {
    running: true,
    battleActive: false
  };

  constructor() {
    this.showWelcome();
  }

  private showWelcome(): void {
    console.log();
    console.log(chalk.cyan.bold('╔════════════════════════════════════════╗'));
    console.log(chalk.cyan.bold('║') + ' ' + chalk.yellow.bold('🎮 OpenBattle') + ' ' + ' '.repeat(35) + chalk.cyan.bold('║'));
    console.log(chalk.cyan.bold('║') + ' ' + chalk.dim('AI Model Battle') + ' ' + ' '.repeat(36) + chalk.cyan.bold('║'));
    console.log(chalk.cyan.bold('╚════════════════════════════════════════╝'));
    console.log();
    this.checkConfig();
  }

  private checkConfig(): void {
    if (!existsSync(CONFIG_PATH)) {
      console.log(chalk.yellow('⚠️  No configuration found. Run ') + chalk.cyan('/connect') + chalk.yellow(' to setup API keys.'));
    } else {
      try {
        const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf-8'));
        const runnableCount = getRunnableModelCount(config);
        if (runnableCount === 0) {
          console.log(chalk.yellow('⚠️  No enabled models. Run ') + chalk.cyan('/connect') + chalk.yellow(' or ') + chalk.cyan('/models') + chalk.yellow(' to setup.'));
        } else {
          console.log(chalk.green(`✅ Ready with ${runnableCount} active model${runnableCount > 1 ? 's' : ''}`));
        }
      } catch {
        console.log(chalk.yellow('⚠️  Invalid configuration. Run ') + chalk.cyan('/connect') + chalk.yellow(' to fix.'));
      }
    }
    console.log();
  }

  private async readCommandInput(): Promise<string> {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      const rl = createInterface({
        input: process.stdin,
        output: process.stdout,
      });

      try {
        return await rl.question(chalk.cyan('› '));
      } finally {
        rl.close();
      }
    }

    const promptText = chalk.cyanBright('› ');
    return await new Promise<string>((resolve, reject) => {
      const stdin = process.stdin;
      const stdout = process.stdout;
      const wasRawMode = stdin.isRaw;
      const wasPaused = stdin.isPaused();
      let buffer = '';
      let settled = false;
      let renderedLineCount = 0;
      let selectedCommandIndex = -1;

      const getMatchedCommands = (): Array<{ command: string; description: string }> => {
        const trimmed = buffer.trim();
        if (!trimmed.startsWith('/')) {
          return [];
        }
        return COMMAND_HINTS
          .filter((item) => item.command.startsWith(trimmed))
          .slice(0, OVERLAY_ROWS);
      };

      const cleanup = (): void => {
        stdin.off('keypress', onKeypress);
        stdin.off('end', onStreamEnd);
        stdin.off('close', onStreamEnd);
        if (stdin.isTTY) {
          stdin.setRawMode(wasRawMode ?? false);
        }
        if (wasPaused) {
          stdin.pause();
        }
        stdout.write('\u001b[?25h');
      };

      const settle = (handler: () => void): void => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        handler();
      };

      const render = (): void => {
        stdout.write('\r\u001b[J');

        const overlayLines: string[] = new Array(OVERLAY_ROWS).fill('');
        const matched = getMatchedCommands();
        if (matched.length > 0) {
          if (selectedCommandIndex >= matched.length) {
            selectedCommandIndex = 0;
          }
          for (let i = 0; i < matched.length; i++) {
            const item = matched[i];
            const isSelected = i === selectedCommandIndex;
            const line = `  ${item.command.padEnd(10)} ${item.description}`;
            overlayLines[i] = isSelected ? chalk.cyan(line) : chalk.dim(line);
          }
        }

        const lines: string[] = [];
        lines.push(`${promptText}${buffer}`);
        lines.push(...overlayLines);

        stdout.write(`${lines.join('\n')}`);
        renderedLineCount = lines.length;
        stdout.write(`\u001b[${renderedLineCount - 1}A\r`);
        stdout.write(`${promptText}${buffer}`);
      };

      const onStreamEnd = (): void => {
        settle(() => resolve(''));
      };

      const onKeypress = (str: string, key: KeyInfo | undefined): void => {
        if (!key) {
          return;
        }

        if (key.ctrl && key.name === 'c') {
          settle(() => {
            const abortError = new Error('Prompt aborted by user');
            abortError.name = 'AbortPromptError';
            reject(abortError);
          });
          return;
        }

        if (key.name === 'return' || key.name === 'enter') {
          const matched = getMatchedCommands();
          if (matched.length > 0 && selectedCommandIndex >= 0) {
            buffer = matched[selectedCommandIndex].command;
            selectedCommandIndex = -1;
            render();
            return;
          }
          settle(() => {
            if (renderedLineCount > 0) {
              stdout.write(`\u001b[${renderedLineCount - 1}B\r`);
            }
            stdout.write('\u001b[J');
            stdout.write(`${promptText}${buffer}\n`);
            resolve(buffer);
          });
          return;
        }

        if (key.name === 'backspace') {
          if (buffer.length > 0) {
            buffer = buffer.slice(0, -1);
            selectedCommandIndex = -1;
            render();
          }
          return;
        }

        if (key.name === 'up' || key.name === 'down') {
          const matched = getMatchedCommands();
          if (matched.length > 0) {
            if (selectedCommandIndex < 0) {
              selectedCommandIndex = 0;
            } else if (key.name === 'up') {
              selectedCommandIndex = (selectedCommandIndex - 1 + matched.length) % matched.length;
            } else {
              selectedCommandIndex = (selectedCommandIndex + 1) % matched.length;
            }
            render();
          }
          return;
        }

        if (key.name === 'tab') {
          const matched = getMatchedCommands();
          if (matched.length > 0) {
            buffer = matched[selectedCommandIndex >= 0 ? selectedCommandIndex : 0].command;
            selectedCommandIndex = -1;
            render();
          }
          return;
        }

        if (!key.ctrl && !key.meta && str) {
          buffer += str;
          selectedCommandIndex = -1;
          render();
        }
      };

      readline.emitKeypressEvents(stdin);
      stdin.setRawMode(true);
      stdin.resume();
      stdout.write('\u001b[?25h');
      stdin.on('keypress', onKeypress);
      stdin.on('end', onStreamEnd);
      stdin.on('close', onStreamEnd);
      render();
    });
  }

  private async parseCommand(input: string): Promise<void> {
    const trimmed = input.trim();
    
    if (!trimmed) {
      return;
    }

    if (trimmed === '/connect') {
      await this.handleConnect();
      return;
    }

    if (trimmed === '/models') {
      await this.handleModels();
      return;
    }

    if (trimmed === '/config') {
      await this.handleConfig();
      return;
    }

    if (trimmed.startsWith('start ')) {
      const topic = trimmed.slice(6).trim();
      if (topic) {
        await this.handleBattle(topic);
      } else {
        console.log(chalk.red('❌ Usage: start <topic>'));
      }
      return;
    }

    // If not a command, treat as topic
    await this.handleBattle(trimmed);
  }

  private async handleConnect(): Promise<void> {
    try {
      await executeConnect();
      console.log();
      this.checkConfig();
    } catch (error) {
      console.error(chalk.red('❌ Connect failed:'), error);
    }
  }

  private async handleModels(): Promise<void> {
    try {
      await executeModels();
      console.log();
      this.checkConfig();
    } catch (error) {
      console.error(chalk.red('❌ Models command failed:'), error);
    }
  }

  private async handleConfig(): Promise<void> {
    try {
      const configCommand = new ConfigCommand();
      await configCommand.execute();
    } catch (error) {
      console.error(chalk.red('❌ Config failed:'), error);
    }
  }

  private async handleBattle(topic: string): Promise<void> {
    if (!existsSync(CONFIG_PATH)) {
      console.log(chalk.red('❌ No configuration found. Run ') + chalk.cyan('/connect') + chalk.red(' first.'));
      return;
    }

    try {
      const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf-8'));
      const runnableCount = getRunnableModelCount(config);

      if (runnableCount === 0) {
        console.log(chalk.red('❌ No enabled models. Run ') + chalk.cyan('/models') + chalk.red(' to enable models.'));
        return;
      }

      this.state.battleActive = true;
      await executeBattle({ topic });
      this.state.battleActive = false;
      console.log();
    } catch (error) {
      this.state.battleActive = false;
      console.error(chalk.red('❌ Battle failed:'), error);
    }
  }

  public async start(): Promise<void> {
    while (this.state.running) {
      try {
        const userInput = await this.readCommandInput();
        await this.parseCommand(userInput);
      } catch (error: unknown) {
        const typedError = error as { name?: string };
        if (typedError?.name === 'AbortPromptError') {
          // User pressed Ctrl+C
          console.log();
          if (this.state.battleActive) {
            console.log(chalk.yellow('Battle interrupted.'));
            this.state.battleActive = false;
          } else {
            this.state.running = false;
            console.log(chalk.green('👋 Goodbye!'));
          }
        } else if (typedError?.name === 'AbortError') {
          console.log();
          this.state.running = false;
          console.log(chalk.green('👋 Goodbye!'));
        } else {
          console.error(chalk.red('❌ Error:'), error);
        }
      }
    }
  }
}
