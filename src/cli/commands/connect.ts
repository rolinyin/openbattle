import type { AppConfig } from '../../types/config.js';
import { ConfigManager } from '../../config/manager.js';
import { ConfigError } from '../../config/error.js';
import { password, confirm } from '@inquirer/prompts';
import { multiSelectWithEsc, selectWithEsc } from '../prompt-utils.js';
import chalk from 'chalk';

const PROVIDERS = [
  { id: 'openai', name: 'OpenAI' },
  { id: 'anthropic', name: 'Anthropic' },
  { id: 'deepseek', name: 'DeepSeek' },
  { id: 'ark', name: 'ByteDance Ark' },
  { id: 'ali', name: 'Alibaba' },
  { id: 'zhipu', name: 'Zhipu' },
  { id: 'kimi', name: 'Kimi' },
  { id: 'minmax', name: 'MiniMax' },
  { id: 'gemini', name: 'Gemini' },
] as const;

const AVAILABLE_MODELS = [
  { id: 'gpt-4', name: 'GPT-4 (OpenAI)', provider: 'openai' },
  { id: 'gpt-4-turbo', name: 'GPT-4 Turbo (OpenAI)', provider: 'openai' },
  { id: 'gpt-3.5-turbo', name: 'GPT-3.5 Turbo (OpenAI)', provider: 'openai' },
  { id: 'claude-3-opus', name: 'Claude 3 Opus (Anthropic)', provider: 'anthropic' },
  { id: 'claude-3-sonnet', name: 'Claude 3 Sonnet (Anthropic)', provider: 'anthropic' },
  { id: 'claude-3-haiku', name: 'Claude 3 Haiku (Anthropic)', provider: 'anthropic' },
  { id: 'claude-3-5-sonnet', name: 'Claude 3.5 Sonnet (Anthropic)', provider: 'anthropic' },
  { id: 'deepseek-chat', name: 'DeepSeek Chat (DeepSeek)', provider: 'deepseek' },
  { id: 'doubao-seed-1-6-250615', name: 'Doubao Seed 1.6 (Ark)', provider: 'ark' },
  { id: 'doubao-seed-1-6-flash-250615', name: 'Doubao Seed 1.6 Flash (Ark)', provider: 'ark' },
  { id: 'deepseek-r1-250528', name: 'DeepSeek R1 (Ark)', provider: 'ark' },
  { id: 'qwen-max-latest', name: 'Qwen Max Latest (Alibaba)', provider: 'ali' },
  { id: 'qwen-plus-latest', name: 'Qwen Plus Latest (Alibaba)', provider: 'ali' },
  { id: 'glm-4.5', name: 'GLM-4.5 (Zhipu)', provider: 'zhipu' },
  { id: 'glm-4.5-air', name: 'GLM-4.5-Air (Zhipu)', provider: 'zhipu' },
  { id: 'moonshot-v1-128k', name: 'Moonshot v1 128k (Kimi)', provider: 'kimi' },
  { id: 'moonshot-v1-32k', name: 'Moonshot v1 32k (Kimi)', provider: 'kimi' },
  { id: 'abab6.5s-chat', name: 'abab6.5s-chat (MiniMax)', provider: 'minmax' },
  { id: 'abab7-preview', name: 'abab7-preview (MiniMax)', provider: 'minmax' },
  { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro (Gemini)', provider: 'gemini' },
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash (Gemini)', provider: 'gemini' },
];

/**
 * Mask an API key for display (sk-****1234)
 */
function maskKey(key: string): string {
  if (!key) return '';
  if (key.length <= 8) return '****';
  return key.substring(0, 3) + '****' + key.substring(key.length - 4);
}

/**
 * Validate API key format
 */
function validateKey(
  key: string,
  providerId: typeof PROVIDERS[number]['id']
): { valid: boolean; message?: string } {
  if (!key || key.trim().length === 0) {
    return { valid: false, message: 'API key cannot be empty' };
  }

  const trimmedKey = key.trim();

  if (providerId === 'anthropic' && !trimmedKey.startsWith('sk-ant-')) {
    return { valid: false, message: 'Anthropic key should start with "sk-ant-"' };
  }

  if (providerId === 'anthropic') {
    if (trimmedKey.length < 32) {
      return { valid: false, message: 'API key appears too short' };
    }
    return { valid: true };
  }

  if (trimmedKey.length < 8) {
    return { valid: false, message: 'API key appears too short' };
  }

  return { valid: true };
}

/**
 * Display configured models with their status
 */
function displayKeys(config: AppConfig): void {
  console.log(chalk.bold('\n📋 Configured Models:\n'));

  if (config.models.length === 0) {
    console.log(chalk.yellow('  No models configured yet.\n'));
    return;
  }

  config.models.forEach((model) => {
    const status = model.enabled ? chalk.green('✓ Enabled') : chalk.dim('✗ Disabled');
    const maskedKey = maskKey(model.api_key);
    const isActive = config.active_models.includes(model.id);
    const activeLabel = isActive ? chalk.cyan('[ACTIVE]') : '';

    console.log(`  ${chalk.bold(model.id)} ${activeLabel}`);
    console.log(`    Provider: ${model.provider}`);
    console.log(`    Status:   ${status}`);
    console.log(`    API Key:  ${chalk.dim(maskedKey)}`);
    console.log();
  });
}

/**
 * Execute the connect command
 */
export async function execute(): Promise<void> {
  const manager = new ConfigManager();

  try {
    await manager.ensureConfigFile();
    console.log(chalk.cyan('🔍 Loading configuration...'));
    const config = await manager.load();

    displayKeys(config);

    const providerId = await selectWithEsc(
      'Which provider would you like to configure?',
      PROVIDERS.map((provider) => ({
        name: provider.name,
        value: provider.id,
      })),
      0
    );

    if (!providerId) {
      console.log(chalk.yellow('\n⚠️  Cancelled'));
      return;
    }

    const selectedProvider = PROVIDERS.find((provider) => provider.id === providerId);
    const providerModels = AVAILABLE_MODELS.filter((model) => model.provider === providerId);
    if (!selectedProvider || providerModels.length === 0) {
      console.error(chalk.red('❌ Error: Invalid provider selection'));
      return;
    }

    const selectedModelIds = await multiSelectWithEsc(
      `Select ${selectedProvider.name} models to add (default none selected)`,
      providerModels.map((model) => ({
        name: model.name,
        value: model.id,
      })),
      new Set<string>()
    );

    if (!selectedModelIds) {
      console.log(chalk.yellow('\n⚠️  Cancelled'));
      return;
    }

    if (selectedModelIds.size === 0) {
      console.log(chalk.yellow('\n⚠️  No model selected. Cancelled.\n'));
      return;
    }

    const apiKey = await password({
      message: `Enter API key for ${selectedProvider.name} (leave empty to cancel):`,
      mask: '*',
    });

    if (!apiKey.trim()) {
      console.log(chalk.yellow('\n⚠️  Cancelled'));
      return;
    }

    const validation = validateKey(apiKey, selectedProvider.id);
    if (!validation.valid) {
      console.error(chalk.red(`❌ Invalid API key: ${validation.message}`));
      return;
    }

    const updatedConfig: AppConfig = {
      ...config,
      models: config.models
        .filter((m) => !selectedModelIds.has(m.id))
        .concat(
          providerModels
            .filter((model) => selectedModelIds.has(model.id))
            .map((model) => ({
              id: model.id,
              provider: model.provider,
              api_key: apiKey,
              enabled: true,
            }))
        ),
    };

    const activeModelIds = new Set(updatedConfig.active_models);
    for (const modelId of selectedModelIds) {
      activeModelIds.add(modelId);
    }
    updatedConfig.active_models = Array.from(activeModelIds);

    const shouldSave = await confirm({
      message: `Save ${selectedProvider.name} configuration for ${selectedModelIds.size} model(s) with key: ${chalk.dim(maskKey(apiKey))}?`,
      default: true,
    });

    if (!shouldSave) {
      console.log(chalk.yellow('⚠️  Configuration cancelled'));
      return;
    }

    await manager.save(updatedConfig);

    console.log(chalk.green('\n✅ Configuration saved successfully!'));
    console.log(chalk.dim(`   Provider: ${selectedProvider.name}`));
    console.log(chalk.dim(`   Models added: ${Array.from(selectedModelIds).join(', ')}`));
    console.log(chalk.dim('   Status: Enabled'));
    console.log(chalk.dim(`   API Key: ${maskKey(apiKey)}`));
    console.log();
  } catch (error: unknown) {
    const typedError = error as { name?: string };
    if (typedError?.name === 'ExitPromptError' || typedError?.name === 'AbortPromptError') {
      console.log(chalk.yellow('\n⚠️  Cancelled'));
      return;
    }
    if (error instanceof ConfigError) {
      console.error(chalk.red(`❌ Configuration error: ${error.message}`));
    } else if (error instanceof Error) {
      console.error(chalk.red(`❌ Error: ${error.message}`));
    } else {
      console.error(chalk.red('❌ An unknown error occurred'));
    }
  }
}

/**
 * List command - display current configuration
 */
export async function list(): Promise<void> {
  const manager = new ConfigManager();

  try {
    console.log(chalk.cyan('🔍 Loading configuration...'));
    const config = await manager.load();
    displayKeys(config);
  } catch (error: unknown) {
    if (error instanceof ConfigError) {
      console.error(chalk.red(`❌ Configuration error: ${error.message}`));
    } else if (error instanceof Error) {
      console.error(chalk.red(`❌ Error: ${error.message}`));
    } else {
      console.error(chalk.red('❌ An unknown error occurred'));
    }
  }
}
