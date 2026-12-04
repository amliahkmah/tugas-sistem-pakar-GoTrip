const readline = require('node:readline');
const { stdin: input, stdout: output } = require('node:process');
const { loadKnowledgeBase, runForwardChaining } = require('../engine/inference_engine');

/**
 * Memvalidasi pilihan menu tunggal 1..maxOption.
 * @param {string} rawInput
 * @param {number} maxOption
 * @returns {{valid: boolean, choice?: number, error?: string}}
 */
function parseChoice(rawInput, maxOption) {
  if (typeof rawInput !== 'string') {
    return { valid: false, error: 'Input tidak valid. Masukkan angka pilihan.' };
  }
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'Input tidak boleh kosong. Silakan pilih nomor yang tersedia.' };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, error: `Masukkan angka bulat antara 1 sampai ${maxOption}.` };
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (parsed < 1 || parsed > maxOption) {
    return { valid: false, error: `Pilihan di luar rentang. Masukkan angka 1 sampai ${maxOption}.` };
  }
  return { valid: true, choice: parsed };
}

/**
 * Memvalidasi daftar nomor sebab yang dipisah koma (mis. "2, 5, 8, 11").
 * @param {string} rawInput
 * @param {number} maxNumber
 * @returns {{valid: boolean, numbers?: number[], error?: string}}
 */
function parseSelection(rawInput, maxNumber) {
  if (typeof rawInput !== 'string') {
    return { valid: false, error: 'Input tidak valid.' };
  }
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'Masukkan minimal satu nomor sebab, dipisah koma (contoh: 2,5,8,11).' };
  }

  const parts = trimmed.split(',').map((p) => p.trim());
  const seen = new Set();
  const numbers = [];

  for (const part of parts) {
    if (!part) {
      return { valid: false, error: 'Format koma tidak valid (ada bagian yang kosong).' };
    }
    if (!/^\d+$/.test(part)) {
      return { valid: false, error: `Nilai "${part}" bukan angka bulat.` };
    }
    const num = Number.parseInt(part, 10);
    if (num < 1 || num > maxNumber) {
      return { valid: false, error: `Nomor ${num} di luar rentang 1 sampai ${maxNumber}.` };
    }
    if (!seen.has(num)) {
      seen.add(num);
      numbers.push(num);
    }
  }

  return { valid: true, numbers };
}

function buildLabelMap(kb) {
  const map = new Map();
  for (const s of kb.sebab || []) map.set(s.id, s.label);
  for (const f of kb.facts || []) map.set(f.id, f.label);
  for (const r of Object.values(kb.recommendations || {})) map.set(r.id, r.title);
  return map;
}

/**
 * Menyusun ringkasan hasil penelusuran untuk ketiga status (ok, insufficient, conflict).
 * @param {object} result
 * @param {object} kb
 * @returns {string}
 */
