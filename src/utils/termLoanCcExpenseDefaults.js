/**
 * Term Loan + CC indirect-expense amount defaults.
 * Tenure <= 7 uses E251:E256 as monthly expense amounts, so blanks become 0.
 * Tenure > 7 uses those rows for Non Current assets. Do not inject zeros.
 */
export function applyTermLoanCcIndirectExpenseDefaults(expenses, tenure) {
  const next = { ...(expenses || {}) };
  const years = parseInt(tenure, 10);
  if (Number.isFinite(years) && years > 7) {
    return next;
  }
  for (let row = 251; row <= 256; row += 1) {
    const key = `e${row}`;
    const raw = next[key];
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      next[key] = 0;
    }
  }
  return next;
}
