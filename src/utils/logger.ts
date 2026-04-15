import chalk from 'chalk';

export enum LogLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error',
}

export class Logger {
  private level: LogLevel;
  private showTimestamp: boolean;

  constructor(level: LogLevel = LogLevel.INFO, showTimestamp: boolean = true) {
    this.level = level;
    this.showTimestamp = showTimestamp;
  }

  private getTimestamp(): string {
    return new Date().toISOString();
  }

  private log(level: LogLevel, message: string, ...args: unknown[]): void {
    const levelPriority: Record<LogLevel, number> = {
      [LogLevel.DEBUG]: 0,
      [LogLevel.INFO]: 1,
      [LogLevel.WARN]: 2,
      [LogLevel.ERROR]: 3,
    };

    if (levelPriority[level] < levelPriority[this.level]) {
      return;
    }

    const timestamp = this.showTimestamp ? `${this.getTimestamp()} ` : '';
    let coloredMessage: string;

    switch (level) {
      case LogLevel.DEBUG:
        coloredMessage = chalk.gray(timestamp + message);
        break;
      case LogLevel.INFO:
        coloredMessage = chalk.blue(timestamp + message);
        break;
      case LogLevel.WARN:
        coloredMessage = chalk.yellow(timestamp + message);
        break;
      case LogLevel.ERROR:
        coloredMessage = chalk.red(timestamp + message);
        break;
    }

    console.log(coloredMessage, ...args);
  }

 debug(message: string, ...args: unknown[]): void {
    this.log(LogLevel.DEBUG, message, ...args);
  }

  info(message: string, ...args: unknown[]): void {
    this.log(LogLevel.INFO, message, ...args);
  }

  warn(message: string, ...args: unknown[]): void {
    this.log(LogLevel.WARN, message, ...args);
  }

  error(message: string, ...args: unknown[]): void {
    this.log(LogLevel.ERROR, message, ...args);
  }

  setLevel(level: LogLevel): void {
    this.level = level;
  }

  setTimestamp(enabled: boolean): void {
    this.showTimestamp = enabled;
  }
}

export const logger = new Logger(LogLevel.INFO);
