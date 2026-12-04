const assert = require('node:assert/strict');
const { loadKnowledgeBase } = require('../engine/inference_engine');

function runKnowledgeBaseTests() {
  const kb = loadKnowledgeBase();

  // Metadata & rujukan
  assert.equal(kb.metadata.appName, 'GoTrip');
  assert.equal(kb.metadata.author, 'Hikmah Amalia');
  assert.equal(kb.metadata.nim, '241011402045');
  assert.ok(kb.metadata.references.length >= 2, 'Minimal dua rujukan');

  // Pesan yang hidup di JSON
  for (const key of ['insufficient', 'conflict']) {
    assert.ok(kb.messages[key] && kb.messages[key].title && kb.messages[key].body, `messages.${key} wajib ada`);
  }
  assert.ok(kb.messages.exclusive.includes('{group}'), 'messages.exclusive harus memuat {group}');

  // Kelompok
  const groupKeys = kb.groups.map((g) => g.key);
  assert.deepEqual(groupKeys, ['dana', 'waktu', 'teman', 'minat', 'fisik']);
  const exclusive = Object.fromEntries(kb.groups.map((g) => [g.key, g.exclusive]));
  assert.deepEqual(exclusive, { dana: true, waktu: true, teman: true, minat: false, fisik: true });
  const required = Object.fromEntries(kb.groups.map((g) => [g.key, g.required]));
  assert.deepEqual(required, { dana: true, waktu: true, teman: true, minat: true, fisik: false });
  for (const g of kb.groups) {
    assert.ok(g.label && g.hint, `Kelompok ${g.key} wajib punya label dan hint`);
  }

  // Sebab S01..S16
  assert.deepEqual(kb.sebab.map((s) => s.id), Array.from({ length: 16 }, (_, i) => `S${String(i + 1).padStart(2, '0')}`));
  for (const s of kb.sebab) {
    assert.ok(groupKeys.includes(s.group), `Sebab ${s.id} merujuk kelompok tak dikenal`);
    assert.ok(s.label && s.label.length > 3, `Sebab ${s.id} wajib berlabel`);
  }
  const sebabIds = new Set(kb.sebab.map((s) => s.id));

  // Fakta antara
  const factIds = new Set(kb.facts.map((f) => f.id));
  assert.equal(factIds.size, kb.facts.length, 'ID fakta antara harus unik');
  for (const f of kb.facts) assert.ok(/^F\d+$/.test(f.id) && f.label, `Fakta ${f.id} tidak valid`);

  // Pertentangan eksplisit
  for (const c of kb.conflicts) {
    assert.ok(sebabIds.has(c.a) && sebabIds.has(c.b) && c.a !== c.b, 'Konflik harus merujuk dua sebab berbeda');
    assert.ok(c.message && c.message.length > 10, 'Konflik wajib berpesan');
  }

  // Rekomendasi
  const recIds = Object.keys(kb.recommendations);
  assert.ok(recIds.length >= 12, 'Minimal 12 rekomendasi');
  for (const [key, rec] of Object.entries(kb.recommendations)) {
    assert.equal(rec.id, key);
    for (const field of ['title', 'description', 'accommodation', 'transport']) {
      assert.ok(rec[field] && rec[field].length > 5, `${key}.${field} wajib ada`);
    }
    assert.ok(Array.isArray(rec.destinations) && rec.destinations.length >= 3, `${key} minimal 3 destinasi`);
    for (const target of rec.supersedes || []) {
      assert.ok(kb.recommendations[target], `${key}.supersedes merujuk ID tak dikenal: ${target}`);
    }
  }
  // Tanpa siklus supersedes
  const visiting = new Set();
  const done = new Set();
  function checkNoCycle(id) {
    assert.equal(visiting.has(id), false, `Siklus supersedes pada ${id}`);
    if (done.has(id)) return;
    visiting.add(id);
    for (const next of kb.recommendations[id].supersedes || []) checkNoCycle(next);
    visiting.delete(id);
    done.add(id);
  }
  recIds.forEach(checkNoCycle);

  // Aturan
  assert.ok(kb.rules.length >= 20, 'Minimal 20 aturan');
  const ruleIds = new Set();
  const signatures = new Map();
  const concluded = new Set();
  const usedInIf = new Set();
  for (const rule of kb.rules) {
    assert.equal(ruleIds.has(rule.id), false, `ID aturan ganda: ${rule.id}`);
    ruleIds.add(rule.id);
    assert.ok([1, 2, 3].includes(rule.layer), `Layer aturan ${rule.id} harus 1..3`);
    assert.ok(Array.isArray(rule.if) && rule.if.length >= 1, `Aturan ${rule.id} wajib punya syarat`);
    assert.equal(new Set(rule.if).size, rule.if.length, `Syarat ganda pada ${rule.id}`);

    for (const cond of rule.if) {
      assert.ok(sebabIds.has(cond) || factIds.has(cond), `Aturan ${rule.id} merujuk ID tak dikenal: ${cond}`);
      usedInIf.add(cond);
      if (rule.layer === 1) assert.ok(sebabIds.has(cond), `Aturan tahap 1 (${rule.id}) hanya boleh berisi sebab`);
      if (rule.layer === 2) assert.ok(factIds.has(cond), `Aturan tahap 2 (${rule.id}) hanya boleh berisi fakta antara`);
    }

    const { id, type } = rule.then;
    if (type === 'recommendation') {
      assert.ok(kb.recommendations[id], `Aturan ${rule.id} menyimpulkan rekomendasi tak dikenal: ${id}`);
    } else {
      assert.equal(type, 'intermediate');
      assert.ok(factIds.has(id), `Aturan ${rule.id} menyimpulkan fakta tak dikenal: ${id}`);
    }
    concluded.add(id);

    const sig = [...rule.if].sort().join('&&');
    if (signatures.has(sig)) assert.equal(signatures.get(sig), id, `Konflik aturan: syarat sama (${sig}) berbeda kesimpulan`);
    signatures.set(sig, id);
  }

  for (const id of sebabIds) assert.ok(usedInIf.has(id), `Sebab ${id} tidak dipakai aturan mana pun`);
  for (const id of factIds) {
    assert.ok(concluded.has(id), `Fakta ${id} tidak pernah disimpulkan`);
    assert.ok(usedInIf.has(id), `Fakta ${id} tidak pernah dipakai`);
  }
  for (const id of recIds) assert.ok(concluded.has(id), `Rekomendasi ${id} tidak dapat dicapai oleh aturan mana pun`);

  // Kata terlarang tidak boleh ada di data yang tampil ke pengguna
  const userFacing = JSON.stringify({
    metadata: kb.metadata,
    messages: kb.messages,
    groups: kb.groups,
    sebab: kb.sebab,
    facts: kb.facts,
    conflicts: kb.conflicts,
    recommendations: kb.recommendations,
    rules: kb.rules,
  }).toLowerCase();
  assert.equal(userFacing.includes('pakar'), false, 'Kata "pakar" tidak boleh ada di data KB');

  console.log(`PASS: knowledge_base.test.js (${kb.rules.length} aturan, ${recIds.length} rekomendasi, ${kb.sebab.length} sebab)`);
}

runKnowledgeBaseTests();
