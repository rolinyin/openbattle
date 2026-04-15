import { spawn } from 'node:child_process';
import chalk from 'chalk';
import { ConfigManager } from '../../config/manager.js';
import { ConfigError } from '../../config/error.js';

export class ConfigCommand {
  private configManager: ConfigManager;

  constructor() {
    this.configManager = new ConfigManager();
  }

  async execute(): Promise<void> {
    try {
      const configPath = this.configManager.getConfigPath();

      // Ensure config file exists
      await this.configManager.ensureConfigFile();

      console.log(chalk.blue(`Opening configuration file:`));
      console.log(chalk.cyan(`  ${configPath}`));
      console.log();

      const editor = this.detectEditor();
      console.log(chalk.gray(`Using editor: ${editor}`));
      console.log();

      await this.openInEditor(editor, configPath);

      console.log();
      console.log(chalk.yellow('Validating configuration...'));

      await this.validateAfterEdit();

      console.log();
      console.log(chalk.green('✓ Configuration is valid!'));
    } catch (error) {
      if (error instanceof ConfigError) {
        throw new ConfigError(error.message);
      }
      if (error instanceof Error) {
        throw new Error(error.message);
      }
      throw new Error('Unknown error occurred');
    }
  }

  private detectEditor(): string {
    // Check EDITOR env variable first
    if (process.env.EDITOR) {
      return process.env.EDITOR;
    }

    // Check VISUAL env variable (for vi/vim)
    if (process.env.VISUAL) {
      return process.env.VISUAL;
    }

    // Check VISUAL_CODE env variable
    if (process.env.VISUAL_CODE) {
      return process.env.VISUAL_CODE;
    }

    // Try to detect based on terminal environment
    if (process.env.TERM_PROGRAM === 'vscode') {
      return 'code';
    }

    if (process.env.TERM_PROGRAM === 'iTerm.app') {
      // iTerm2 users likely prefer vim or nano
      return process.env.VISUAL || 'vim';
    }

    // OS defaults as safe fallback
    if (process.platform === 'darwin') {
      return 'open -W -t';
    }
    if (process.platform === 'win32') {
      return 'notepad';
    }
    return 'xdg-open';
  }

  private async openInEditor(editor: string, filePath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const { command, args } = this.parseEditorCommand(editor);

      // VS Code and code-insiders use --wait flag to wait for file close
      if ((command === 'code' || command === 'code-insiders') && !args.includes('--wait')) {
        args.push('--wait');
      }

      // macOS `open` default args if not provided
      if (command === 'open' && args.length === 0) {
        args.push('-W', '-t');
      }

      args.push(filePath);

      const editorProcess = spawn(command, args, {
        stdio: 'inherit',
        detached: false,
      });

      editorProcess.on('close', (code: number) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Editor exited with code ${code}`));
        }
      });

      editorProcess.on('error', (error) => {
        reject(new Error(`Failed to open editor '${editor}': ${error.message}. Please set EDITOR explicitly, e.g. EDITOR="vim"`));
      });
    });
  }

  private parseEditorCommand(editor: string): { command: string; args: string[] } {
    const tokens = editor.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];
    if (tokens.length === 0) {
      return { command: editor, args: [] };
    }

    const [rawCommand, ...rawArgs] = tokens;
    const normalize = (token: string): string => token.replace(/^"(.*)"$/, '$1');

    return {
      command: normalize(rawCommand ?? editor),
      args: rawArgs.map(normalize),
    };
  }

  private async validateAfterEdit(): Promise<void> {
    try {
      await this.configManager.load();
    } catch (error) {
      if (error instanceof ConfigError) {
        throw error;
      }
      throw new ConfigError(`Configuration validation failed: ${error}`);
    }
  }
}
