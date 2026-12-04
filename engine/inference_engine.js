const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_KB_PATH = path.join(__dirname, '..', 'knowledge_base', 'rules.json');

/**
 * Memuat basis pengetahuan dari file JSON.
 * @param {string} [kbPath] - Lokasi file rules.json.
 * @returns {object} Basis pengetahuan (kelompok, sebab, aturan, rekomendasi, pesan).
 */
function loadKnowledgeBase(kbPath = DEFAULT_KB_PATH) {
  return JSON.parse(fs.readFileSync(kbPath, 'utf8'));
}

/**
 * Menormalkan masukan pengguna: hanya string, dipangkas, tanpa duplikat.
 * ID yang tidak ada di KB dipisahkan ke `ignored`; `selected` mengikuti urutan KB.
 * @param {unknown} rawIds - Masukan mentah (diharapkan array string).
 * @param {Map<string, number>} sebabOrder - Peta id sebab -> urutan di KB.
 * @returns {{selected: string[], ignored: string[]}}
 */
function normalizeSelection(rawIds, sebabOrder) {
  const selectedSet = new Set();
  const ignored = [];
  const ignoredSeen = new Set();

  if (Array.isArray(rawIds)) {
    for (const item of rawIds) {
      if (typeof item !== 'string') continue;
      const id = item.trim();
      if (!id) continue;
      if (sebabOrder.has(id)) {
        selectedSet.add(id);
      } else if (!ignoredSeen.has(id)) {
        ignoredSeen.add(id);
        ignored.push(id);
      }
    }
  }

  const selected = [...selectedSet].sort((a, b) => sebabOrder.get(a) - sebabOrder.get(b));
  return { selected, ignored };
}

/**
 * Mencari pasangan sebab yang bertentangan: pasangan dalam kelompok eksklusif
 * (diturunkan dari KB) dan pasangan eksplisit di `kb.conflicts`.
 * @param {string[]} selected - Sebab terpilih (urut KB).
 * @param {object} kb - Basis pengetahuan.
 * @returns {Array<{a: string, b: string, message: string}>}
 */
function findConflicts(selected, kb) {
  const conflicts = [];
  const selectedSet = new Set(selected);
  const groupByKey = new Map(kb.groups.map((g) => [g.key, g]));
  const template = (kb.messages && kb.messages.exclusive) || 'Hanya satu pilihan pada kelompok {group}.';

  for (const group of kb.groups) {
    if (!group.exclusive) continue;
    const inGroup = kb.sebab.filter((s) => s.group === group.key && selectedSet.has(s.id));
    for (let i = 0; i < inGroup.length; i += 1) {
      for (let j = i + 1; j < inGroup.length; j += 1) {
        conflicts.push({
          a: inGroup[i].id,
          b: inGroup[j].id,
          message: template.replace('{group}', groupByKey.get(group.key).label),
        });
      }
    }
  }

  for (const pair of kb.conflicts || []) {
    if (selectedSet.has(pair.a) && selectedSet.has(pair.b)) {
      conflicts.push({ a: pair.a, b: pair.b, message: pair.message });
    }
  }

  return conflicts;
}

/**
 * Menghitung himpunan rekomendasi yang digantikan (transitif) oleh tiap rekomendasi.
 * @param {object} recommendations - Peta id -> data rekomendasi (dengan `supersedes` opsional).
 * @returns {Map<string, Set<string>>}
 */
function buildSupersedesClosure(recommendations) {
  const closure = new Map();

  function visit(id, trail) {
    if (closure.has(id)) return closure.get(id);
    const result = new Set();
    const direct = (recommendations[id] && recommendations[id].supersedes) || [];
    for (const target of direct) {
      if (trail.has(target)) continue; // siklus dicegah oleh tes KB; di sini diabaikan agar aman
      result.add(target);
      for (const deeper of visit(target, new Set([...trail, id]))) result.add(deeper);
    }
    closure.set(id, result);
    return result;
  }

  for (const id of Object.keys(recommendations)) visit(id, new Set([id]));
  return closure;
}

/**
 * Menelusuri mundur dari aturan pemicu sebuah rekomendasi sampai ke sebab `S..`
 * yang benar-benar menopangnya (hanya rantainya sendiri).
 * @param {string} recId - ID rekomendasi.
 * @param {Map<string, object[]>} producers - fakta -> aturan menyala yang menghasilkannya.
 * @param {Map<string, number>} sebabOrder - Peta id sebab -> urutan.
 * @returns {string[]} Sebab pendukung (urut KB).
 */
function traceSupportingSebab(recId, producers, sebabOrder) {
  const support = new Set();
  const visited = new Set();
  const stack = [recId];

  while (stack.length > 0) {
    const factId = stack.pop();
    if (visited.has(factId)) continue;
    visited.add(factId);
    for (const rule of producers.get(factId) || []) {
      for (const cond of rule.if) {
        if (sebabOrder.has(cond)) support.add(cond);
        else stack.push(cond);
      }
    }
  }

  return [...support].sort((a, b) => sebabOrder.get(a) - sebabOrder.get(b));
}

