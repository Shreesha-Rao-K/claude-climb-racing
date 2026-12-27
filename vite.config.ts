import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

function ipLogDevPlugin(): Plugin {
  return {
    name: 'ccr-ip-log-dev-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      if (env.ADMIN_LOG_TOKEN && !process.env.ADMIN_LOG_TOKEN) {
        process.env.ADMIN_LOG_TOKEN = env.ADMIN_LOG_TOKEN;
      }

      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url ?? '/').split('?')[0];
        if (pathname === '/api/log-visit') {
          try {
            const mod = await server.ssrLoadModule('/api/log-visit.ts');
            await mod.default(req, res);
          } catch (err) {
            next(err);
          }
          return;
        }
        if (pathname === '/ip-admin-log' || pathname === '/api/ip-admin-log') {
          try {
            const mod = await server.ssrLoadModule('/api/ip-admin-log.ts');
            await mod.default(req, res);
          } catch (err) {
            next(err);
          }
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [ipLogDevPlugin()],
  server: {
    port: 5173,
    open: false,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 4096,
    sourcemap: false,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
