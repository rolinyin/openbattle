import fs from 'fs';
import { logger } from './logger.js';
import { PermissionsError } from './errors.js';

export function setSecure(filePath: string): void {
  try {
    fs.chmodSync(filePath, 0o600);
    logger.debug(`Set secure permissions (600) for: ${filePath}`);
  } catch (error) {
    throw new PermissionsError(`Failed to set secure permissions for ${filePath}: ${error}`);
  }
}

export function validatePermissions(filePath: string, expectedMode: number): boolean {
  try {
    const stats = fs.statSync(filePath);
    const currentMode = stats.mode & 0o777;
    const isValid = currentMode === expectedMode;

    if (!isValid) {
      logger.warn(
        `Permission mismatch for ${filePath}: expected ${expectedMode.toString(8)}, got ${currentMode.toString(8)}`
      );
    }

    return isValid;
  } catch (error) {
    logger.error(`Failed to validate permissions for ${filePath}: ${error}`);
    return false;
  }
}

export function isReadable(filePath: string): boolean {
  try {
    fs.accessSync(filePath, fs.constants.R_OK);
    return true;
  } catch {
    logger.debug(`File not readable: ${filePath}`);
    return false;
  }
}

export function isWritable(filePath: string): boolean {
  try {
    fs.accessSync(filePath, fs.constants.W_OK);
    return true;
  } catch {
    logger.debug(`File not writable: ${filePath}`);
    return false;
  }
}

export function exists(filePath: string): boolean {
  try {
    fs.accessSync(filePath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export function ensureSecureDirectory(dirPath: string): void {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    fs.chmodSync(dirPath, 0o700);
    logger.debug(`Ensured secure directory (700): ${dirPath}`);
  } catch (error) {
    throw new PermissionsError(`Failed to ensure secure directory ${dirPath}: ${error}`);
  }
}
