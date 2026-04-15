import type { AppConfig } from '../types/config.js';

export const DEFAULT_CONFIG: AppConfig = {
  version: '1.0.0',
  active_models: [],
  models: [],
  battle_settings: {
    max_rounds: 3,
    peer_review: true,
  },
};

export function validateConfig(config: unknown): AppConfig {
  if (!config || typeof config !== 'object') {
    throw new Error('Config must be an object');
  }

  const cfg = config as Record<string, unknown>;

  if (!cfg.version || typeof cfg.version !== 'string') {
    throw new Error('Config must have a valid version field');
  }

  if (!cfg.models || !Array.isArray(cfg.models)) {
    throw new Error('Config must have a models array');
  }

  for (const [index, model] of cfg.models.entries()) {
    if (!model || typeof model !== 'object') {
      throw new Error(`Model at index ${index} must be an object`);
    }

    const m = model as Record<string, unknown>;

    if (!m.id || typeof m.id !== 'string') {
      throw new Error(`Model at index ${index} must have a valid id`);
    }

    if (!m.provider || typeof m.provider !== 'string') {
      throw new Error(`Model at index ${index} must have a valid provider`);
    }

    if (typeof m.api_key !== 'string') {
      throw new Error(`Model at index ${index} must have a valid api_key`);
    }

    if (typeof m.enabled !== 'boolean') {
      throw new Error(`Model at index ${index} must have a valid enabled boolean`);
    }
  }

  if (!cfg.active_models || !Array.isArray(cfg.active_models)) {
    throw new Error('Config must have an active_models array');
  }

  for (const [index, activeModelId] of cfg.active_models.entries()) {
    if (typeof activeModelId !== 'string') {
      throw new Error(`active_models at index ${index} must be a string`);
    }
  }

  if (!cfg.battle_settings || typeof cfg.battle_settings !== 'object') {
    throw new Error('Config must have battle_settings object');
  }

  const battleSettings = cfg.battle_settings as Record<string, unknown>;

  if (typeof battleSettings.max_rounds !== 'number' || battleSettings.max_rounds < 1) {
    throw new Error('battle_settings.max_rounds must be a positive number');
  }

  if (typeof battleSettings.peer_review !== 'boolean') {
    throw new Error('battle_settings.peer_review must be a boolean');
  }

  return config as AppConfig;
}
