import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {analyze} from '../src/engine.mjs';
import {openProbesCsv} from '../src/report.mjs';

const header = ['probe', 'label', 'finding', 'review', 'reason', 'metrics_json', 'source_id', 'audit_id'];

// Read quoted fields as a spreadsheet would, including embedded commas/newlines.
function readCsv(csv) {
  assert.equal(csv[0], '\uFEFF');
  const rows = [], row = [];
  let value = '', quoted = false;
  for (let i = 1; i < csv.length; i++) {
    const ch = csv[i];
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (csv[i + 1] === '"') { value += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(value); value = ''; }
    else if (ch === '\r' && csv[i + 1] === '\n') {
      rows.push([...row, value]); row.length = 0; value = ''; i++;
    } else value += ch;
  }
  assert.equal(quoted, false, 'all quoted fields are closed');
  rows.push([...row, value]);
  return rows;
}

const row = (id, status, patch = {}) => ({
  id, label: id, finding: 'matches', status, reason: 'Registered ink matches.',
  metrics: {combined: {missing: 0}, required: []}, ...patch
});

test('open-probe CSV preserves column/row order, Unicode, quoted text and complete metrics', () => {
  const report = {
    sourceId: 'source-123', auditId: 'audit-456', rows: [
      row('done', 'signed'),
      row('edge', 'flagged', {
        label: '口袋, "左边"', reason: 'Inspect the fold\nthen the notch.',
        metrics: {combined: {missing: 0}, required: [{tileId: 'A1', missing: 44, uncovered: 0}]}
      }),
      ...['unsigned', 'open', 'stale', 'blocked'].map(status => row(status, status))
    ]
  };
  const before = structuredClone(report), csv = openProbesCsv(report);
  assert.ok(csv.startsWith('\uFEFF"probe","label","finding","review","reason","metrics_json","source_id","audit_id"\r\n'));
  assert.ok(csv.includes('"口袋, ""左边"""'));
  const parsed = readCsv(csv);
  assert.deepEqual(parsed[0], header);
  assert.deepEqual(parsed.slice(1).map(fields => fields[0]), ['edge', 'unsigned', 'open', 'stale', 'blocked']);
  assert.deepEqual(parsed[1].slice(0, 5), ['edge', '口袋, "左边"', 'matches', 'flagged', 'Inspect the fold\nthen the notch.']);
  assert.deepEqual(JSON.parse(parsed[1][5]), report.rows[1].metrics);
  for (const fields of parsed.slice(1)) assert.deepEqual(fields.slice(6), ['source-123', 'audit-456']);
  assert.deepEqual(report, before, 'export must not alter report evidence');
});

test('spreadsheet formula-shaped fields retain the existing apostrophe protection', () => {
  const guarded = ['=1+1', ' +SUM(1,2)', '-2', '@command', '\ttab', '\rcarriage', '\nnewline'];
  const safe = ['Ordinary text', 'Pocket - left', '中文备注'];
  const report = {
    sourceId: 'source', auditId: 'audit',
    rows: [...guarded, ...safe].map((label, i) => row(String(i), 'open', {label, reason: label}))
  };
  const parsed = readCsv(openProbesCsv(report)).slice(1);
  assert.deepEqual(parsed.map(fields => fields[1]), [...guarded.map(text => "'" + text), ...safe]);
  assert.deepEqual(parsed.map(fields => fields[4]), [...guarded.map(text => "'" + text), ...safe]);
});

test('all-signed reports produce a header-only CSV', () => {
  const csv = openProbesCsv({sourceId: 'source', auditId: 'audit', rows: [row('done', 'signed')]});
  assert.deepEqual(readCsv(csv), [header]);
  assert.equal(csv.includes('\r\n'), false);
});

test('real overlap defects remain in CSV even when combined ink is intact', () => {
  const c = JSON.parse(readFileSync(new URL('../examples/case.json', import.meta.url), 'utf8'));
  const initial = analyze(c);
  c.reviews = [{id: 'fold-join', sourceId: initial.sourceId, decision: 'sign', reviewer: 'QA', note: 'Both required fold windows checked.'}];
  const report = analyze(c), records = readCsv(openProbesCsv(report)).slice(1);
  assert.equal(report.counts.signed, 1);
  assert.equal(records.some(fields => fields[0] === 'fold-join'), false);
  const overlap = records.find(fields => fields[0] === 'overlap-dart');
  assert.equal(overlap[2], 'different');
  const metrics = JSON.parse(overlap[5]);
  assert.equal(metrics.combined.missing, 0);
  assert.equal(metrics.required.find(part => part.tileId === 'A1').missing, 44);
  assert.deepEqual(metrics, report.rows.find(probe => probe.id === 'overlap-dart').metrics);
});
