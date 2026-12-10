import legacy from '@vitejs/plugin-legacy';
import fs from 'node:fs';
import path from 'path';
import {defineConfig} from 'vite';

function kaiosCspSafeLegacyPlugin() {
  return {
    name: 'kaios-csp-safe-legacy',
    apply: 'build' as const,
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const indexPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) return;

      let html = fs.readFileSync(indexPath, 'utf8');

      // Find the legacy entry script path emitted by @vitejs/plugin-legacy
      const entryMatch = html.match(
        /<script\b[^>]*id=["']vite-legacy-entry["'][^>]*data-src=["']([^"']+)["'][^>]*>[\s\S]*?<\/script>/i
      );
      const polyfillMatch = html.match(
        /<script\b[^>]*id=["']vite-legacy-polyfill["'][^>]*src=["']([^"']+)["'][^>]*><\/script>/i
      );

      if (entryMatch && polyfillMatch) {
        const entrySrc = entryMatch[1];
        const polyfillSrc = polyfillMatch[1];

        // Emit external legacy bootstrap JS so KaiOS app:// CSP ('self') never blocks System.import
        const bootFileRel = './assets/legacy-boot.js';
        const bootFileAbs = path.join(distDir, 'assets', 'legacy-boot.js');
        fs.mkdirSync(path.dirname(bootFileAbs), {recursive: true});
        fs.writeFileSync(
          bootFileAbs,
          `System.import(${JSON.stringify(entrySrc)});\n`,
          'utf8'
        );

        // Strip inline Safari-10 nomodule script & inline legacy entry script
        html = html.replace(
          /<script\s+nomodule>[\s\S]*?<\/script>\s*/gi,
          ''
        );
        html = html.replace(polyfillMatch[0], `<script nomodule src="${polyfillSrc}"></script>`);
        html = html.replace(entryMatch[0], `<script nomodule src="${bootFileRel}"></script>`);

        fs.writeFileSync(indexPath, html, 'utf8');
      }
    },
  };
}

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      legacy({
        targets: ['firefox >= 48'],
        modernPolyfills: true,
        renderLegacyChunks: true,
        additionalLegacyPolyfills: [
          'core-js/modules/es.object.values',
          'core-js/modules/es.object.entries',
        ],
      }),
      kaiosCspSafeLegacyPlugin(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      minify: 'terser' as const,
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
