import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import type { AppConfig } from '../types/config.js';
import { ConfigError } from './error.js';
import { DEFAULT_CONFIG, validateConfig } from './schema.js';

export class ConfigManager {
  private configPath: string;

  constructor() {
    this.configPath = process.env.OPENBATTLE_CONFIG_PATH
      ? path.resolve(process.env.OPENBATTLE_CONFIG_PATH)
      : path.join(os.homedir(), '.config', 'openbattle', 'openbattle.json');
  }

  getConfigPath(): string {
    return this.configPath;
  }

  async ensureConfigFile(): Promise<void> {
    const dir = path.dirname(this.configPath);

    try {
      await fs.mkdir(dir, { mode: 0o700, recursive: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw new ConfigError(`Failed to create config directory: ${error}`);
      }
    }

    try {
      await fs.access(this.configPath);
    } catch {
      await fs.writeFile(this.configPath, JSON.stringify(DEFAULT_CONFIG, null, 2), {
        mode: 0o600,
      });
    }
  }

  async load(): Promise<AppConfig> {
    try {
      const content = await fs.readFile(this.configPath, 'utf-8');
      const config = JSON.parse(content) as unknown;
      const validatedConfig = validateConfig(config);
      const configWithEnv = this.mergeEnvOverrides(validatedConfig);
      return configWithEnv;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return this.mergeEnvOverrides(DEFAULT_CONFIG);
      }
      if (error instanceof SyntaxError) {
        throw new ConfigError(`Invalid JSON in config file: ${error.message}`);
      }
      if (error instanceof ConfigError) {
        throw error;
      }
      throw new ConfigError(`Failed to load config: ${error}`);
    }
  }

  async save(config: AppConfig): Promise<void> {
    await this.ensureConfigFile();

    const validatedConfig = validateConfig(config);
    await fs.writeFile(this.configPath, JSON.stringify(validatedConfig, null, 2), {
      mode: 0o600,
    });
  }

  mergeEnvOverrides(config: AppConfig): AppConfig {
    const env = process.env;

    const configWithEnv = { ...config };

    if (env.OPENBATTLE_MODE) {
      configWithEnv.version = env.OPENBATTLE_MODE;
    }

    if (env.OPENBATTLE_MAX_ROUNDS) {
      const maxRounds = parseInt(env.OPENBATTLE_MAX_ROUNDS, 10);
      if (!isNaN(maxRounds) && maxRounds > 0) {
        configWithEnv.battle_settings = {
          ...configWithEnv.battle_settings,
          max_rounds: maxRounds,
        };
      }
    }

    if (env.OPENBATTLE_PEER_REVIEW) {
      const peerReview = env.OPENBATTLE_PEER_REVIEW.toLowerCase() === 'true';
      configWithEnv.battle_settings = {
        ...configWithEnv.battle_settings,
        peer_review: peerReview,
      };
    }

    if (env.OPENBATTLE_ACTIVE_MODELS) {
      const activeModels = env.OPENBATTLE_ACTIVE_MODELS.split(',').map((m: string) => m.trim());
      configWithEnv.active_models = activeModels;
    }

    if (env.OPENBATTLE_API_KEY) {
      configWithEnv.models = configWithEnv.models.map((model) => ({
        ...model,
        api_key: env.OPENBATTLE_API_KEY as string,
      }));
    }

    return configWithEnv;
  }
}
