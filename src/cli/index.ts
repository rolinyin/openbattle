import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { execute as executeConnect } from './commands/connect.js';
import { execute as executeModels } from './commands/models.js';
import { execute as executeExport } from './commands/export.js';
import { ConfigCommand } from './commands/config.js';
import { execute as executeBattle } from './commands/battle.js';
import { REPL } from './repl.js';

// CLI-wide state for verbose mode
let isVerbose = false;
let configPath: string | undefined;

/**
 * Profile a command execution time
 */
function profileCommand(commandName: string, action: () => Promise<void>): Promise<void> {
  const spinner = ora({ spinner: 'dots', color: 'cyan', isEnabled: false });
  
  if (isVerbose) {
    console.log(chalk.dim(`[${new Date().toISOString()}] Starting command: ${commandName}`));
    spinner.start();
  }

  const startTime = Date.now();

  return action()
    .then(() => {
      const elapsed = Date.now() - startTime;
      if (isVerbose) {
        spinner.succeed(chalk.dim(`Command completed in ${elapsed}ms`));
      }
    })
    .catch((error) => {
      const elapsed = Date.now() - startTime;
      if (isVerbose) {
        spinner.fail(chalk.dim(`Command failed after ${elapsed}ms`));
      }
      throw error;
    });
}

/**
 * Format and display errors with appropriate exit codes
 */
function handleError(error: unknown): never {
  let exitCode = 1;
  let message = 'An unknown error occurred';

  if (error instanceof Error) {
    message = error.message;
    
    // Map specific error types to exit codes
    if (error.name === 'ConfigError') {
      exitCode = 2; // Configuration errors
    } else if (error.name === 'ValidationError') {
      exitCode = 3; // Validation errors
    } else if (error.name === 'NetworkError') {
      exitCode = 4; // Network errors
    } else if (error.name === 'APIError') {
      exitCode = 5; // API errors
    }
  }

  console.error();
  console.error(chalk.red('❌ Error:'));
  console.error(chalk.red(`  ${message}`));
  console.error();

  if (isVerbose && error instanceof Error && error.stack) {
    console.error(chalk.dim('Stack trace:'));
    console.error(chalk.dim(error.stack));
    console.error();
  }

  process.exit(exitCode);
}

/**
 * Main CLI program
 */
const program = new Command();

// Configure help output
program.configureHelp({
  sortSubcommands: true,
  showGlobalOptions: true,
});

// Program metadata
program
  .name('openbattle')
  .description('AI model battle arena - compare and test different LLM models')
  .version('1.0.0')
  .action(async () => {
    await profileCommand('repl', async () => {
      const repl = new REPL();
      await repl.start();
    });
  })
  .addHelpText('after', `
Examples:
  $ openbattle                     Start interactive REPL mode
          $ openbattle --help           Show all commands
          $ openbattle connect          Configure API keys
          $ openbattle models           Enable/disable models
          $ openbattle export --format markdown
          $ openbattle config            Open config file in editor

REPL Commands:
  /connect       Configure API keys
  /models        Enable/disable models
  /config        Open config file
  start <topic>  Start battle with topic
  Ctrl+C         Exit REPL

For more information, visit: https://github.com/example/openbattle
  `);

// Global options
program
  .option('-v, --verbose', 'Enable verbose output for debugging')
  .option('-c, --config <path>', 'Path to custom configuration file');

// Pre-action hook: Set up global state and profiling
program.hook('preAction', (thisCommand) => {
  const options = thisCommand.opts();
  isVerbose = options.verbose || false;
  configPath = options.config;

  // Set config path in environment if provided
  if (configPath) {
    process.env.OPENBATTLE_CONFIG_PATH = configPath;
  }

  if (isVerbose) {
    console.log(chalk.dim(`[DEBUG] Command: ${thisCommand.name()}`));
    console.log(chalk.dim(`[DEBUG] Options: ${JSON.stringify(options)}`));
  }
});

program.hook('postAction', () => {
});

// === COMMAND: connect ===
program
  .command('connect')
  .description('Configure API keys for AI models')
  .action(async () => {
    await profileCommand('connect', executeConnect);
  });

// === COMMAND: models ===
program
  .command('models')
  .description('Enable/disable configured AI models')
  .action(async () => {
    await profileCommand('models', executeModels);
  });

// === COMMAND: export ===
program
  .command('export')
  .description('Export battle logs to JSON or Markdown format')
  .addHelpText('after', `
Examples:
  $ openbattle export                          Export latest battle as JSON
          $ openbattle export --format markdown   Export as Markdown
          $ openbattle export -o report.md         Save to specific file
          $ openbattle export --battle-id 1234     Export specific battle
  `)
  .option('-f, --format <format>', 'Output format: json or markdown', 'json')
  .option('-o, --output <path>', 'Output file path (default: current directory)')
  .option('-b, --battle-id <id>', 'Battle ID to export (default: latest)')
  .action(async (options) => {
    await profileCommand('export', () => executeExport(options));
  });

// === COMMAND: config ===
program
  .command('config')
  .description('Open configuration file in your default editor')
  .addHelpText('after', `
Examples:
  $ openbattle config            Opens config in default editor
          $ EDITOR=vim openbattle config  Opens in vim
  `)
  .action(async () => {
    const configCommand = new ConfigCommand();
    await profileCommand('config', () => configCommand.execute());
  });

program
  .command('battle')
  .description('Start an interactive AI model battle session')
  .addHelpText('after', `
Examples:
  $ openbattle battle                     Start relay battle with all active models
          $ openbattle battle --topic topic "Compare React and Vue"
          $ openbattle battle --mode classic --rounds 5
          $ openbattle battle --mode relay --quality-threshold 9
  `)
  .option('-r, --rounds <number>', 'Number of battle rounds (classic mode)', '3')
  .option('-t, --topic <topic>', 'Battle topic (will prompt if not provided)')
  .option('-m, --mode <mode>', 'Battle mode: relay | classic', 'relay')
  .option('--quality-threshold <number>', 'Relay stop threshold score (0-10)', '9')
  .option('--max-relay-rounds <number>', 'Maximum relay rounds (default: active model count)')
  .option('--stabilization-delta <number>', 'Stop if score delta is below this value', '0.3')
  .option('--model-timeout-ms <number>', 'Timeout for a single model call in relay mode', '120000')
  .action(async (options) => {
    const parsedOptions = {
      ...options,
      rounds: Number(options.rounds),
      qualityThreshold: Number(options.qualityThreshold),
      maxRelayRounds: options.maxRelayRounds !== undefined ? Number(options.maxRelayRounds) : undefined,
      stabilizationDelta: Number(options.stabilizationDelta),
      modelTimeoutMs: Number(options.modelTimeoutMs),
    };
    await profileCommand('battle', () => executeBattle(parsedOptions));
  });

// Global error handler
program.exitOverride((err) => {
  // Don't intercept help command (Commander.js throws for help)
  if (err && typeof err === 'object' && 'code' in err && err.code === 'commander.help') {
    throw err; // Let Commander handle it
  }
  handleError(err);
});

// Parse and execute
try {
  await program.parseAsync(process.argv);
} catch (error) {
  handleError(error);
}
