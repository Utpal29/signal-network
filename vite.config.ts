/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['src/**/*.{test,spec}.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      // The sacred core (sim + level content) is held to 100%. The render/UI
      // layer has pure helpers we test (camera, geometry) but is not gated —
      // its interaction surface is covered by the manual touch checklist.
      include: ['src/sim/**', 'src/levels/**'],
      exclude: [
        'src/sim/demo.ts',
        'src/sim/index.ts',
        'src/**/*.{test,spec}.ts',
        'src/**/__tests__/**',
      ],
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
});
