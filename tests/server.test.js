const assert = require('node:assert/strict');
const http = require('node:http');
const { createAppServer } = require('../app/server');

function request(port, method, urlPath, body = null) {
  return new Promise((resolve, reject) => {
    const headers = {};
    let payload = null;
    if (body !== null) {
      payload = typeof body === 'string' ? body : JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request({ hostname: '127.0.0.1', port, path: urlPath, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
    });

    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

async function runServerTests() {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    // 1. Halaman utama & pastikan /aturan.html tidak ada
    const homeRes = await request(port, 'GET', '/');
    assert.equal(homeRes.status, 200);
    assert.ok(homeRes.headers['content-type'].includes('text/html'));
    assert.ok(homeRes.body.includes('GoTrip'));
    assert.ok(homeRes.body.includes('Lihat Solusi Perjalanan'), 'Halaman utama harus memakai tombol solusi perjalanan');
    assert.equal(homeRes.body.toLowerCase().includes('pakar'), false, 'HTML utama tidak boleh memuat kata pakar');
    assert.equal(homeRes.body.toLowerCase().includes('kecerdasan buatan'), false, 'HTML utama tidak boleh memuat kata kecerdasan buatan');

    const aturanRes = await request(port, 'GET', '/aturan.html');
    assert.equal(aturanRes.status, 404);

    // 2. GET /api/knowledge-base
    const kbRes = await request(port, 'GET', '/api/knowledge-base');
    assert.equal(kbRes.status, 200);
    const kbJson = JSON.parse(kbRes.body);
    assert.equal(kbJson.sebab.length, 16);
    assert.equal(kbJson.rules.length, 30);

    // 3. GET /api/test-cases
    const tcRes = await request(port, 'GET', '/api/test-cases');
    assert.equal(tcRes.status, 200);
    assert.equal(JSON.parse(tcRes.body).length, 10);

    // 4. POST /api/infer (ok)
    const okRes = await request(port, 'POST', '/api/infer', {
      sebab: ['S02', 'S05', 'S08', 'S11'],
    });
    assert.equal(okRes.status, 200);
    const okJson = JSON.parse(okRes.body);
    assert.equal(okJson.status, 'ok');
    assert.equal(okJson.recommendations[0].id, 'REC_EKOWISATA_NYAMAN');

    // 5. POST /api/infer (insufficient)
    const insRes = await request(port, 'POST', '/api/infer', { sebab: [] });
    assert.equal(insRes.status, 200);
    assert.equal(JSON.parse(insRes.body).status, 'insufficient');

    // 6. POST /api/infer (conflict: exclusive & explicit)
    const confRes = await request(port, 'POST', '/api/infer', { sebab: ['S01', 'S02'] });
    assert.equal(confRes.status, 200);
    assert.equal(JSON.parse(confRes.body).status, 'conflict');

    // 7. POST /api/infer (sebab bukan array -> 400)
    const nonArrRes = await request(port, 'POST', '/api/infer', { sebab: 'S01' });
    assert.equal(nonArrRes.status, 400);

    const missingFieldRes = await request(port, 'POST', '/api/infer', {});
    assert.equal(missingFieldRes.status, 400);

    // 8. POST /api/infer (JSON rusak -> 400)
    const badJsonRes = await request(port, 'POST', '/api/infer', '{invalid-json');
    assert.equal(badJsonRes.status, 400);

    // 9. Path traversal ditolak
    const traversalRes = await request(port, 'GET', '/../../package.json');
    assert.ok([403, 404].includes(traversalRes.status));

    console.log('PASS: server.test.js (semua endpoint API dan keamanan server berhasil)');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

runServerTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
