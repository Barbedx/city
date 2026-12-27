import { cpSync, createReadStream, mkdirSync, statSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import type { Connect, Plugin } from 'vite';

const packages = resolve(import.meta.dirname, '../../packages');
const entries = {
  cars: [
    'catalog.json',
    'models/',
    'LICENSE',
    'LICENSE-CC-BY-NC-4.0.txt',
    'NOTICE',
    'THIRD_PARTY.txt',
  ],
  humans: [
    'index.html',
    'package.json',
    'demo/',
    'babylon/',
    'models/',
    'textures/',
    'LICENSE',
    'THIRD_PARTY_NOTICES.md',
  ],
};
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
};

function contentType(file: string): string | undefined {
  if (file === 'LICENSE' || file === 'NOTICE' || extname(file) === '.md') return mime['.txt'];
  return mime[extname(file)];
}

function servePlaygrounds(root: string): Connect.NextHandleFunction {
  return (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const route = /^\/(cars|humans)(\/.*)?$/.exec(url.pathname);
    if (!route) return next();
    const name = route[1] as keyof typeof entries;
    if (!route[2]) {
      res.writeHead(308, { Location: `/${name}/${url.search}` }).end();
      return;
    }

    const file = route[2].slice(1) || 'index.html';
    if (name === 'cars' && file === 'index.html') return next();
    const type = contentType(file);
    // Only public demo files with known names and types are served.
    if (
      !type ||
      !file.split('/').every(part => /^[\w.-]+$/.test(part) && !part.startsWith('.')) ||
      !entries[name].some(entry => (entry.endsWith('/') ? file.startsWith(entry) : file === entry))
    ) {
      res.writeHead(404).end();
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const path = join(root, name, file);
    const info = statSync(path, { throwIfNoEntry: false });
    if (!info?.isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size });
    if (req.method === 'HEAD') res.end();
    else {
      const stream = createReadStream(path);
      res.on('close', () => stream.destroy());
      stream.on('error', () => res.destroy());
      stream.pipe(res);
    }
  };
}

/** The standalone playgrounds share City's origin and keep their relative asset URLs. */
export function playgroundRoutes(): Plugin {
  let out = '';
  return {
    name: 'city-playgrounds',
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use(servePlaygrounds(packages));
    },
    configurePreviewServer(server) {
      server.middlewares.use(servePlaygrounds(out));
    },
    writeBundle() {
      for (const [name, files] of Object.entries(entries)) {
        for (const file of files) {
          const target = join(out, name, file);
          mkdirSync(resolve(target, '..'), { recursive: true });
          cpSync(join(packages, name, file), target, {
            recursive: true,
            filter: source =>
              statSync(source).isDirectory() || Boolean(contentType(basename(source))),
          });
        }
      }
    },
  };
}
