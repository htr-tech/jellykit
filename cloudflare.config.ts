import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'jellykit',
    compatibilityDate: '2026-12-29',
    assets: {
      notFoundHandling: 'single-page-application',
    },
  },
});
