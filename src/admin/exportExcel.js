// Builds the Reports page as a real Excel (.xlsx) workbook and downloads it.
// ExcelJS is loaded only when the button is clicked, so the admin panel stays fast.
import { store } from '../storeData.js';

const MONEY = '"₹"#,##0.00';
const PCT = '0.0"%"';
const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
const TOTAL_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F4F1' } };

// 'YYYY-MM-DD' -> Date for Excel (a real date cell, not text).
// ExcelJS writes dates in UTC, so use UTC midnight; local midnight in India would show the previous day.
const toDate = (s) => (s ? new Date(`${s}T00:00:00Z`) : null);
const pct = (part, whole) => (whole ? Math.round((part / whole) * 10000) / 100 : 0);

function fmtStock(units, packSize = 1, packUnit = 'Pack', unitName = 'Unit') {
  if (!packSize || packSize <= 1) return `${units} ${packUnit}`;
  const packs = Math.floor(units / packSize);
  const loose = units % packSize;
  return [packs && `${packs} ${packUnit}`, (loose || !packs) && `${loose} ${unitName}`].filter(Boolean).join(' + ');
}

/**
 * Adds a sheet with a title block, a styled header, data rows and an optional total row.
 * columns: [{ header, key, width, fmt: 'money' | 'pct' | 'date' | 'int' }]
 */
function addTable(wb, name, title, subtitle, columns, rows, total) {
  const ws = wb.addWorksheet(name.slice(0, 31), { views: [{ state: 'frozen', ySplit: 4 }] });
  ws.columns = columns.map((c) => ({ key: c.key, width: c.width || 14 }));

  ws.getCell('A1').value = title;
  ws.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF0F766E' } };
  ws.getCell('A2').value = subtitle;
  ws.getCell('A2').font = { italic: true, color: { argb: 'FF5B7271' } };

  const header = ws.getRow(4);
  columns.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = HEADER_FILL;
    cell.alignment = { vertical: 'middle', horizontal: c.fmt && c.fmt !== 'date' ? 'right' : 'left' };
  });
  header.height = 20;

  rows.forEach((r) => ws.addRow(r));
  if (total) {
    const row = ws.addRow(total);
    row.font = { bold: true };
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.fill = TOTAL_FILL;
      cell.border = { top: { style: 'thin', color: { argb: 'FF0F766E' } } };
    });
  }

  columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    if (c.fmt === 'money') col.numFmt = MONEY;
    if (c.fmt === 'pct') col.numFmt = PCT;
    if (c.fmt === 'date') col.numFmt = 'dd-mmm-yyyy';
    if (c.fmt === 'int') col.numFmt = '0';
  });
  // Re-apply header alignment (column formats don't affect text, but keep header text left/right)
  if (rows.length) ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: columns.length } };
  return ws;
}

function addSummary(wb, title, subtitle, items) {
  const ws = wb.addWorksheet('Summary');
  ws.columns = [{ width: 34 }, { width: 22 }];
  ws.getCell('A1').value = store.name;
  ws.getCell('A1').font = { bold: true, size: 16, color: { argb: 'FF0F766E' } };
  ws.getCell('A2').value = store.contact.address;
  ws.getCell('A3').value = title;
  ws.getCell('A3').font = { bold: true, size: 13 };
  ws.getCell('A4').value = subtitle;
  ws.getCell('A4').font = { italic: true, color: { argb: 'FF5B7271' } };
  let r = 6;
  for (const [label, value, fmt] of items) {
    ws.getCell(`A${r}`).value = label;
    ws.getCell(`A${r}`).font = { color: { argb: 'FF5B7271' } };
    const cell = ws.getCell(`B${r}`);
    cell.value = value;
    cell.font = { bold: true };
    if (fmt === 'money') cell.numFmt = MONEY;
    if (fmt === 'pct') cell.numFmt = PCT;
    r += 1;
  }
  ws.getCell(`A${r + 1}`).value = `Generated on ${new Date().toLocaleString('en-IN')}`;
  ws.getCell(`A${r + 1}`).font = { italic: true, size: 9, color: { argb: 'FF999999' } };
}