/**
 * Menjalankan forward chaining bertingkat untuk sebab-sebab yang dipilih pengguna.
 * Urutan: normalisasi -> cek pertentangan -> forward chaining (snapshot per putaran,
 * tiap aturan paling banyak sekali) -> resolusi kekhususan (`supersedes`).
 *
 * @param {string[]} selectedIds - ID sebab yang dicentang pengguna.
 * @param {object} kb - Basis pengetahuan dari loadKnowledgeBase().
 * @returns {object} InferenceResult (lihat spec bagian 6).
 */
function runForwardChaining(selectedIds, kb) {
  if (!kb || !Array.isArray(kb.rules) || !Array.isArray(kb.sebab) || !Array.isArray(kb.groups)) {
    throw new Error('Basis pengetahuan tidak valid: rules, sebab, dan groups wajib ada.');
  }

  const sebabOrder = new Map(kb.sebab.map((s, index) => [s.id, index]));
  const { selected, ignored } = normalizeSelection(selectedIds, sebabOrder);

  const base = {
    selected,
    ignored,
    conflicts: [],
    firedRules: [],
    derivedFacts: [],
    recommendations: [],
    suppressedRecommendations: [],
    unusedSebab: [],
    missingGroups: [],
    workingMemory: [...selected],
  };

  const conflicts = findConflicts(selected, kb);
  if (conflicts.length > 0) {
    return { status: 'conflict', ...base, conflicts };
  }

  const memory = new Set(selected);
  const firedRuleIds = new Set();
  const firedRules = [];
  const derivedFacts = [];
  const derivedRecs = [];
  const producers = new Map();

  let iteration = 0;
  let addedNewFact;

  do {
    iteration += 1;
    addedNewFact = false;
    const snapshot = new Set(memory);
    const fireNow = kb.rules.filter(
      (rule) => !firedRuleIds.has(rule.id) && rule.if.every((cond) => snapshot.has(cond))
    );

    for (const rule of fireNow) {
      firedRuleIds.add(rule.id);
      firedRules.push({
        step: firedRules.length + 1,
        iteration,
        layer: rule.layer,
        ruleId: rule.id,
        ruleName: rule.name,
        if: [...rule.if],
        produces: { id: rule.then.id, type: rule.then.type },
      });

      if (!producers.has(rule.then.id)) producers.set(rule.then.id, []);
      producers.get(rule.then.id).push(rule);

      if (!memory.has(rule.then.id)) {
        memory.add(rule.then.id);
        addedNewFact = true;
        if (rule.then.type === 'recommendation') {
          derivedRecs.push({ id: rule.then.id, ruleId: rule.id, iteration });
        } else {
          derivedFacts.push({ id: rule.then.id, ruleId: rule.id, iteration });
        }
      }
    }
  } while (addedNewFact);

  // Resolusi konflik berdasarkan kekhususan (supersedes, transitif).
  const closure = buildSupersedesClosure(kb.recommendations || {});
  const isSuppressed = (rec) => derivedRecs.some((other) => other.id !== rec.id && closure.get(other.id)?.has(rec.id));
  const survivors = derivedRecs.filter((rec) => !isSuppressed(rec));
  const suppressed = derivedRecs
    .filter((rec) => isSuppressed(rec))
    .map((rec) => ({
      id: rec.id,
      supersededBy: survivors.find((s) => closure.get(s.id)?.has(rec.id)).id,
    }));

  const recommendations = survivors.map((rec) => ({
    ...((kb.recommendations && kb.recommendations[rec.id]) || { id: rec.id }),
    triggeredByRuleId: rec.ruleId,
    iteration: rec.iteration,
    supportingSebab: traceSupportingSebab(rec.id, producers, sebabOrder),
  }));

  const usedInRules = new Set(firedRules.flatMap((rule) => rule.if));
  const unusedSebab = selected.filter((id) => !usedInRules.has(id));

  const status = recommendations.length > 0 ? 'ok' : 'insufficient';
  const missingGroups =
    status === 'insufficient'
      ? kb.groups
          .filter((group) => group.required && !kb.sebab.some((s) => s.group === group.key && memory.has(s.id)))
          .map((group) => ({ key: group.key, label: group.label, hint: group.hint }))
      : [];

  return {
    status,
    selected,
    ignored,
    conflicts: [],
    firedRules,
    derivedFacts,
    recommendations,
    suppressedRecommendations: suppressed,
    unusedSebab,
    missingGroups,
    workingMemory: [...memory],
  };
}

module.exports = {
  loadKnowledgeBase,
  runForwardChaining,
};
