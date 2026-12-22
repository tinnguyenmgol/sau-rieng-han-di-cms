import { defineConfig, passthroughImageService } from 'astro/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// DEPLOY_TARGET=cloudflare (mặc định) hoặc node. Chỉ hai chỗ này phụ thuộc hosting: adapter và #platform.
const target = process.env.DEPLOY_TARGET === 'node' ? 'node' : 'cloudflare';
const adapter = target === 'node'
  ? (await import('@astrojs/node')).default({ mode: 'standalone', bodySizeLimit: 52_000_000 })
  : (await import('@astrojs/cloudflare')).default({ imageService: 'passthrough' });
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  output: 'server',
  adapter,
  session: false,
  image: { service: passthroughImageService() },
  outDir: target === 'node' ? './dist-node' : './dist',
  devToolbar: { enabled: false },
  server: { port: 4321 },
  vite: {
    resolve: { alias: { '#platform': fileURLToPath(new URL(`./src/platform/${target}.ts`, import.meta.url)) } },
    define: { __APP_VERSION__: JSON.stringify(version) },
    optimizeDeps: { exclude: ['@jsquash/webp'] },
  },
});
