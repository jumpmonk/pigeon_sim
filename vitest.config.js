import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      three: path.resolve(process.cwd(), 'js/vendor/three.module.js')
    }
  },
  test: {
    include: ['tests/**/*.test.js']
  }
});
