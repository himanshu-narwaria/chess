import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function collectRelativeFiles(dir, baseDir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectRelativeFiles(full, baseDir));
    } else if (!entry.name.endsWith('sw.js')) {
      const rel = './' + path.relative(baseDir, full).replace(/\\/g, '/');
      results.push(rel);
    }
  }
  return results;
}

function pwaPrecachePlugin() {
  return {
    name: 'checkmate-protocol-pwa-precache',
    closeBundle() {
      const distDir = path.resolve('dist');
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const files = collectRelativeFiles(distDir, distDir).sort();
      if (!files.includes('./')) files.unshift('./');

      const hash = crypto
        .createHash('sha256')
        .update(files.join('|') + '|' + (fs.existsSync(path.join(distDir, 'index.html')) ? fs.readFileSync(path.join(distDir, 'index.html'), 'utf8') : ''))
        .digest('hex')
        .slice(0, 10);

      let swCode = fs.readFileSync(swPath, 'utf8');
      swCode = swCode.replace("const CACHE_VERSION = 'v1-dev';", `const CACHE_VERSION = ${JSON.stringify(`v1-${hash}`)};`);
      swCode = swCode.replace('const INJECTED_ASSETS = [];', `const INJECTED_ASSETS = ${JSON.stringify(files, null, 2)};`);
      fs.writeFileSync(swPath, swCode, 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), pwaPrecachePlugin()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
  },
});
