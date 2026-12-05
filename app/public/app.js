(() => {
  const state = {
    kb: null,
    testCases: [],
    selected: new Set(),
  };

  const els = {
    statSebab: document.getElementById('statSebabCount'),
    statRules: document.getElementById('statRulesCount'),
    statRecs: document.getElementById('statRecsCount'),
    sebabGroups: document.getElementById('sebabGroups'),
    selectedCounter: document.getElementById('selectedCounter'),
    selectedChips: document.getElementById('selectedChips'),
    btnSubmit: document.getElementById('btnSubmitSebab'),
    btnClear: document.getElementById('btnClearSebab'),
    quickPresetsWrap: document.getElementById('quickPresetsWrap'),
    statusBadge: document.getElementById('resultStatusBadge'),
    recStack: document.getElementById('recommendationStack'),
    traceCount: document.getElementById('traceSummaryCount'),
    selectedFactsChips: document.getElementById('selectedFactsChips'),
    derivedFactsChips: document.getElementById('derivedFactsChips'),
    unusedSebabChips: document.getElementById('unusedSebabChips'),
    firedRulesList: document.getElementById('firedRulesList'),
    allCategoriesPanel: document.getElementById('allCategoriesPanel'),
    allCategoriesTitle: document.getElementById('allCategoriesTitle'),
    allCategoriesGrid: document.getElementById('allCategoriesGrid'),
    btnAllCategories: document.getElementById('btnAllCategories'),
    btnCloseCategories: document.getElementById('btnCloseCategories'),
    btnRunAllScenarios: document.getElementById('btnRunAllScenarios'),
    allScenariosBanner: document.getElementById('allScenariosBanner'),
    btnMobileMenu: document.getElementById('btnMobileMenu'),
    mobileDrawer: document.getElementById('mobileDrawer'),
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildLabelMap(kb) {
    const map = new Map();
    kb.sebab.forEach((s) => map.set(s.id, s.label));
    kb.facts.forEach((f) => map.set(f.id, f.label));
    Object.values(kb.recommendations).forEach((r) => map.set(r.id, r.title));
    return map;
  }

  function renderStats() {
    if (!state.kb) return;
    els.statSebab.textContent = `${state.kb.sebab.length} Preferensi`;
    els.statRules.textContent = `${state.kb.rules.length} Panduan`;
    const recCount = Object.keys(state.kb.recommendations).length;
    els.statRecs.textContent = `${recCount} Kategori`;
    els.allCategoriesTitle.textContent = `${recCount} Kategori Wisata Indonesia`;
  }

  function renderGroups() {
    if (!state.kb) return;
    els.sebabGroups.innerHTML = state.kb.groups
      .map((group, idx) => {
        const items = state.kb.sebab.filter((s) => s.group === group.key);
        const modeText = group.exclusive ? 'Pilih satu' : 'Boleh lebih dari satu';
        const reqText = group.required ? 'Wajib' : 'Opsional';
        const optionsHtml = items
          .map(
            (s) => `
            <label class="sebab-option" data-sebab-id="${escapeHtml(s.id)}">
              <input type="checkbox" value="${escapeHtml(s.id)}" data-group="${escapeHtml(group.key)}" />
              <span class="sebab-label">${escapeHtml(s.label)}</span>
            </label>
          `
          )
          .join('');

        return `
          <details class="group-card" ${idx < 4 ? 'open' : ''}>
            <summary class="group-summary">
              <span class="group-title-wrap">
                <strong>${escapeHtml(group.label)}</strong>
                <small>${escapeHtml(reqText)} &middot; ${escapeHtml(modeText)}</small>
              </span>
              <span class="group-meta">
                <span class="group-badge" data-badge-group="${escapeHtml(group.key)}">0/${items.length}</span>
              </span>
            </summary>
            <div class="group-body">${optionsHtml}</div>
          </details>
        `;
      })
      .join('');
  }

  function syncSelectionUI() {
    if (!state.kb) return;
    const labels = buildLabelMap(state.kb);

    // Sinkronkan kotak centang & gaya baris
    els.sebabGroups.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      const checked = state.selected.has(cb.value);
      cb.checked = checked;
      cb.closest('.sebab-option')?.classList.toggle('is-checked', checked);
    });

    // Hitungan per kelompok
    for (const group of state.kb.groups) {
      const items = state.kb.sebab.filter((s) => s.group === group.key);
      const count = items.filter((s) => state.selected.has(s.id)).length;
      const badge = els.sebabGroups.querySelector(`[data-badge-group="${group.key}"]`);
      if (badge) {
        badge.textContent = `${count}/${items.length}`;
        badge.classList.toggle('has-selection', count > 0);
      }
    }

    // Ringkasan sticky
    const ordered = state.kb.sebab.filter((s) => state.selected.has(s.id)).map((s) => s.id);
    els.selectedCounter.textContent = `${ordered.length} preferensi dipilih`;
    if (ordered.length === 0) {
      els.selectedChips.innerHTML = '<span class="muted">Belum ada preferensi yang dipilih.</span>';
    } else {
      els.selectedChips.innerHTML = ordered
        .map((id) => `<span class="fact-chip">${escapeHtml(labels.get(id) || id)}</span>`)
        .join('');
    }
  }

  function renderResult(result) {
    const labels = buildLabelMap(state.kb);
    els.statusBadge.classList.remove('is-insufficient', 'is-conflict');

    if (result.status === 'ok') {
      els.statusBadge.textContent = `${result.recommendations.length} Rekomendasi Ditemukan`;
      els.recStack.innerHTML = result.recommendations
        .map((rec) => {
          const destHtml = rec.destinations.map((d) => `<li>${escapeHtml(d)}</li>`).join('');
          const supportHtml = rec.supportingSebab
            .map((id) => `<span class="fact-chip">${escapeHtml(labels.get(id) || id)}</span>`)
            .join('');

          return `
            <article class="panel-card recommendation-card">
              <h3>${escapeHtml(rec.title)}</h3>
              <p class="rec-desc">${escapeHtml(rec.description)}</p>
              <div class="rec-details">
                <div class="detail-box">
                  <strong>Berdasarkan Pilihanmu</strong>
                  <div class="chips-wrap">${supportHtml}</div>
                </div>
                <div class="detail-box">
                  <strong>Saran Akomodasi</strong>
                  <span>${escapeHtml(rec.accommodation)}</span>
                </div>
                <div class="detail-box">
                  <strong>Saran Transportasi</strong>
                  <span>${escapeHtml(rec.transport)}</span>
                </div>
                <div class="detail-box">
                  <strong>Contoh Destinasi Indonesia</strong>
                  <ul>${destHtml}</ul>
                </div>
              </div>
            </article>
          `;
        })
        .join('');
    } else if (result.status === 'insufficient') {
      els.statusBadge.textContent = 'Informasi Belum Cukup';
      els.statusBadge.classList.add('is-insufficient');
      const msg = state.kb.messages.insufficient;
      const missingHtml = result.missingGroups
        .map((g) => `<li><strong>${escapeHtml(g.label)}:</strong> ${escapeHtml(g.hint)}</li>`)
        .join('');
      els.recStack.innerHTML = `
        <article class="panel-card">
          <div class="notice-box notice-insufficient">
            <h3>${escapeHtml(msg.title)}</h3>
            <p>${escapeHtml(msg.body)}</p>
            ${missingHtml ? `<ul>${missingHtml}</ul>` : ''}
          </div>
        </article>
      `;
    } else {
      els.statusBadge.textContent = 'Pilihan Bertentangan';
      els.statusBadge.classList.add('is-conflict');
      const msg = state.kb.messages.conflict;
      const listHtml = result.conflicts
        .map((c) => `<li>${escapeHtml(c.message)}</li>`)
        .join('');
      els.recStack.innerHTML = `
        <article class="panel-card">
          <div class="notice-box notice-conflict">
            <h3>${escapeHtml(msg.title)}</h3>
            <p>${escapeHtml(msg.body)}</p>
            <ul>${listHtml}</ul>
          </div>
        </article>
      `;
    }

    // Dasar rekomendasi dalam bahasa natural
    els.traceCount.textContent = `${result.firedRules.length} pertimbangan cocok`;
    const selHtml = result.selected
      .map((id) => `<span class="fact-chip">${escapeHtml(labels.get(id) || id)}</span>`)
      .join('');
    els.selectedFactsChips.innerHTML = `
      <span class="chip-group-title">Pilihanmu</span>
      <div class="chips-wrap">${selHtml || '<span class="muted">Kosong</span>'}</div>
    `;

    const derivedHtml = result.derivedFacts
      .map((d) => `<span class="fact-chip derived">${escapeHtml(labels.get(d.id) || d.id)}</span>`)
      .join('');
    els.derivedFactsChips.innerHTML = `
      <span class="chip-group-title">Kesimpulan Sementara</span>
      <div class="chips-wrap">${derivedHtml || '<span class="muted">Belum ada</span>'}</div>
    `;

    const unusedHtml = result.unusedSebab
      .map((id) => `<span class="fact-chip unused">${escapeHtml(labels.get(id) || id)}</span>`)
      .join('');
    els.unusedSebabChips.innerHTML = `
      <span class="chip-group-title">Preferensi Tambahan</span>
      <div class="chips-wrap">${unusedHtml || '<span class="muted">Semua preferensi dipertimbangkan</span>'}</div>
    `;

    if (result.firedRules.length === 0) {
      els.firedRulesList.innerHTML = '<p class="muted">Belum ada pertimbangan yang terbentuk.</p>';
      return;
    }

    const byIter = new Map();
    for (const rule of result.firedRules) {
      if (!byIter.has(rule.iteration)) byIter.set(rule.iteration, []);
      byIter.get(rule.iteration).push(rule);
    }

    els.firedRulesList.innerHTML = [...byIter.entries()]
      .map(([iter, rules]) => {
        const steps = rules
          .map((r) => {
            const condLabels = r.if.map((id) => labels.get(id) || id).join(' + ');
            const outLabel = labels.get(r.produces.id) || r.produces.id;
            return `
            <div class="rule-step">
              <div><strong>${escapeHtml(r.ruleName)}</strong></div>
              <div class="muted">${escapeHtml(condLabels)} &rarr; ${escapeHtml(outLabel)}</div>
            </div>
          `;
          })
          .join('');
        return `
          <div class="iteration-block">
            <div class="iteration-title">Langkah ${escapeHtml(iter)}</div>
            ${steps}
          </div>
        `;
      })
      .join('');
  }

  async function evaluateSebab(sebabIds) {
    if (window.GoTripEngine && typeof window.GoTripEngine.runForwardChaining === 'function') {
      return window.GoTripEngine.runForwardChaining(sebabIds, state.kb);
    }
    const res = await fetch('/api/infer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sebab: sebabIds }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal menelusuri rekomendasi.');
    return data;
  }

  async function runInference(sebabIds, shouldScroll = false) {
    const data = await evaluateSebab(sebabIds);
    renderResult(data);
    if (shouldScroll) {
      document.getElementById('hasil').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function applyPreset(ids) {
    state.selected = new Set(ids);
    syncSelectionUI();
    runInference([...state.selected], true);
  }

  function renderAllCategories() {
    els.allCategoriesGrid.innerHTML = Object.values(state.kb.recommendations)
      .map(
        (rec) => `
        <div class="cat-mini-card">
          <strong>${escapeHtml(rec.title)}</strong>
          <p>${escapeHtml(rec.description)}</p>
        </div>
      `
      )
      .join('');
  }

  function renderQuickPresets() {
    els.quickPresetsWrap.innerHTML = state.testCases
      .map(
        (tc, i) =>
          `<button type="button" class="tc-btn" data-tc-id="${escapeHtml(tc.id)}" title="${escapeHtml(tc.name)}">Contoh ${i + 1}</button>`
      )
      .join('');
  }

  function bindEvents() {
    els.sebabGroups.addEventListener('change', (e) => {
      const cb = e.target;
      if (!(cb instanceof HTMLInputElement) || cb.type !== 'checkbox') return;
      const groupKey = cb.getAttribute('data-group');
      const group = state.kb.groups.find((g) => g.key === groupKey);

      if (cb.checked) {
        if (group && group.exclusive) {
          state.kb.sebab
            .filter((s) => s.group === groupKey && s.id !== cb.value)
            .forEach((s) => state.selected.delete(s.id));
        }
        state.selected.add(cb.value);
      } else {
        state.selected.delete(cb.value);
      }
      syncSelectionUI();
    });

    els.btnSubmit.addEventListener('click', () => runInference([...state.selected], true));

    els.btnClear.addEventListener('click', () => {
      state.selected.clear();
      syncSelectionUI();
      runInference([], false);
    });

    els.quickPresetsWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tc-id]');
      if (!btn) return;
      const tc = state.testCases.find((item) => item.id === btn.getAttribute('data-tc-id'));
      if (tc) applyPreset(tc.sebab);
    });

    document.querySelectorAll('[data-sebab]').forEach((btn) => {
      btn.addEventListener('click', () => applyPreset(JSON.parse(btn.getAttribute('data-sebab'))));
    });

    els.btnAllCategories.addEventListener('click', () => {
      els.allCategoriesPanel.classList.toggle('hidden');
      if (!els.allCategoriesPanel.classList.contains('hidden')) {
        els.allCategoriesPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });

    els.btnCloseCategories.addEventListener('click', () => els.allCategoriesPanel.classList.add('hidden'));

    els.btnRunAllScenarios.addEventListener('click', async () => {
      let passed = 0;
      for (const tc of state.testCases) {
        const actual = await evaluateSebab(tc.sebab);
        const recIds = actual.recommendations.map((r) => r.id);
        const ruleIds = actual.firedRules.map((r) => r.ruleId);
        if (
          actual.status === tc.expected.status &&
          JSON.stringify(recIds) === JSON.stringify(tc.expected.recommendationIds) &&
          JSON.stringify(ruleIds) === JSON.stringify(tc.expected.firedRuleIds)
        ) {
          passed += 1;
        }
      }
      els.allScenariosBanner.classList.remove('hidden');
      els.allScenariosBanner.textContent = `Semua ${passed}/${state.testCases.length} contoh paket perjalanan siap digunakan.`;
    });

    els.btnMobileMenu.addEventListener('click', () => els.mobileDrawer.classList.toggle('hidden'));
  }

  async function init() {
    const isStaticMode = Boolean(window.GoTripEngine);
    const [kbRes, tcRes] = await Promise.all([
      fetch(isStaticMode ? 'data/rules.json' : '/api/knowledge-base'),
      fetch(isStaticMode ? 'data/test_cases.json' : '/api/test-cases'),
    ]);
    state.kb = await kbRes.json();
    state.testCases = await tcRes.json();

    renderStats();
    renderGroups();
    renderAllCategories();
    renderQuickPresets();
    bindEvents();

    // Contoh awal saat halaman dibuka: TC01
    if (state.testCases[0]) {
      state.selected = new Set(state.testCases[0].sebab);
      syncSelectionUI();
      await runInference([...state.selected], false);
    }
  }

  init().catch((err) => {
    els.recStack.innerHTML = `<article class="panel-card"><div class="notice-box notice-conflict"><h3>Gagal Memuat</h3><p>${escapeHtml(err.message)}</p></div></article>`;
  });
})();
