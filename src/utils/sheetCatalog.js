/**
 * Sheet catalog helpers for admin report sheet selection.
 * Groups variant sheet names (Exp/Exp sheet, MPBF/MPBF , BEP/BEP analysis, etc.) so the
 * UI shows one entry per logical sheet, under the name the template uses.
 */

/** Same groups as templates/sheet-aliases.json in the API: names that mean one sheet. */
const SHEET_ALIAS_GROUPS = [
  ['coverpage', 'cover'],
  ['plbs', 'profitloss', 'profitandloss', 'statementofprofit'],
  ['exp', 'expsheet', 'expenses'],
  ['leverageratio', 'leverageratios'],
  ['loanschd', 'loansch', 'loanschfinal'],
  ['repayment', 'repaymentprincipal', 'repaymentsch'],
  ['cfs', 'cf', 'cfsheet'],
  ['fundsflowstatement', 'fundsflow'],
  ['mpbf', 'mpbfformula', 'mpbfmethod1', 'mpbfmethod2'],
  ['profitabilityindex', 'piindex'],
  ['paybackperiodi', 'paybackperiod1', 'paybackperiod'],
  ['paybackperiodii', 'paybackperiod2'],
  ['bep', 'bepanalysis'],
  ['altmanz', 'altman'],
  ['gaurantors', 'guarantors'],
  ['descriptive', 'descriptivepart'],
  ['finalworkings', 'finalworking', 'finalwork'],
  ['workingsforsensitivity1', 'workingsforsensittivity1', 'workingsforsensitvity1'],
  ['sheet1', 'sheetone'],
];

const ALIAS_TO_GROUP = new Map(
  SHEET_ALIAS_GROUPS.flatMap((group) => group.map((alias) => [alias, group[0]]))
);

export const normalizeSheetKey = (name) => {
  if (!name || typeof name !== 'string') return '';
  return name.replace(/[^a-z0-9]/gi, '').toLowerCase();
};

export const isLoanTierIndexSheet = (sheetName) => {
  if (!sheetName || typeof sheetName !== 'string') return false;
  const normalized = sheetName.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (!normalized.startsWith('index')) return false;
  if (normalized.includes('piindex') || normalized.includes('profitability')) return false;
  return true;
};

const INDEX_SHEET_GROUP_KEY = '__loan_tier_index__';

const getSheetGroupKey = (sheetName) => {
  if (isLoanTierIndexSheet(sheetName)) return INDEX_SHEET_GROUP_KEY;
  const key = normalizeSheetKey(sheetName);
  return ALIAS_TO_GROUP.get(key) || key;
};

/**
 * One entry per logical sheet, in print order. The API sends `allAvailable` in the
 * template's configured order; `fullReportSheets` is only used when it is missing.
 */
export const buildSheetCatalog = ({
  allAvailable = [],
  fullReportSheets = [],
  requested = [],
  selected = [],
} = {}) => {
  const list = (sheets) => (Array.isArray(sheets) ? sheets : []);
  const catalog = list(allAvailable).length ? allAvailable : list(fullReportSheets);

  const byGroup = new Map();
  [...catalog, ...list(requested), ...list(selected)].forEach((sheet) => {
    if (typeof sheet !== 'string' || !sheet.trim()) return;
    const groupKey = getSheetGroupKey(sheet);
    if (groupKey && !byGroup.has(groupKey)) byGroup.set(groupKey, sheet.trim());
  });
  return Array.from(byGroup.values());
};

/** Alias-aware checked state for a catalog sheet against active selection. */
export const isSheetInSelection = (sheet, selection = []) => {
  if (!Array.isArray(selection)) return false;
  const groupKey = getSheetGroupKey(sheet);
  return Boolean(groupKey) && selection.some((entry) => getSheetGroupKey(entry) === groupKey);
};

/** Toggle a catalog sheet in a selection list (add its name or remove all its aliases). */
export const toggleSheetInSelection = (selection = [], sheetName) => {
  const current = Array.isArray(selection) ? selection : [];
  if (!isSheetInSelection(sheetName, current)) return [...current, sheetName];
  const groupKey = getSheetGroupKey(sheetName);
  return current.filter((entry) => getSheetGroupKey(entry) !== groupKey);
};