function formatResult(result, kb) {
  const labels = buildLabelMap(kb);
  const lines = [];
  const sep = '='.repeat(68);
  const sub = '-'.repeat(68);

  lines.push('', sep, 'HASIL PENELUSURAN REKOMENDASI - GOTRIP', sep);

  lines.push('', '[1] SEBAB YANG DIPILIH');
  if (result.selected.length === 0) {
    lines.push('  (Belum ada sebab yang dipilih)');
  } else {
    for (const id of result.selected) {
      lines.push(`  - [${id}] ${labels.get(id) || id}`);
    }
  }

  lines.push('', '[2] HASIL REKOMENDASI');
  lines.push(sub);

  if (result.status === 'ok') {
    for (const rec of result.recommendations) {
      lines.push(`  Kategori Wisata   : ${rec.title} (${rec.id})`);
      lines.push(`  Aturan Pemicu     : ${rec.triggeredByRuleId} (Putaran ke-${rec.iteration})`);
      lines.push(`  Sebab Pendukung   : ${rec.supportingSebab.join(', ')}`);
      lines.push(`  Penjelasan        : ${rec.description}`);
      lines.push(`  Saran Akomodasi   : ${rec.accommodation}`);
      lines.push(`  Saran Transport   : ${rec.transport}`);
      lines.push('  Contoh Destinasi  :');
      for (const dest of rec.destinations) lines.push(`    * ${dest}`);
      lines.push(sub);
    }
  } else if (result.status === 'insufficient') {
    const msg = kb.messages.insufficient;
    lines.push(`  Status            : ${msg.title}`);
    lines.push(`  Keterangan        : ${msg.body}`);
    if (result.missingGroups.length > 0) {
      lines.push('  Kelompok yang perlu dilengkapi:');
      for (const g of result.missingGroups) lines.push(`    - ${g.label}: ${g.hint}`);
    }
    lines.push(sub);
  } else {
    const msg = kb.messages.conflict;
    lines.push(`  Status            : ${msg.title}`);
    lines.push(`  Keterangan        : ${msg.body}`);
    for (const c of result.conflicts) {
      lines.push(`    - ${c.a} <-> ${c.b}: ${c.message}`);
    }
    lines.push(sub);
  }

  lines.push('', '[3] JEJAK PENALARAN (FORWARD CHAINING)');
  if (result.firedRules.length === 0) {
    lines.push('  (Tidak ada aturan yang menyala)');
  } else {
    let currentIter = 0;
    for (const r of result.firedRules) {
      if (r.iteration !== currentIter) {
        currentIter = r.iteration;
        lines.push(`  Putaran ke-${currentIter}:`);
      }
      lines.push(`    ${r.step}. [${r.ruleId}] ${r.ruleName}`);
      lines.push(`       IF ${r.if.join(' AND ')} -> ${r.produces.id}`);
    }
  }

  if (result.unusedSebab.length > 0) {
    lines.push('', '[4] SEBAB YANG BELUM TERPAKAI');
    for (const id of result.unusedSebab) {
      lines.push(`  - [${id}] ${labels.get(id) || id}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

/**
 * Menyusun ringkasan basis aturan dan daftar sebab.
 * @param {object} kb
 * @returns {string}
 */
function formatKnowledgeSummary(kb) {
  const counts = { 1: 0, 2: 0, 3: 0 };
  for (const r of kb.rules) {
    if (counts[r.layer] !== undefined) counts[r.layer] += 1;
  }

  const lines = [
    '',
    '='.repeat(68),
    `BUKU ATURAN - ${kb.metadata.appName}`,
    '='.repeat(68),
    `Pembuat             : ${kb.metadata.author} (${kb.metadata.nim})`,
    `Metode Penalaran    : ${kb.metadata.method}`,
    `Total Sebab         : ${kb.sebab.length} sebab dalam ${kb.groups.length} kelompok`,
    `Total Aturan        : ${kb.rules.length} aturan (Tahap 1: ${counts[1]}, Tahap 2: ${counts[2]}, Tahap 3: ${counts[3]})`,
    `Kategori Wisata     : ${Object.keys(kb.recommendations).length} kategori`,
    'Sumber Rujukan      :',
    ...kb.metadata.references.map((ref) => `  - ${ref}`),
    '',
    'Daftar Aturan IF-THEN:',
    ...kb.rules.map((r) => `  [${r.id} | Tahap ${r.layer}] IF ${r.if.join(' AND ')} THEN ${r.then.id}`),
    '='.repeat(68),
    '',
  ];
  return lines.join('\n');
}

function createLineReader(rl) {
  const queue = [];
  const waiters = [];
  let closed = false;

  rl.on('line', (line) => {
    if (waiters.length > 0) waiters.shift()(line);
    else queue.push(line);
  });

  rl.on('close', () => {
    closed = true;
    while (waiters.length > 0) waiters.shift()(null);
  });

  return {
    nextLine(promptText) {
      output.write(promptText);
      if (queue.length > 0) return Promise.resolve(queue.shift());
      if (closed) return Promise.resolve(null);
      return new Promise((resolve) => waiters.push(resolve));
    },
  };
}

async function askValidatedChoice(reader, promptText, maxOption) {
  while (true) {
    const answer = await reader.nextLine(promptText);
    if (answer === null) return null;
    const res = parseChoice(answer, maxOption);
    if (res.valid) return res.choice;
    console.log(`  [!] ${res.error}`);
  }
}

async function runConsultation(reader, kb) {
  console.log('\n--- LEMBAR PILIHAN SEBAB ---');
  let idx = 1;
  const numberToId = new Map();

  for (const g of kb.groups) {
    const mode = g.exclusive ? 'pilih satu' : 'boleh lebih dari satu';
    const req = g.required ? 'wajib' : 'opsional';
    console.log(`\n[${g.label}] (${req}, ${mode})`);
    for (const s of kb.sebab.filter((item) => item.group === g.key)) {
      numberToId.set(idx, s.id);
      console.log(`  ${String(idx).padStart(2, ' ')}. [${s.id}] ${s.label}`);
      idx += 1;
    }
  }

  while (true) {
    const raw = await reader.nextLine(`\nMasukkan nomor sebab dipisah koma (1-${kb.sebab.length}): `);
    if (raw === null) return false;
    const parsed = parseSelection(raw, kb.sebab.length);
    if (!parsed.valid) {
      console.log(`  [!] ${parsed.error}`);
      continue;
    }
    const selectedIds = parsed.numbers.map((n) => numberToId.get(n));
    const result = runForwardChaining(selectedIds, kb);
    console.log(formatResult(result, kb));
    return true;
  }
}

async function startCli() {
  let kb;
  try {
    kb = loadKnowledgeBase();
  } catch (err) {
    console.error(`Gagal memuat basis aturan: ${err.message}`);
    process.exitCode = 1;
    return;
  }

  const rl = readline.createInterface({ input, output });
  const reader = createLineReader(rl);

  console.log('====================================================================');
  console.log(`  ${kb.metadata.appName} — ${kb.metadata.subtitle}`);
  console.log(`  Metode: ${kb.metadata.method} | Oleh: ${kb.metadata.author} (${kb.metadata.nim})`);
  console.log('====================================================================');

  try {
    while (true) {
      console.log('\nMenu Utama:');
      console.log('  1. Pilih Sebab & Telusuri Rekomendasi');
      console.log('  2. Lihat Buku Aturan');
      console.log('  3. Keluar');

      const menuChoice = await askValidatedChoice(reader, 'Pilih menu (1-3): ', 3);
      if (menuChoice === null || menuChoice === 3) {
        console.log('\nTerima kasih telah menggunakan GoTrip!');
        break;
      }
      if (menuChoice === 1) {
        const ok = await runConsultation(reader, kb);
        if (!ok) break;
      } else if (menuChoice === 2) {
        console.log(formatKnowledgeSummary(kb));
      }
    }
  } finally {
    rl.close();
  }
}

if (require.main === module) {
  startCli();
}

module.exports = {
  parseChoice,
  parseSelection,
  formatResult,
  formatKnowledgeSummary,
  startCli,
};
