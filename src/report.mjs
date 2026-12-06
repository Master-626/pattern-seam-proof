const columns = ['probe', 'label', 'finding', 'review', 'reason', 'metrics_json', 'source_id', 'audit_id'];

function cell(value) {
  let text = String(value ?? '');
  // Keep spreadsheet applications from interpreting imported text as a formula.
  if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

/** Spreadsheet handoff for every probe still requiring review, in report order. */
export function openProbesCsv(report) {
  const rows = [columns];
  for (const row of report.rows) {
    if (row.status === 'signed') continue;
    rows.push([
      row.id, row.label, row.finding, row.status, row.reason,
      JSON.stringify(row.metrics), report.sourceId, report.auditId
    ]);
  }
  return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n');
}
