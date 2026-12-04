const assert = require('node:assert/strict');
const { runForwardChaining } = require('../engine/inference_engine');

// KB fixture kecil: menguji perilaku mesin tanpa bergantung pada isi rules.json.
const kb = {
  messages: {
    exclusive: 'Hanya satu pilihan pada kelompok {group}.',
  },
  groups: [
    { key: 'g1', label: 'Grup Satu', exclusive: true, required: true, hint: 'Pilih salah satu di Grup Satu.' },
    { key: 'g2', label: 'Grup Dua', exclusive: false, required: true, hint: 'Pilih minimal satu di Grup Dua.' },
    { key: 'g3', label: 'Grup Tiga', exclusive: false, required: false, hint: 'Opsional.' },
  ],
  sebab: [
    { id: 'S01', group: 'g1', label: 'Satu' },
    { id: 'S02', group: 'g1', label: 'Dua' },
    { id: 'S03', group: 'g2', label: 'Tiga' },
    { id: 'S04', group: 'g2', label: 'Empat' },
    { id: 'S05', group: 'g3', label: 'Lima' },
  ],
  conflicts: [{ a: 'S01', b: 'S05', message: 'S01 bentrok dengan S05.' }],
  recommendations: {
    REC_A: { id: 'REC_A', title: 'A', supersedes: ['REC_B'] },
    REC_B: { id: 'REC_B', title: 'B', supersedes: ['REC_C'] },
    REC_C: { id: 'REC_C', title: 'C' },
  },
  rules: [
    { id: 'A1', layer: 1, name: 'a1', if: ['S01'], then: { id: 'F01', type: 'intermediate' } },
    { id: 'A2', layer: 1, name: 'a2', if: ['S03'], then: { id: 'F02', type: 'intermediate' } },
    { id: 'A3', layer: 2, name: 'a3', if: ['F01', 'F02'], then: { id: 'REC_A', type: 'recommendation' } },
    { id: 'A4', layer: 1, name: 'a4', if: ['S04'], then: { id: 'REC_B', type: 'recommendation' } },
    { id: 'A5', layer: 1, name: 'a5', if: ['S03', 'S04'], then: { id: 'REC_C', type: 'recommendation' } },
  ],
};

function testNormalization() {
  const bad = runForwardChaining('bukan-array', kb);
  assert.equal(bad.status, 'insufficient');
  assert.deepEqual(bad.selected, []);

  const input = [' S01 ', 'S01', 'X9', 5, null, 'S03'];
  const snapshot = [...input];
  const res = runForwardChaining(input, kb);
  assert.deepEqual(input, snapshot, 'Input tidak boleh termutasi');
  assert.deepEqual(res.selected, ['S01', 'S03'], 'Duplikat dibuang, urutan mengikuti KB');
  assert.deepEqual(res.ignored, ['X9'], 'ID tak dikenal masuk ignored');
}

function testConflicts() {
  const exclusive = runForwardChaining(['S01', 'S02'], kb);
  assert.equal(exclusive.status, 'conflict');
  assert.equal(exclusive.conflicts.length, 1);
  assert.deepEqual([exclusive.conflicts[0].a, exclusive.conflicts[0].b], ['S01', 'S02']);
  assert.ok(exclusive.conflicts[0].message.includes('Grup Satu'));
  assert.deepEqual(exclusive.firedRules, [], 'Konflik menghentikan inferensi');
  assert.deepEqual(exclusive.recommendations, []);
  assert.deepEqual(exclusive.unusedSebab, []);
  assert.deepEqual(exclusive.workingMemory, ['S01', 'S02']);

  const explicit = runForwardChaining(['S01', 'S05'], kb);
  assert.equal(explicit.status, 'conflict');
  assert.equal(explicit.conflicts[0].message, 'S01 bentrok dengan S05.');
}

function testChaining() {
  const res = runForwardChaining(['S01', 'S03'], kb);
  assert.equal(res.status, 'ok');
  assert.deepEqual(res.firedRules.map((r) => r.ruleId), ['A1', 'A2', 'A3']);
  assert.deepEqual(res.firedRules.map((r) => r.iteration), [1, 1, 2]);
  assert.deepEqual(res.derivedFacts.map((d) => d.id), ['F01', 'F02']);
  assert.equal(res.recommendations.length, 1);
  assert.equal(res.recommendations[0].id, 'REC_A');
  assert.equal(res.recommendations[0].triggeredByRuleId, 'A3');
  assert.equal(res.recommendations[0].iteration, 2);
  assert.deepEqual(res.recommendations[0].supportingSebab, ['S01', 'S03']);
  assert.deepEqual(res.unusedSebab, []);
  const ids = res.firedRules.map((r) => r.ruleId);
  assert.equal(new Set(ids).size, ids.length, 'Tiap aturan menyala paling banyak sekali');
}

function testSupersedes() {
  const res = runForwardChaining(['S01', 'S03', 'S04'], kb);
  assert.equal(res.status, 'ok');
  assert.deepEqual(res.recommendations.map((r) => r.id), ['REC_A']);
  const suppressed = Object.fromEntries(res.suppressedRecommendations.map((s) => [s.id, s.supersededBy]));
  assert.deepEqual(suppressed, { REC_B: 'REC_A', REC_C: 'REC_A' }, 'Transitif: C juga ditekan oleh A');
  assert.deepEqual(res.recommendations[0].supportingSebab, ['S01', 'S03'], 'Hanya rantai sendiri, tanpa S04');
  assert.ok(res.firedRules.some((r) => r.ruleId === 'A4'), 'Aturan yang ditekan tetap tercatat di firedRules');

  const onlyB = runForwardChaining(['S04'], kb);
  assert.deepEqual(onlyB.recommendations.map((r) => r.id), ['REC_B']);
  assert.deepEqual(onlyB.suppressedRecommendations, []);
}

function testInsufficient() {
  const partial = runForwardChaining(['S03'], kb);
  assert.equal(partial.status, 'insufficient');
  assert.deepEqual(partial.missingGroups.map((g) => g.key), ['g1']);
  assert.equal(partial.missingGroups[0].hint, 'Pilih salah satu di Grup Satu.');
  assert.deepEqual(partial.unusedSebab, [], 'S03 dipakai A2 sehingga tidak "belum terpakai"');

  const lonely = runForwardChaining(['S05'], kb);
  assert.equal(lonely.status, 'insufficient');
  assert.deepEqual(lonely.unusedSebab, ['S05']);
  assert.deepEqual(lonely.missingGroups.map((g) => g.key), ['g1', 'g2'], 'Grup opsional tidak dihitung kurang');

  const empty = runForwardChaining([], kb);
  assert.equal(empty.status, 'insufficient');
  assert.deepEqual(empty.missingGroups.map((g) => g.key), ['g1', 'g2']);
  assert.deepEqual(empty.firedRules, []);
}

testNormalization();
testConflicts();
testChaining();
testSupersedes();
testInsufficient();

console.log('PASS: engine.test.js (normalisasi, konflik, chaining, supersedes, insufficient)');
