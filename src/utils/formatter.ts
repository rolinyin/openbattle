import chalk from 'chalk';
import ora from 'ora';
import Table from 'cli-table3';
import { ModelConfig } from '../types/config.js';

export interface TableColumn {
  name: string;
  width?: number;
  alignment?: 'left' | 'right' | 'center';
}

export function createSpinner(text: string): ReturnType<typeof ora> {
  return ora({
    text,
    color: 'cyan',
    spinner: 'dots',
  });
}

export function renderTable(headers: string[], rows: string[][]): void {
  const table = new Table({
    head: headers.map(h => chalk.cyan(h)),
    style: {
      head: ['cyan', 'bold'],
      border: ['gray'],
    },
    chars: {
      top: '─',
      'top-mid': '┬',
      'top-left': '┌',
      'top-right': '┐',
      bottom: '─',
      'bottom-mid': '┴',
      'bottom-left': '└',
      'bottom-right': '┘',
      left: '│',
      'left-mid': '├',
      mid: '─',
      'right-mid': '┤',
      right: '│',
      middle: '│',
    },
  });

  rows.forEach(row => {
    table.push(row);
  });

  console.log(table.toString());
}

export function renderModelStatus(models: ModelConfig[]): void {
  const headers = ['Provider', 'ID', 'Enabled'];
  const rows = models.map(model => [
    chalk.magenta(model.provider),
    chalk.white(model.id),
    model.enabled ? chalk.green('✓') : chalk.red('✗'),
  ]);

  renderTable(headers, rows);
}

export function showProgress(current: number, total: number, label: string = ''): void {
  const percentage = Math.round((current / total) * 100);
  const barLength = 40;
  const filled = Math.round((current / total) * barLength);
  const empty = barLength - filled;
  
  const bar = chalk.cyan('█'.repeat(filled)) + chalk.gray('░'.repeat(empty));
  const percentageText = `${percentage}%`;
  const labelText = label ? chalk.white(label) : '';
  
  console.log(`\r${labelText} [${bar}] ${percentageText}`, { clearLine: true });
}

export function clearLine(): void {
  process.stdout.clearLine(0);
  process.stdout.cursorTo(0);
}

export function success(message: string): void {
  console.log(`${chalk.green('✓')} ${message}`);
}

export function error(message: string): void {
  console.log(`${chalk.red('✗')} ${message}`);
}

export function warning(message: string): void {
  console.log(`${chalk.yellow('⚠')} ${message}`);
}

export function info(message: string): void {
  console.log(`${chalk.blue('ℹ')} ${message}`);
}

export function header(title: string): void {
  console.log(`\n${chalk.bold.cyan(title)}`);
  console.log(chalk.cyan('─'.repeat(title.length)));
}

export function divider(): void {
  console.log(chalk.gray('─'.repeat(80)));
}

export function keyValue(data: Record<string, string | number | boolean>): void {
  Object.entries(data).forEach(([key, value]) => {
    const formattedKey = chalk.yellow(key + ':');
    const formattedValue = chalk.white(String(value));
    console.log(`  ${formattedKey} ${formattedValue}`);
  });
}

export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return text.substring(0, maxLength - 3) + '...';
}
