import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { cvss31, band, DELIVERY_B, COMPANIES } from '../gen-pairs-1130.mjs';
import { answer, deps } from '../api/delivery-check.js';

const load = f => readFileSync(new URL(`../pairs/${f}`, import.meta.url), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const NEW = ['vulnerability_triage.jsonl', 'task_execution_quality.jsonl', 'travel_disruption_1130.jsonl'];

test('every pairs file is valid: prompt, chosen and rejected only, all different, no repeated prompts', () => {
  for (const f of readdirSync(new URL('../pairs/', import.meta.url)).filter(f => f.endsWith('.jsonl'))) {
    const rows = load(f);
    const seen = new Set();
    for (const r of rows) {
      assert.deepEqual(Object.keys(r).sort(), ['chosen', 'prompt', 'rejected'], f);
      for (const k of ['prompt', 'chosen', 'rejected']) assert.ok(typeof r[k] === 'string' && r[k].length > 20, `${f}: ${k} too short`);
      assert.notEqual(r.chosen, r.rejected, f);
      assert.ok(!seen.has(r.prompt), `${f}: repeated prompt`);
      seen.add(r.prompt);
    }
  }
});

test('new files have at least 12 pairs each', () => {
  for (const f of NEW) assert.ok(load(f).length >= 12, f);
});

test('CVSS v3.1 calculator matches published reference scores', () => {
  assert.equal(cvss31('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H'), 10.0); // Log4Shell
  assert.equal(cvss31('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'), 9.8);
  assert.equal(cvss31('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N'), 7.5); // Heartbleed
  assert.equal(cvss31('CVSS:3.1/AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H'), 7.8);
  assert.equal(cvss31('CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N'), 6.1);
  assert.equal(cvss31('CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H'), 8.1);
  assert.equal(cvss31('CVSS:3.1/AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:H/A:H'), 7.2);
  assert.equal(cvss31('CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:N/A:N'), 4.3);
  assert.equal(band(0), 'None'); assert.equal(band(3.9), 'Low'); assert.equal(band(4.0), 'Medium');
  assert.equal(band(7.0), 'High'); assert.equal(band(9.0), 'Critical');
});

test('every vulnerability pair states the score each vector gives, and ranks differently from the rejected answer', () => {
  for (const r of load('vulnerability_triage.jsonl')) {
    const found = [...r.prompt.matchAll(/([A-D]): [^:]+?, CVSS v3\.1 vector (CVSS:3\.1\/[A-Z:\/]+[A-Z])/g)];
    for (const [, letter, v] of found) {
      const s = cvss31(v);
      assert.match(r.chosen, new RegExp(`${letter}, [^:]+: ${s.toFixed(1).replace('.', '\\.')} \\(${band(s)}\\)`), v);
    }
    const order = t => t.match(/^Fix order: ([A-D](?:, [A-D])*)/)[1];
    assert.notEqual(order(r.chosen), order(r.rejected));
  }
});

test('every delivery pair agrees with our live checker (api/delivery-check.js)', async () => {
  const rec = { type: 'lei-records', id: 'W38RGI023J3WT1HWRP32', attributes: { lei: 'W38RGI023J3WT1HWRP32', entity: {
    legalName: { name: 'Siemens Aktiengesellschaft' }, registeredAs: 'HRB 6684', jurisdiction: 'DE', status: 'ACTIVE',
    legalAddress: { addressLines: ['Werner-von-Siemens-Str. 1'], city: 'München', postalCode: '80333', country: 'DE' },
    headquartersAddress: { addressLines: ['Werner-von-Siemens-Str. 1'], city: 'München', postalCode: '80333', country: 'DE' } } } };
  deps.fetch = async url => (url.includes('filter[entity.legalName]') ? { ok: true, status: 200, json: async () => ({ data: [rec] }) }
    : url.includes('lei-records/W38RGI023J3WT1HWRP32') ? { ok: true, status: 200, json: async () => ({ data: rec }) }
    : { ok: false, status: 404, json: async () => ({}) });
  for (const r of load('task_execution_quality.jsonl')) {
    const task = JSON.parse(r.prompt.match(/Order: (\{.*?\})\. Delivered/)[1]);
    const report = r.prompt.match(/Delivered report:\n([\s\S]*?)\nThe GLEIF register/)[1];
    const a = await answer({ task, result: report });
    const [, verdict, score] = r.chosen.match(/^(\w+) \(score ([\d.]+)\)/);
    assert.equal(a.verdict, verdict, report);
    assert.equal(a.score, Number(score), report);
    assert.ok(!r.rejected.startsWith(a.verdict + ' '), `rejected answer gives the right verdict: ${report}`);
  }
});

test('second delivery set: every verdict agrees with our live checker, one company per pair', async () => {
  const recs = Object.values(COMPANIES).map(c => ({ type: 'lei-records', id: c.lei, attributes: { lei: c.lei, entity: {
    legalName: { name: c.name }, registeredAs: c.reg, jurisdiction: c.jur, status: 'ACTIVE',
    legalAddress: { addressLines: [], country: c.jur.slice(0, 2) }, headquartersAddress: { addressLines: [], country: c.jur.slice(0, 2) } } } }));
  deps.fetch = async url => {
    const byLei = recs.find(r => url.includes('lei-records/' + r.id));
    if (byLei) return { ok: true, status: 200, json: async () => ({ data: byLei }) };
    if (url.includes('filter[entity.legalName]')) return { ok: true, status: 200, json: async () => ({ data: recs }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const rows = load('task_quality_set2_1130.jsonl');
  assert.equal(rows.length, DELIVERY_B.length);
  assert.equal(new Set(DELIVERY_B.map(d => d.co)).size, DELIVERY_B.length);
  for (const [i, d] of DELIVERY_B.entries()) {
    const a = await answer({ task: d.order, result: d.report });
    assert.equal(a.verdict, d.verdict, d.co);
    assert.equal(a.score, d.score, d.co);
    assert.ok(rows[i].chosen.startsWith(`${d.verdict} (score ${d.score})`), d.co);
    assert.ok(!rows[i].rejected.startsWith(d.verdict + ' '), d.co);
  }
});
