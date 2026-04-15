import * as fs from 'node:fs/promises';
import * as fsSync from 'node:fs';
import * as path from 'node:path';
import chalk from 'chalk';
import type { BattleState } from '../../types/battle.js';
import { ConfigManager } from '../../config/manager.js';
import { ConfigError } from '../../config/error.js';
import { BattleFormatters } from '../../export/formatters.js';

interface ExportOptions {
  format: 'json' | 'markdown';
  output?: string;
  battleId?: string;
}

export async function execute(options: { format?: string; output?: string; battleId?: string }): Promise<void> {
  try {
    const exportOptions: ExportOptions = {
      format: (options.format || 'json') as 'json' | 'markdown',
      output: options.output,
      battleId: options.battleId
    };

    const manager = new ConfigManager();
    await manager.load();

    console.log(chalk.cyan('📤 Exporting battle log...'));

    const battleState = await findBattleState(exportOptions.battleId);
    
    if (!battleState) {
      console.error(chalk.red('❌ No battle state found'));
      process.exit(1);
    }

    const outputPath = await determineOutputPath(exportOptions);
    
    await ensureOutputDirectory(outputPath);

    const formattedContent = formatBattleState(battleState, exportOptions.format);
    
    await writeToFile(outputPath, formattedContent);

    console.log(chalk.green(`✅ Exported successfully to ${chalk.bold(outputPath)}`));
    console.log(chalk.dim(`   Format: ${exportOptions.format}`));
    console.log(chalk.dim(`   Rounds: ${battleState.current_round}/${battleState.max_rounds}`));
    console.log();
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

async function findBattleState(battleId?: string): Promise<BattleState | null> {
  const battleLogsDir = path.join(process.cwd(), 'battle-logs');

  if (!fsSync.existsSync(battleLogsDir)) {
    console.log(chalk.yellow('⚠️  No battle-logs directory found'));
    return null;
  }

  const files = await fs.readdir(battleLogsDir);
  const jsonFiles = files.filter(f => f.endsWith('.json')).sort().reverse();

  if (jsonFiles.length === 0) {
    console.log(chalk.yellow('⚠️  No battle log files found'));
    return null;
  }

  const targetFile = battleId 
    ? jsonFiles.find(f => f.includes(battleId)) || jsonFiles[0]
    : jsonFiles[0];

  const filePath = path.join(battleLogsDir, targetFile);
  
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(content) as BattleState;
  } catch {
    console.error(chalk.red(`❌ Failed to read battle state from ${targetFile}`));
    return null;
  }
}

async function determineOutputPath(options: ExportOptions): Promise<string> {
  if (options.output) {
    return options.output;
  }

  const battleState = await findBattleState(options.battleId);
  const battleId = battleState?.messages[0]?.timestamp || 'battle';
  const filename = BattleFormatters.generateFilename(options.format, battleId);
  
  return path.join(process.cwd(), filename);
}

async function ensureOutputDirectory(filePath: string): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true }).catch(() => {});
}

function formatBattleState(state: BattleState, format: 'json' | 'markdown'): string {
  return format === 'json' 
    ? BattleFormatters.toJSON(state)
    : BattleFormatters.toMarkdown(state);
}

async function writeToFile(filePath: string, content: string): Promise<void> {
  if (fsSync.existsSync(filePath)) {
    console.log(chalk.yellow(`⚠️  File already exists: ${filePath}`));
    const timestamp = new Date().toISOString().slice(11, 19);
    const parts = filePath.split('.');
    parts[parts.length - 2] += `-${timestamp}`;
    filePath = parts.join('.');
    console.log(chalk.dim(`   Using alternative filename: ${filePath}`));
  }

  await fs.writeFile(filePath, content, 'utf-8');
}
