import type { AppConfig } from '../../types/config.js';
import { ConfigManager } from '../../config/manager.js';
import { ConfigError } from '../../config/error.js';
import { multiSelectWithEsc } from '../prompt-utils.js';
import chalk from 'chalk';

/**
 * Display configured models with their status
 */
function displayModels(config: AppConfig): void {
  console.log(chalk.bold('\n📋 Active Models:\n'));

  if (config.models.length === 0) {
    console.log(chalk.yellow('  No models configured yet.\n'));
    return;
  }

  const activeSet = new Set(config.active_models);
  const activeModels = config.models.filter((model) => activeSet.has(model.id) && model.enabled);

  if (activeModels.length === 0) {
    console.log(chalk.yellow('  No active models.\n'));
  } else {
    activeModels.forEach((model) => {
      console.log(`  ${chalk.bold(model.id)}`);
      console.log(`    Provider: ${model.provider}`);
      console.log(`    Status:   ${chalk.green('✓ Enabled')}`);
      console.log();
    });
  }

  console.log(chalk.bold('Configured Models:\n'));
  config.models.forEach((model) => {
    const status = model.enabled
      ? chalk.green('✓ Enabled')
      : chalk.red('✗ Disabled');
    const isActive = config.active_models.includes(model.id);
    const activeLabel = isActive ? chalk.cyan(' [ACTIVE]') : '';

    console.log(`  ${chalk.bold(model.id)}${activeLabel}`);
    console.log(`    Provider: ${model.provider}`);
    console.log(`    Status:   ${status}`);
    console.log();
  });

  console.log(chalk.cyan('Active Models:'), chalk.dim(config.active_models.join(', ') || 'None'));
  console.log(chalk.dim('Tip: To delete a model, edit the config file directly via /config.'));
  console.log();
}

/**
 * Execute the models command
 */
export async function execute(): Promise<void> {
  const manager = new ConfigManager();

  try {
    console.log(chalk.cyan('🔍 Loading configuration...'));
    const config = await manager.load();

    displayModels(config);

    if (config.models.length === 0) {
      console.log(chalk.yellow('⚠️  No models configured. Use "/connect" to add models.'));
      return;
    }

    const selected = await multiSelectWithEsc(
      'Select active models',
      config.models.map((model) => ({
        name: `${model.id} (${model.provider})`,
        value: model.id,
      })),
      new Set(
        config.active_models.filter((id) =>
          config.models.some((model) => model.id === id)
        )
      )
    );

    if (!selected) {
      console.log(chalk.yellow('\n⚠️  Cancelled'));
      return;
    }

    if (selected.size === 0) {
      console.log(chalk.red('\n❌ At least one model must remain active.\n'));
      return;
    }

    const updatedConfig: AppConfig = {
      ...config,
      models: config.models.map((m) => ({
        ...m,
        enabled: selected.has(m.id),
      })),
      active_models: config.models
        .map((m) => m.id)
        .filter((id) => selected.has(id)),
    };

    await manager.save(updatedConfig);

    console.log(chalk.green('\n✅ Active models updated successfully!'));
    console.log(chalk.dim(`   Active: ${updatedConfig.active_models.join(', ')}`));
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
    displayModels(config);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(chalk.red(`❌ Configuration error: ${error.message}`));
    } else if (error instanceof Error) {
      console.error(chalk.red(`❌ Error: ${error.message}`));
    } else {
      console.error(chalk.red('❌ An unknown error occurred'));
    }
    process.exit(1);
  }
}
