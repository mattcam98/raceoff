import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// In development the server runs separately; proxy to it so the app is same-origin, as in production.
const server = process.env.RACEOFF_SERVER ?? 'http://localhost:3300';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Source maps are for us, not for visitors: everything in dist/ is served, so they are moved out to sourcemaps/. */
const keepMapsPrivate = (): Plugin => ({
  name: 'keep-maps-private',
  apply: 'build',
  closeBundle() {
    const from = here('dist/assets');
    const to = here('sourcemaps');
    rmSync(to, { recursive: true, force: true });
    mkdirSync(to);
    for (const file of readdirSync(from)) if (file.endsWith('.map')) renameSync(join(from, file), join(to, file));
  },
});

export default defineConfig({
  plugins: [react(), keepMapsPrivate()],
  server: {
    // Phones on the network need it, so everyone on the network can reach it too: they may read the app's own
    // source and nothing else of the project (by default, all of it, saved passwords' hashes in data/ included).
    host: true,
    fs: { allow: [here('.'), here('../../packages'), here('../../node_modules')] },
    port: 5174,
    proxy: {
      '/api': server,
      '/socket.io': { target: server, ws: true },
    },
  },
  build: { target: 'es2022', sourcemap: 'hidden', chunkSizeWarningLimit: 1200 },
});
