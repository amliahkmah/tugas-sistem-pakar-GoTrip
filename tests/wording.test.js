const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function runWordingTests() {
  const root = path.join(__dirname, '..');
  const publicDir = path.join(root, 'app', 'public');
  const publicFiles = fs
    .readdirSync(publicDir)
    .filter((name) => /\.(html|css|js)$/i.test(name))
    .map((name) => path.join(publicDir, name));

  const targets = [
    ...publicFiles,
    path.join(root, 'app', 'main.js'),
    path.join(root, 'package.json'),
  ];

  for (const filePath of targets) {
    const content = fs.readFileSync(filePath, 'utf8').toLowerCase();
    assert.equal(
      content.includes('pakar'),
      false,
      `Kata terlarang "pakar" ditemukan di ${path.relative(root, filePath)}`
    );
  }

  console.log(`PASS: wording.test.js (${targets.length} file bebas dari kata "pakar")`);
}

runWordingTests();
