import { CURRENT_CHANGELOG } from './src/utils/changelogHelper.js'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import handler from './api/upload-drive.js'

import checkHandler from './api/check-drive-file.js'
import trashHandler from './api/trash-drive-file.js'
import sendEmailHandler from './api/send-email.js'

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  Object.assign(process.env, env);

  return {
    root: __dirname,
    plugins: [
      react(),
      {
        name: 'classy-splash-release',
        transformIndexHtml(html) {
          const { version, title } = CURRENT_CHANGELOG;
          const escapeText = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
          return html.replace('<!-- classy-release -->', () =>
            `<strong>${escapeText(version)}</strong> ${escapeText(title)}`);
        }
      },
      {
        name: 'generate-version-json',
        buildStart() {
          try {
            const versionInfo = {
              version: Date.now(),
              builtAt: new Date().toISOString()
            };
            const versionPath = path.resolve(__dirname, 'public/version.json');
            fs.writeFileSync(versionPath, JSON.stringify(versionInfo, null, 2));
            console.log('[Vite] Generated fresh public/version.json with timestamp:', versionInfo.version);
          } catch (err) {
            console.warn('[Vite] Could not write public/version.json:', err);
          }
        }
      },
      {
        name: 'api-dev-routes',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (req.url === '/api/analytics') {
              if (req.method !== 'POST') { res.writeHead(405); res.end(); return; }
              let body = '';
              for await (const chunk of req) {
                body += chunk;
                if (body.length > 2048) { res.writeHead(413); res.end(); return; }
              }
              try {
                req.body = JSON.parse(body);
                const { default: analytics } = await import('./api/analytics.js');
                res.status = code => { res.statusCode = code; return res; };
                res.json = data => { res.setHeader('Content-Type','application/json'); res.end(JSON.stringify(data)); };
                await analytics(req,res);
              } catch { res.writeHead(400); res.end(); }
              return;
            }
            const isUpload = req.url.startsWith('/api/upload-drive');
            const isCheck = req.url.startsWith('/api/check-drive-file');
            const isTrash = req.url.startsWith('/api/trash-drive-file');
            const isEmail = req.url.startsWith('/api/send-email');

            if (isUpload || isCheck || isTrash || isEmail) {
              if (req.method === 'POST') {
                let bodyStr = '';
                req.on('data', chunk => { bodyStr += chunk; });
                req.on('end', async () => {
                  try {
                    req.body = JSON.parse(bodyStr);
                  } catch {
                    req.body = {};
                  }
                  const fakeRes = {
                    setHeader: (name, val) => res.setHeader(name, val),
                    status: (code) => {
                      res.statusCode = code;
                      return fakeRes;
                    },
                    json: (data) => {
                      res.setHeader('Content-Type', 'application/json');
                      res.end(JSON.stringify(data));
                    },
                    end: () => res.end()
                  };
                  try {
                    if (isUpload) await handler(req, fakeRes);
                    else if (isCheck) await checkHandler(req, fakeRes);
                    else if (isTrash) await trashHandler(req, fakeRes);
                    else if (isEmail) await sendEmailHandler(req, fakeRes);
                  } catch (e) {
                    res.statusCode = 500;
                    res.end(JSON.stringify({ error: e.message }));
                  }
                });
                return;
              }
              if (req.method === 'OPTIONS') {
                res.statusCode = 200;
                res.end();
                return;
              }
            }
            next();
          });
        }
      }
    ],
    build: {
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/firebase')) {
              return 'vendor-firebase';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('node_modules/react-router-dom')) {
              return 'vendor-react';
            }
          }
        }
      }
    }
  };
});
