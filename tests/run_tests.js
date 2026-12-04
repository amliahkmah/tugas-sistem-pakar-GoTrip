const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { loadKnowledgeBase, runForwardChaining } = require('../engine/inference_engine');

require('./knowledge_base.test');
require('./engine.test');
require('./coverage.test');
require('./cli.test');
require('./server.test');
require('./wording.test');

function runScenarioTests() {
  const kb = loadKnowledgeBase();
  const casesPath = path.join(__dirname, 'test_cases.json');
  const testCases = JSON.parse(fs.readFileSync(casesPath, 'utf8'));

  console.log(`\nMenjalankan ${testCases.length} skenario uji GoTrip...\n`);

  let passed = 0;

  for (const tc of testCases) {
    const result = runForwardChaining(tc.sebab, kb);
    const actualRecIds = result.recommendations.map((r) => r.id);
    const actualRuleIds = result.firedRules.map((r) => r.ruleId);

    assert.equal(result.status, tc.expected.status, `[${tc.id}] status tidak sesuai`);
    assert.deepEqual(actualRecIds, tc.expected.recommendationIds, `[${tc.id}] recommendationIds tidak sesuai`);
    assert.deepEqual(actualRuleIds, tc.expected.firedRuleIds, `[${tc.id}] firedRuleIds tidak sesuai`);

    if (tc.expected.missingGroupKeys) {
      assert.deepEqual(
        result.missingGroups.map((g) => g.key),
        tc.expected.missingGroupKeys,
        `[${tc.id}] missingGroups tidak sesuai`
      );
    }

    passed += 1;
    const outputLabel =
      actualRecIds.length > 0
        ? result.recommendations.map((r) => r.title).join(' + ')
        : `Status: ${result.status}`;
    console.log(`PASS [${tc.id}] ${tc.name} => ${outputLabel}`);
  }

  console.log(`\nRingkasan Skenario Uji: ${passed}/${testCases.length} PASS`);
}

runScenarioTests();
