import { defineConfig } from 'vitest/config';

const CI = !!process.env.CI;

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['src/setup.ts'],
    // Cada teste roda numa transação própria (ROLLBACK no fim): os arquivos podem rodar em paralelo.
    fileParallelism: true,
    testTimeout: 30_000,
    // Sem nova tentativa: teste de banco instável é defeito do teste (ou do banco), não azar.
    retry: 0,
    reporters: CI ? ['default', 'github-actions', 'json', ['html', { outputDir: 'relatorio' }]] : ['default'],
    outputFile: { json: 'relatorio/resultado.json' },
  },
});
