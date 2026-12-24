import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:8139';
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  use: { baseURL },
  webServer: {
    command: 'python3 -m http.server 8139 --bind 127.0.0.1 --directory ssr-feedback-analyser/dist',
    url: baseURL,
    stderr: 'ignore',
  },
});
