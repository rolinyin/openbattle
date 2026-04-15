import { logger } from './logger.js';

export const EXIT_CODES = {
  SUCCESS: 0,
  GENERAL_ERROR: 1,
  CONFIG_ERROR: 2,
  API_ERROR: 3,
  BATTLE_ERROR: 4,
  PERMISSION_ERROR: 5,
  NETWORK_ERROR: 6,
  VALIDATION_ERROR: 7,
} as const;

export type ExitCode = typeof EXIT_CODES[keyof typeof EXIT_CODES];

export class ConfigError extends Error {
  readonly code: ExitCode;
  constructor(message: string, code: ExitCode = EXIT_CODES.CONFIG_ERROR) {
    super(message);
    this.name = 'ConfigError';
    this.code = code;
    Error.captureStackTrace(this, ConfigError);
  }
}

export class APIError extends Error {
  readonly code: ExitCode;
  readonly statusCode?: number;
  constructor(message: string, statusCode?: number, code: ExitCode = EXIT_CODES.API_ERROR) {
    super(message);
    this.name = 'APIError';
    this.code = code;
    this.statusCode = statusCode;
    Error.captureStackTrace(this, APIError);
  }
}

export class BattleError extends Error {
  readonly code: ExitCode;
  readonly round?: number;
  constructor(message: string, round?: number, code: ExitCode = EXIT_CODES.BATTLE_ERROR) {
    super(message);
    this.name = 'BattleError';
    this.code = code;
    this.round = round;
    Error.captureStackTrace(this, BattleError);
  }
}

export class PermissionsError extends Error {
  readonly code: ExitCode;
  constructor(message: string, code: ExitCode = EXIT_CODES.PERMISSION_ERROR) {
    super(message);
    this.name = 'PermissionsError';
    this.code = code;
    Error.captureStackTrace(this, PermissionsError);
  }
}

export class NetworkError extends Error {
  readonly code: ExitCode;
  constructor(message: string, code: ExitCode = EXIT_CODES.NETWORK_ERROR) {
    super(message);
    this.name = 'NetworkError';
    this.code = code;
    Error.captureStackTrace(this, NetworkError);
  }
}

export class ValidationError extends Error {
  readonly code: ExitCode;
  readonly field?: string;
  constructor(message: string, field?: string, code: ExitCode = EXIT_CODES.VALIDATION_ERROR) {
    super(message);
    this.name = 'ValidationError';
    this.code = code;
    this.field = field;
    Error.captureStackTrace(this, ValidationError);
  }
}

export function handleError(error: unknown, exitOnError = true): never | void {
  if (error instanceof Error) {
    if (error instanceof ConfigError) {
      logger.error(`Configuration Error: ${error.message}`);
    } else if (error instanceof APIError) {
      logger.error(`API Error: ${error.message}${error.statusCode ? ` (Status: ${error.statusCode})` : ''}`);
    } else if (error instanceof BattleError) {
      logger.error(`Battle Error: ${error.message}`);
    } else if (error instanceof PermissionsError) {
      logger.error(`Permissions Error: ${error.message}`);
    } else if (error instanceof NetworkError) {
      logger.error(`Network Error: ${error.message}`);
    } else if (error instanceof ValidationError) {
      logger.error(`Validation Error: ${error.message}`);
    } else {
      logger.error(`Error: ${error.message}`);
    }

    if (error.stack && process.env.DEBUG) {
      logger.debug(error.stack);
    }

    if (exitOnError) {
      const exitCode = 'code' in error ? (error as { code: ExitCode }).code : EXIT_CODES.GENERAL_ERROR;
      process.exit(exitCode);
    }
  } else {
    logger.error('Unknown error occurred');
    if (exitOnError) {
      process.exit(EXIT_CODES.GENERAL_ERROR);
    }
  }
}

export async function safeAsync<T>(
  fn: () => Promise<T>,
  fallback?: T
): Promise<T | undefined> {
  try {
    return await fn();
  } catch (error) {
    logger.debug(`Async error caught: ${error}`);
    return fallback;
  }
}
