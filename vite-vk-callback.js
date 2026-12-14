import {createServer, request as httpRequest} from 'node:http';
import {request as httpsRequest} from 'node:https';

const legacyAuthRequests = new Set([
  'GET /', 'GET /index.html', 'GET /reset-password.html', 'GET /logo.png',
  'GET /auth-lab/app.js', 'GET /auth-lab/reset-password.js', 'GET /auth-lab/style.css',
  'GET /api/auth/me', 'GET /api/auth/vk/config',
  'POST /api/auth/login', 'POST /api/auth/register',
  'POST /api/auth/verify-email', 'POST /api/auth/resend-verification',
  'POST /api/auth/password-reset/request', 'POST /api/auth/password-reset/confirm',
  'POST /api/auth/vk/attempts', 'POST /api/auth/vk/login',
  'POST /api/auth/vk/register', 'POST /api/auth/vk/link',
]);

function forwardLegacyRequest(request, response, backend) {
  const url = new URL(request.url, backend);
  const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
  const upstream = send(url, {
    method: request.method,
    headers: {...request.headers, host: url.host},
    timeout: 20000,
  }, result => {
    response.writeHead(result.statusCode, result.headers);
    result.pipe(response);
  });
  upstream.on('timeout', () => upstream.destroy(new Error('Spring request timed out')));
  upstream.on('error', () => {
    if (!response.headersSent) response.writeHead(502);
    response.end();
  });
  request.pipe(upstream);
}

export function localVkCallback(backend) {
  return {
    name: 'matchflow-local-vk-callback',
    configureServer(vite) {
      if (!vite.httpServer || vite.config.server.port !== 5173) return;
      const relay = createServer((request, response) => {
        const headers = {'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer'};
        if (!['localhost', 'localhost:80'].includes(request.headers.host)) {
          response.writeHead(404, headers).end();
          return;
        }
        if (legacyAuthRequests.has(request.method + ' ' + request.url)) {
          forwardLegacyRequest(request, response, backend);
          return;
        }
        if (request.method !== 'GET' || !request.url?.startsWith('/?')) {
          response.writeHead(404, headers).end();
          return;
        }

        const query = new URLSearchParams(request.url.slice(2));
        const payload = new URLSearchParams();
        for (const key of ['state', 'code', 'device_id', 'error']) {
          if (query.has(key)) payload.set(key, query.get(key));
        }
        if (!/^[A-Za-z0-9_-]{43}$/.test(payload.get('state') || '') ||
            !((payload.get('code') && payload.get('device_id')) || payload.has('error'))) {
          response.writeHead(400, headers).end('Invalid VK ID callback');
          return;
        }

        response.writeHead(303, {
          ...headers, Location: 'http://localhost:5173/auth/vk/return#' + payload,
        }).end();
      });

      relay.on('error', error => vite.config.logger.error('VK ID callback http://localhost: ' + error.message));
      vite.httpServer.once('listening', () => relay.listen(80, '127.0.0.1'));
      vite.httpServer.once('close', () => relay.close());
    },
  };
}
