import { build, context } from 'esbuild';
import fs from 'fs';
import path from 'path';

const isProduction = process.env.NODE_ENV === 'production';
const isWatch = process.argv.includes('--watch');

const commonOptions = {
  entryPoints: ['src/cli/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'ES2022',
  outfile: 'dist/cli/index.js',
  logLevel: 'info',
  packages: 'external',
  banner: {
    js: '#!/usr/bin/env node',
  },
};

const buildOptions = {
  ...commonOptions,
  sourcemap: isProduction ? false : 'inline',
  minify: isProduction,
  color: true,
};

async function main() {
  try {
    // Ensure dist directory exists
    const distDir = path.resolve(process.cwd(), 'dist');
    if (!fs.existsSync(distDir)) {
      fs.mkdirSync(distDir, { recursive: true });
    }

    if (isWatch) {
      const ctx = await context(buildOptions);
      await ctx.watch();
      console.log(`✅ Watch mode started: ${isProduction ? 'production' : 'development'}`);
      console.log('   Waiting for file changes...');

      const shutdown = async () => {
        await ctx.dispose();
        process.exit(0);
      };

      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
      return;
    }

    await build(buildOptions);

    // Make the output file executable
    const outputFile = path.join(distDir, 'cli', 'index.js');
    if (fs.existsSync(outputFile)) {
      fs.chmodSync(outputFile, 0o755);
    }

    console.log(`✅ Build complete: ${isProduction ? 'production' : 'development'}`);
  } catch (error) {
    console.error('❌ Build failed:', error);
    process.exit(1);
  }
}

// Run build
main();
