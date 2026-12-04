const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { loadKnowledgeBase, runForwardChaining } = require('../engine/inference_engine');

const PUBLIC_DIR = path.join(__dirname, 'public');
const TEST_CASES_PATH = path.join(__dirname, '..', 'tests', 'test_cases.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

/**
 * Mengirim respons JSON dengan status HTTP tertentu.
 * @param {http.ServerResponse} res
 * @param {number} statusCode
 * @param {unknown} payload
 */
function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

/**
 * Membaca body JSON dari HTTP request dengan batas ukuran aman.
 * @param {http.IncomingMessage} req
 * @returns {Promise<object>}
 */
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    const MAX_BYTES = 64 * 1024;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BYTES) {
        reject(new Error('Payload terlalu besar.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const parsed = raw.trim() ? JSON.parse(raw) : {};
        resolve(parsed);
      } catch {
        reject(new Error('Format JSON tidak valid.'));
      }
    });

    req.on('error', reject);
  });
}

/**
 * Menyajikan file statis dari app/public secara aman dari path traversal.
 * @param {string} reqPath
 * @param {http.ServerResponse} res
 */
function serveStaticFile(reqPath, res) {
  let cleanPath;
  try {
    cleanPath = decodeURIComponent(reqPath.split('?')[0]);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (cleanPath === '/') {
    cleanPath = '/index.html';
  }

  const relativePath = cleanPath.replace(/^\/+/, '');
  const resolvedPath = path.resolve(PUBLIC_DIR, relativePath);
  const publicRootWithSep = PUBLIC_DIR.endsWith(path.sep) ? PUBLIC_DIR : `${PUBLIC_DIR}${path.sep}`;

  if (resolvedPath !== PUBLIC_DIR && !resolvedPath.startsWith(publicRootWithSep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(resolvedPath) || fs.statSync(resolvedPath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(resolvedPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const content = fs.readFileSync(resolvedPath);

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': content.length,
  });
  res.end(content);
}

/**
 * Membuat instance HTTP server GoTrip yang terhubung ke mesin Forward Chaining.
 * @returns {http.Server}
 */
function createAppServer() {
  const kb = loadKnowledgeBase();
  const testCases = fs.existsSync(TEST_CASES_PATH)
    ? JSON.parse(fs.readFileSync(TEST_CASES_PATH, 'utf8'))
    : [];

  return http.createServer(async (req, res) => {
    const reqUrl = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && reqUrl === '/api/knowledge-base') {
      sendJson(res, 200, kb);
      return;
    }

    if (req.method === 'GET' && reqUrl === '/api/test-cases') {
      sendJson(res, 200, testCases);
      return;
    }

    if (req.method === 'POST' && reqUrl === '/api/infer') {
      try {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || !Array.isArray(body.sebab)) {
          sendJson(res, 400, { error: 'Field "sebab" wajib berupa array ID sebab.' });
          return;
        }
        const result = runForwardChaining(body.sebab, kb);
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, { error: err.message });
      }
      return;
    }

    if (req.method === 'GET') {
      serveStaticFile(req.url || '/', res);
      return;
    }

    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
  });
}

if (require.main === module) {
  const port = Number.parseInt(process.env.PORT || '3000', 10);
  const server = createAppServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`GoTrip Web UI berjalan di http://127.0.0.1:${port}`);
  });
}

module.exports = {
  createAppServer,
};
