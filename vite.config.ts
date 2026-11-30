/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// Edge functions import dependencies with Deno-style `npm:` specifiers
// (optionally versioned, e.g. `npm:@supabase/supabase-js@2`). Map them to the
// installed npm packages so Vitest can execute the functions in Node.
const denoNpmAliases = [
  { find: /^npm:@supabase\/supabase-js(@[\d.]+)?$/, replacement: '@supabase/supabase-js' },
  { find: /^npm:zod(@[\d.]+)?$/, replacement: 'zod' },
];

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      ...denoNpmAliases,
      { find: '@', replacement: path.resolve(__dirname, './src') },
    ],
  },
  build: {
    target: 'es2020',
    sourcemap: false, // never ship source maps of app code in production
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'ui-vendor': ['framer-motion', 'lucide-react'],
          'form-vendor': ['react-hook-form', 'zod', '@hookform/resolvers'],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    exclude: ['node_modules/**', 'dist/**'],
    testTimeout: 15_000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      exclude: ['tests/**', 'dist/**', 'vite.config.ts'],
    },
  },
});