async function download(wb, fileName) {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function newWorkbook() {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = store.name;
  wb.created = new Date();
  return wb;
}

const safe = (s) => s.replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
const PERIOD_NAME = { day: 'Daily', week: 'Weekly', month: 'Monthly', year: 'Yearly' };
const PERIOD_COL = { day: 'Date', week: 'Week starting', month: 'Month', year: 'Year' };

// Period cell: real dates for day/week, text for month/year
const periodCell = (period, key, longLabel) => (period === 'day' || period === 'week' ? toDate(key) : longLabel(period, key));

/* ---------------- Sales ---------------- */
export async function exportSalesReport(data, longLabel) {
  const wb = await newWorkbook();
  const t = data.totals;
  const rangeText = `${data.from} to ${data.to} · ${PERIOD_NAME[data.period]}`;
  const periodFmt = data.period === 'day' || data.period === 'week' ? 'date' : undefined;

  addSummary(wb, 'Sales report', rangeText, [
    ['Total sales', t.amount, 'money'],
    ['Bills', t.bills],
    ['Average bill', t.avg_bill, 'money'],
    ['Gross profit', t.profit, 'money'],
    ['Profit margin', t.margin_pct ?? 0, 'pct'],
    ['Sales with a purchase rate (profit coverage)', t.profit_coverage_pct, 'pct'],
    ['GST included', t.gst, 'money'],
    ['Discount given', t.discount, 'money'],
  ]);

  addTable(
    wb,
    `Sales ${PERIOD_NAME[data.period]}`,
    `Sales by ${data.period}`,
    rangeText,
    [
      { header: PERIOD_COL[data.period], key: 'p', width: 18, fmt: periodFmt },
      { header: 'Bills', key: 'bills', width: 10, fmt: 'int' },
      { header: 'Sales', key: 'amount', width: 16, fmt: 'money' },
      { header: 'Gross profit', key: 'profit', width: 16, fmt: 'money' },
      { header: 'GST included', key: 'gst', width: 16, fmt: 'money' },
      { header: 'Discount', key: 'discount', width: 14, fmt: 'money' },
    ],
    data.buckets.map((b) => ({ ...b, p: periodCell(data.period, b.key, longLabel) })),
    { p: 'Total', bills: t.bills, amount: t.amount, profit: t.profit, gst: t.gst, discount: t.discount }
  );

  addTable(
    wb,
    'Top medicines',
    'Top selling medicines',
    rangeText,
    [
      { header: 'Medicine', key: 'name', width: 34 },
      { header: 'Quantity', key: 'qty', width: 22 },
      { header: 'Units sold', key: 'units', width: 12, fmt: 'int' },
      { header: 'Bills', key: 'bills', width: 10, fmt: 'int' },
      { header: 'Amount', key: 'amount', width: 16, fmt: 'money' },
    ],
    data.top_medicines.map((m) => ({
      ...m,
      qty: fmtStock(m.units, m.pack_size || 1, m.pack_unit || 'Pack', m.unit_name || 'Unit'),
    }))
  );

  addTable(
    wb,
    'Payment modes',
    'Payment modes',
    rangeText,
    [
      { header: 'Mode', key: 'mode', width: 16 },
      { header: 'Bills', key: 'bills', width: 10, fmt: 'int' },
      { header: 'Amount', key: 'amount', width: 16, fmt: 'money' },
      { header: 'Share', key: 'share', width: 10, fmt: 'pct' },
    ],
    data.by_payment.map((p) => ({ ...p, share: pct(p.amount, t.amount) })),
    { mode: 'Total', bills: t.bills, amount: t.amount, share: 100 }
  );

  await download(wb, `${safe(store.name)}_Sales_${PERIOD_NAME[data.period]}_${data.from}_to_${data.to}.xlsx`);
}

/* ---------------- Purchases ---------------- */
export async function exportPurchaseReport(data, longLabel, stockistName) {
  const wb = await newWorkbook();
  const t = data.totals;
  const rangeText = `${data.from} to ${data.to} · ${PERIOD_NAME[data.period]}${stockistName ? ` · ${stockistName}` : ' · All stockists'}`;
  const periodFmt = data.period === 'day' || data.period === 'week' ? 'date' : undefined;

  addSummary(wb, 'Purchase report', rangeText, [
    ['Purchase cost', t.cost, 'money'],
    ['Stock entries (batches)', t.entries],
    ['MRP value of stock bought', t.mrp_value, 'money'],
    ['Stockists', t.stockists],
    ['Entries without a purchase rate (not in cost)', t.no_rate],
  ]);

  addTable(
    wb,
    `Purchases ${PERIOD_NAME[data.period]}`,
    `Purchases by ${data.period}`,
    rangeText,
    [
      { header: PERIOD_COL[data.period], key: 'p', width: 18, fmt: periodFmt },
      { header: 'Entries', key: 'entries', width: 10, fmt: 'int' },
      { header: 'Cost', key: 'cost', width: 16, fmt: 'money' },
      { header: 'MRP value', key: 'mrp_value', width: 16, fmt: 'money' },
    ],
    data.buckets.map((b) => ({ ...b, p: periodCell(data.period, b.key, longLabel) })),
    { p: 'Total', entries: t.entries, cost: t.cost, mrp_value: t.mrp_value }
  );

  addTable(
    wb,
    'By stockist',
    'Purchases by stockist',
    rangeText,
    [
      { header: 'Stockist', key: 'name', width: 32 },
      { header: 'Entries', key: 'entries', width: 10, fmt: 'int' },
      { header: 'Medicines', key: 'medicines', width: 11, fmt: 'int' },
      { header: 'Invoices', key: 'invoices', width: 10, fmt: 'int' },
      { header: 'Cost', key: 'cost', width: 16, fmt: 'money' },
      { header: 'Share', key: 'share', width: 10, fmt: 'pct' },
      { header: 'MRP value', key: 'mrp_value', width: 16, fmt: 'money' },
      { header: 'Last purchase', key: 'last', width: 15, fmt: 'date' },
    ],
    data.by_stockist.map((s) => ({ ...s, share: pct(s.cost, t.cost), last: toDate(s.last_date) })),
    { name: 'Total', entries: t.entries, cost: t.cost, share: 100, mrp_value: t.mrp_value }
  );

  addTable(
    wb,
    'Purchase register',
    'Purchase register',
    rangeText,
    [
      { header: 'Date', key: 'date', width: 13, fmt: 'date' },
      { header: 'Stockist', key: 'stockist_name', width: 28 },
      { header: 'Invoice no.', key: 'invoice_no', width: 14 },
      { header: 'Medicine', key: 'medicine_name', width: 32 },
      { header: 'Batch', key: 'batch_no', width: 12 },
      { header: 'Expiry', key: 'expiry', width: 10 },
      { header: 'Packing', key: 'packing', width: 20 },
      { header: 'Quantity', key: 'qty', width: 18 },
      { header: 'Units', key: 'qty_units', width: 9, fmt: 'int' },
      { header: 'Rate / pack', key: 'purchase_rate', width: 13, fmt: 'money' },
      { header: 'MRP / pack', key: 'mrp', width: 13, fmt: 'money' },
      { header: 'Cost', key: 'cost', width: 14, fmt: 'money' },
    ],
    data.entries.map((e) => ({
      ...e,
      date: toDate(e.purchase_date),
      stockist_name: e.stockist_name || '—',
      expiry: e.expiry ? `${e.expiry.slice(5, 7)}/${e.expiry.slice(2, 4)}` : '',
      packing: e.pack_size > 1 ? `${e.pack_unit} of ${e.pack_size} ${e.unit_name}` : e.pack_unit,
      qty: fmtStock(e.qty, e.pack_size, e.pack_unit, e.unit_name),
      qty_units: e.qty,
    })),
    { date: 'Total', cost: data.entries.reduce((s, e) => s + (e.cost || 0), 0) }
  );

  const who = stockistName ? `_${safe(stockistName)}` : '';
  await download(wb, `${safe(store.name)}_Purchases${who}_${PERIOD_NAME[data.period]}_${data.from}_to_${data.to}.xlsx`);
}
