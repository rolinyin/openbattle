import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { ConfigManager } from '../../src/config/manager.js';
import { DEFAULT_CONFIG } from '../../src/config/schema.js';

describe('Config Module', () => {
  const originalConfigPath = process.env.OPENBATTLE_CONFIG_PATH;

  beforeEach(() => {
    delete process.env.OPENBATTLE_CONFIG_PATH;
  });

  afterEach(() => {
    if (originalConfigPath === undefined) {
      delete process.env.OPENBATTLE_CONFIG_PATH;
    } else {
      process.env.OPENBATTLE_CONFIG_PATH = originalConfigPath;
    }
  });

  it('should use ~/.config/openbattle/openbattle.json as default config path', () => {
    const manager = new ConfigManager();
    expect(manager.getConfigPath()).toBe(join(homedir(), '.config', 'openbattle', 'openbattle.json'));
  });

  it('should return default config without creating file when load and file does not exist', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'openbattle-config-'));
    const configPath = join(tempDir, 'openbattle.json');
    process.env.OPENBATTLE_CONFIG_PATH = configPath;

    const manager = new ConfigManager();
    const config = await manager.load();
    expect(config).toEqual(DEFAULT_CONFIG);
    await expect(access(configPath)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('should create config file when ensureConfigFile is called', async () => {
    const tempDir = await mkdtemp(join(tmpdir(), 'openbattle-config-'));
    const configPath = join(tempDir, 'openbattle.json');
    process.env.OPENBATTLE_CONFIG_PATH = configPath;

    const manager = new ConfigManager();
    await manager.ensureConfigFile();
    const saved = JSON.parse(await readFile(configPath, 'utf-8'));

    expect(saved).toEqual(DEFAULT_CONFIG);
  });
});
