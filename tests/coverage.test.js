const assert = require('node:assert/strict');
const { loadKnowledgeBase, runForwardChaining } = require('../engine/inference_engine');

/** Semua himpunan bagian tak kosong dari sebuah array, urut deterministik. */
function nonEmptySubsets(items) {
  const result = [];
  for (let mask = 1; mask < 1 << items.length; mask += 1) {
    result.push(items.filter((_, i) => mask & (1 << i)));
  }
  return result;
}

function runCoverageTests() {
  const kb = loadKnowledgeBase();
  const inGroup = (key) => kb.sebab.filter((s) => s.group === key).map((s) => s.id);

  const dana = inGroup('dana');
  const waktu = inGroup('waktu');
  const teman = inGroup('teman');
  const minatSubsets = nonEmptySubsets(inGroup('minat'));
  const fisikOptions = [[], ...inGroup('fisik').map((id) => [id])];

  const seenSurvivors = new Set();
  let total = 0;
  let conflicts = 0;
  let monotoneChecks = 0;

  for (const d of dana) {
    for (const w of waktu) {
      for (const t of teman) {
        for (const minat of minatSubsets) {
          for (const fisik of fisikOptions) {
            const selection = [d, w, t, ...minat, ...fisik];
            const result = runForwardChaining(selection, kb);
            total += 1;

            const hasS15 = fisik.includes('S15');
            const expectConflict = hasS15 && (t === 'S10' || minat.includes('S14'));
            if (expectConflict) {
              assert.equal(result.status, 'conflict', `Harus konflik: ${selection.join(',')}`);
              conflicts += 1;
              continue;
            }

            // Invarian cakupan
            assert.equal(result.status, 'ok', `Tanpa rekomendasi untuk pilihan lengkap: ${selection.join(',')}`);
            assert.ok(result.recommendations.length >= 1);
            result.recommendations.forEach((r) => seenSurvivors.add(r.id));

            // Monoton: menambah Minat tidak boleh menghilangkan rekomendasi kecuali ditekan supersedes
            if (minat.length >= 2) {
              const suppressedIds = new Set(result.suppressedRecommendations.map((s) => s.id));
              const survivorIds = new Set(result.recommendations.map((r) => r.id));
              for (const single of minat) {
                const alone = runForwardChaining([d, w, t, single, ...fisik], kb);
                for (const rec of alone.recommendations) {
                  assert.ok(
                    survivorIds.has(rec.id) || suppressedIds.has(rec.id),
                    `Rekomendasi ${rec.id} hilang saat Minat ditambah: ${selection.join(',')}`
                  );
                }
                monotoneChecks += 1;
              }
            }
          }
        }
      }
    }
  }

  // Setiap rekomendasi harus bisa muncul sebagai hasil akhir minimal sekali
  for (const id of Object.keys(kb.recommendations)) {
    assert.ok(seenSurvivors.has(id), `Rekomendasi ${id} tidak pernah muncul sebagai hasil akhir`);
  }

  console.log(
    `PASS: coverage.test.js (${total} kombinasi diuji, ${conflicts} konflik sesuai harapan, ` +
      `${monotoneChecks} uji monoton, ${seenSurvivors.size} rekomendasi tercapai)`
  );
}

runCoverageTests();
