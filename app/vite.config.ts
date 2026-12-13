import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function sanketPrecachePlugin(): Plugin {
  let outDir = 'dist';

  return {
    name: 'sanket-precache-manifest',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const resolvedOut = path.resolve(outDir);
      if (!fs.existsSync(resolvedOut)) return;

      const urls: string[] = ['/'];

      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(fullPath);
            continue;
          }
          const rel = `/${path.relative(resolvedOut, fullPath).replace(/\\/g, '/')}`;
          if (rel === '/sw.js' || rel === '/precache-manifest.json') {
            continue;
          }
          urls.push(rel);
        }
      };

      walk(resolvedOut);
      fs.writeFileSync(
        path.join(resolvedOut, 'precache-manifest.json'),
        JSON.stringify(urls, null, 2),
      );
    },
  };
}

const backendProxy = {
  '/ws/sign': {
    target: 'http://127.0.0.1:8000',
    ws: true,
  },
  '/health': {
    target: 'http://127.0.0.1:8000',
  },
  '/api': {
    target: 'http://127.0.0.1:8000',
  },
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), sanketPrecachePlugin()],
  resolve: {
    alias: {
      'onnxruntime-web/wasm': path.resolve(
        import.meta.dirname,
        'node_modules/onnxruntime-web/dist/ort.wasm.min.mjs',
      ),
    },
  },
  server: {
    host: '0.0.0.0',
    allowedHosts: ['.trycloudflare.com'],
    proxy: backendProxy,
  },
  preview: {
    proxy: backendProxy,
  },
});
