import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import zlib from 'node:zlib';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));
const RECIPE_DATA_DIR = path.resolve(ROOT_DIR, 'recipe-data');

/**
 * Serves the single authoritative `recipe-data/` directory at `/recipe-data/*`
 * during `vite` dev and `vite preview`, and copies it to `dist/recipe-data/` on build (S4-D1).
 */
function recipeDataPlugin(): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url ?? '';
    const pathname = rawUrl.split('?')[0] ?? '';
    if (!pathname.startsWith('/recipe-data/')) {
      next();
      return;
    }

    const relativePart = decodeURIComponent(pathname.slice('/recipe-data/'.length));
    const resolvedPath = path.resolve(RECIPE_DATA_DIR, relativePart);
    if (
      !resolvedPath.startsWith(RECIPE_DATA_DIR + path.sep) ||
      !fs.existsSync(resolvedPath) ||
      !fs.statSync(resolvedPath).isFile()
    ) {
      res.statusCode = 404;
      res.end('Not Found');
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('Vary', 'Accept-Encoding');

    const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
    if (/\bgzip\b/i.test(acceptEncoding)) {
      res.setHeader('Content-Encoding', 'gzip');
      fs.createReadStream(resolvedPath)
        .pipe(zlib.createGzip({ level: 6 }))
        .pipe(res);
      return;
    }

    fs.createReadStream(resolvedPath).pipe(res);
  };

  return {
    name: 'cooking-buddy-recipe-data',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
    closeBundle() {
      const distDir = path.resolve(ROOT_DIR, 'dist');
      if (!fs.existsSync(distDir) || !fs.existsSync(RECIPE_DATA_DIR)) {
        return;
      }
      const targetDir = path.resolve(distDir, 'recipe-data');
      fs.cpSync(RECIPE_DATA_DIR, targetDir, { recursive: true });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), recipeDataPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: false,
  },
});
