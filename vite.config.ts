import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'project-licenses',
      apply: 'build',
      generateBundle() {
        for (const file of ['LICENSE', 'ASSET-LICENSE.md']) {
          this.emitFile({
            type: 'asset',
            fileName: file === 'LICENSE' ? 'LICENSE.txt' : file,
            source: readFileSync(file),
          })
        }
      },
    },
  ],
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three[\\/]build[\\/]three\.core\.js$/ },
            { name: 'three-webgl', test: /three[\\/]build[\\/]three\.module\.js$/ },
          ],
          includeDependenciesRecursively: false,
        },
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
  server: {
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.work/**', '**/node_modules/.cache/**'],
    },
  },
})
