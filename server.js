// Servidor local: sirve el wizard estático y hace de proxy hacia las APIs
// reales de Sistecrédito (STG) para evitar el bloqueo CORS del navegador.
// Uso: node server.js  -> http://localhost:8080
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8080;
const ROOT = __dirname;

// Prefijo local -> host real al que se reenvía la petición.
const PROXY_TARGETS = {
  '/proxy/simulator': 'simulator-stg.sistecreditocloud.com',
  '/proxy/credits': 'credits-stg.sistecreditocloud.com'
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function serveStatic(req, res) {
  const urlPath = req.url === '/' ? '/index.html' : req.url.split('?')[0];
  const filePath = path.join(ROOT, decodeURIComponent(urlPath));

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

function proxyRequest(req, res, prefix, targetHost) {
  const targetPath = req.url.slice(prefix.length) || '/';
  const chunks = [];
  req.on('data', chunk => chunks.push(chunk));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    const headers = { ...req.headers, host: targetHost };
    delete headers['content-length'];
    if (body.length) headers['content-length'] = String(body.length);

    console.log(`[proxy] ${req.method} https://${targetHost}${targetPath}`);

    const proxyReq = https.request(
      { host: targetHost, path: targetPath, method: req.method, headers },
      proxyRes => {
        res.writeHead(proxyRes.statusCode, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );

    proxyReq.on('error', err => {
      console.error('[proxy] error:', err.message);
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ errorCode: -1, message: 'Error de proxy: ' + err.message }));
    });

    if (body.length) proxyReq.write(body);
    proxyReq.end();
  });
}

const server = http.createServer((req, res) => {
  const prefix = Object.keys(PROXY_TARGETS).find(p => req.url.startsWith(p));
  if (prefix) {
    proxyRequest(req, res, prefix, PROXY_TARGETS[prefix]);
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`Wizard disponible en http://localhost:${PORT}`);
});
