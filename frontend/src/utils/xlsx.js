function rowsFromData(data, columns) {
  return [
    columns.map((c) => c.label),
    ...data.map((row) =>
      columns.map((col) => (col.value ? col.value(row) : row[col.key]))
    ),
  ];
}

function sanitizeSheetName(name, used) {
  let base = String(name).replace(/[[\]:*?/\\]/g, ' ').trim() || 'Hoja';
  base = base.slice(0, 31);
  let candidate = base;
  let i = 2;
  while (used.has(candidate)) {
    const suffix = ` (${i})`;
    candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    i += 1;
  }
  used.add(candidate);
  return candidate;
}

export async function exportExcel(sheets, filename) {
  const mod = await import('exceljs');
  const ExcelJS = mod.default ?? mod;
  const Workbook = ExcelJS.Workbook ?? mod.Workbook;
  const wb = new Workbook();
  const usedNames = new Set();

  for (const [name, { columns, data }] of Object.entries(sheets)) {
    const ws = wb.addWorksheet(sanitizeSheetName(name, usedNames));
    const rows = rowsFromData(data ?? [], columns);
    for (const row of rows) {
      ws.addRow(row.map((value) => (value === undefined ? null : value)));
    }
    columns.forEach((col, i) => {
      ws.getColumn(i + 1).width = col.width ?? 18;
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
