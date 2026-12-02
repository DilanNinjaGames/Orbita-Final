import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // jsdom solo para las pruebas que tocan DOM (records/localStorage);
    // domain/calculus es puro y corre igual en este entorno.
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    coverage: {
      include: ['src/domain/calculus/**/*.ts'],
      exclude: ['src/domain/calculus/**/*.test.ts', 'src/domain/calculus/tipos.ts'],
      thresholds: {
        lines: 90,
        functions: 90,
        statements: 90,
        branches: 85,
      },
    },
  },
});
