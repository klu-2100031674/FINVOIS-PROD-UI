/**
 * Asset categories of the Stock Form workbook ("Stock purchase.xlsx", Assumptions sheet).
 * Category names are the labels in cells C28:C39. One layout for every tenure (1 to 15).
 */
export const STOCK_PURCHASE_CATEGORY = 'Stock Purchase';
export const OTHER_ASSETS_CATEGORY = 'Other Assets (Including Amortisable Assets)';
const NIL_DEPRECIATION_CATEGORY = 'Other Assets (Nil Depreciation)';
const OLD_STOCK_CATEGORY = 'Stock Form';

export const STOCK_FORM_ASSET_SECTIONS = {
  'Plant and Machinery': { start: 136, end: 145, loanCell: 'k28' },
  'Service Equipment': { start: 146, end: 155, loanCell: 'k29' },
  'Shed Construction and Civil works': { start: 156, end: 165, loanCell: 'k30' },
  Land: { start: 166, end: 168, loanCell: 'k31' },
  'Electrical Items & plumbing items': { start: 169, end: 177, loanCell: 'k32' },
  'Electronic Items': { start: 178, end: 187, loanCell: 'k33' },
  'Furniture and Fittings': { start: 188, end: 197, loanCell: 'k34' },
  Vehicles: { start: 198, end: 207, loanCell: 'k35' },
  'Live stock': { start: 208, end: 216, loanCell: 'k36' },
  [OTHER_ASSETS_CATEGORY]: { start: 217, end: 226, loanCell: 'k37' },
  [STOCK_PURCHASE_CATEGORY]: { start: 227, end: 236, loanCell: 'k38' },
  'Non Current Assets (Deposits , Advances etc)': { start: 237, end: 246, loanCell: 'k39' },
};

/**
 * Lead forms have no stock category. Their "Including Amortisable Assets" amount is the
 * stock to be financed, and "Nil Depreciation" holds the other assets.
 */
export const leadCategoryToStockForm = (category) => {
  if (category === OTHER_ASSETS_CATEGORY) return STOCK_PURCHASE_CATEGORY;
  if (category === NIL_DEPRECIATION_CATEGORY) return OTHER_ASSETS_CATEGORY;
  return category;
};

// Older drafts kept the stock in rows 217-226 and the other assets in 227-236, the
// reverse of the workbook. Schedules in the corrected layout carry this marker.
export const STOCK_FORM_LAYOUT = { _stockLayout: 2 };
const ROW_SHIFT = 10;

const isLegacyLoanMap = (map) =>
  Boolean(map) && typeof map === 'object' &&
  !(STOCK_PURCHASE_CATEGORY in map) &&
  (OLD_STOCK_CATEGORY in map || NIL_DEPRECIATION_CATEGORY in map);

const migrateLoanMap = (map) => {
  if (!isLegacyLoanMap(map)) return map;
  const {
    [OLD_STOCK_CATEGORY]: stock,
    [NIL_DEPRECIATION_CATEGORY]: nilDepreciation,
    [OTHER_ASSETS_CATEGORY]: olderStock,
    ...rest
  } = map;
  return {
    ...rest,
    [STOCK_PURCHASE_CATEGORY]: stock ?? olderStock ?? 0,
    [OTHER_ASSETS_CATEGORY]: nilDepreciation ?? 0,
  };
};

const swapRow = (row) => {
  if (row >= 217 && row <= 226) return row + ROW_SHIFT;
  if (row >= 227 && row <= 236) return row - ROW_SHIFT;
  return row;
};

const swapScheduleRows = (schedule) => {
  const next = {};
  Object.entries(schedule).forEach(([key, value]) => {
    const cell = key.match(/^([de])(\d+)$/i);
    next[cell ? `${cell[1]}${swapRow(Number(cell[2]))}` : key] = value;
  });
  if (Array.isArray(schedule._openRows)) {
    next._openRows = schedule._openRows.map((row) => swapRow(Number(row))).sort((a, b) => a - b);
  }
  return { ...next, ...STOCK_FORM_LAYOUT };
};

/** Bring a draft saved with the old category rows to the workbook layout. Safe to repeat. */
export const migrateStockFormDraft = (draft) => {
  if (!draft || typeof draft !== 'object') return draft;
  const percentages = draft['Asset Loan Percentages'];
  const amounts = draft['Asset Loan Amounts'];
  if (!isLegacyLoanMap(percentages) && !isLegacyLoanMap(amounts)) return draft;

  const schedule = draft['Schedule for Assets'];
  const needsSwap = schedule && typeof schedule === 'object' && !schedule._stockLayout;
  return {
    ...draft,
    ...(percentages && { 'Asset Loan Percentages': migrateLoanMap(percentages) }),
    ...(amounts && { 'Asset Loan Amounts': migrateLoanMap(amounts) }),
    ...(needsSwap && { 'Schedule for Assets': swapScheduleRows(schedule) }),
  };
};
