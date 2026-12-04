const assert = require('node:assert/strict');
const { loadKnowledgeBase, runForwardChaining } = require('../engine/inference_engine');
const { parseChoice, parseSelection, formatResult, formatKnowledgeSummary } = require('../app/main');

function runCliTests() {
  // 1. Validasi menu tunggal
  assert.equal(parseChoice('', 3).valid, false);
  assert.equal(parseChoice('abc', 3).valid, false);
  assert.equal(parseChoice('0', 3).valid, false);
  assert.equal(parseChoice('4', 3).valid, false);
  assert.deepEqual(parseChoice(' 2 ', 3), { valid: true, choice: 2 });

  // 2. Validasi pilihan sebab dipisah koma
  assert.equal(parseSelection('', 16).valid, false, 'Input kosong ditolak');
  assert.equal(parseSelection('   ', 16).valid, false, 'Spasi saja ditolak');
  assert.equal(parseSelection('1, abc', 16).valid, false, 'Non-angka ditolak');
  assert.equal(parseSelection('0, 2', 16).valid, false, 'Nomor 0 ditolak');
  assert.equal(parseSelection('1, 17', 16).valid, false, 'Nomor melebihi batas ditolak');
  assert.equal(parseSelection('1,,2', 16).valid, false, 'Koma kosong ditolak');

  const validSel = parseSelection(' 2, 5, 8, 5, 11 ', 16);
  assert.equal(validSel.valid, true);
  assert.deepEqual(validSel.numbers, [2, 5, 8, 11], 'Duplikat dirapikan');

  // 3. Formatter tiga status + bebas kata pakar
  const kb = loadKnowledgeBase();

  const okRes = runForwardChaining(['S02', 'S05', 'S08', 'S11'], kb);
  const renderedOk = formatResult(okRes, kb);
  assert.ok(renderedOk.includes('Ekowisata & Jelajah Alam Nyaman'));
  assert.ok(renderedOk.includes('S02'));
  assert.ok(renderedOk.includes('R20'));
  assert.equal(renderedOk.toLowerCase().includes('pakar'), false);

  const insRes = runForwardChaining(['S11'], kb);
  const renderedIns = formatResult(insRes, kb);
  assert.ok(renderedIns.includes('Informasi belum cukup'));
  assert.ok(renderedIns.includes('Dana'));

  const confRes = runForwardChaining(['S01', 'S04', 'S10', 'S11', 'S15'], kb);
  const renderedConf = formatResult(confRes, kb);
  assert.ok(renderedConf.includes('Ada pilihan yang bertentangan'));
  assert.ok(renderedConf.includes('S10'));

  const summary = formatKnowledgeSummary(kb);
  assert.ok(summary.includes('30'));
  assert.equal(summary.toLowerCase().includes('pakar'), false);

  console.log('PASS: cli.test.js (parser koma dan formatter 3 status berhasil)');
}

runCliTests();
