import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Enable ESM for .ts files
    environment: 'node',
    
    // Test file patterns
    include: ['**/*.test.ts', '**/*.spec.ts'],
    exclude: ['node_modules', 'dist', '.git', '.cache'],
    
    // Parallel test execution
    threads: true,
    maxConcurrency: 4,
    
    // Coverage configuration
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'html', 'json'],
      exclude: [
        'node_modules/**',
        'dist/**',
        '**/*.test.ts',
        '**/*.spec.ts',
        '**/*.config.ts',
        '**/*.d.ts',
        'src/cli/index.ts',
      ],
      // 80% coverage threshold
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
    
    // Output configuration
    reporter: ['verbose', 'json'],
    
    // Timeout for tests
    testTimeout: 5000,
    hookTimeout: 10000,
    
    // Global setup/teardown (optional)
    // globals: true,
    
    // UI configuration for watch mode
    ui: true,
  },
});
