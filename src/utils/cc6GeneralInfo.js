/**
 * CC6 General Information has two stored layouts. The workbook labels are
 * I7 Contact, I8 Sector, I9 Nature. Older MSME-lead drafts stored
 * I7 Sector, I8 Nature, I9 Contact. Readers detect which layout a saved
 * section uses; normalizeCc6GiCells moves the old layout into workbook order.
 */

const DIRECT_CELLS = { phone: 'i7', sector: 'i8', nature: 'i9' };
const MSME_CELLS = { phone: 'i9', sector: 'i7', nature: 'i8' };

function cellValue(section, key) {
  if (!section || typeof section !== 'object') return '';
  const value = section[key] ?? section[key.toUpperCase()];
  if (value && typeof value === 'object' && 'value' in value) return value.value;
  return value ?? '';
}

function looksLikePhone(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

function looksLikeSector(value) {
  return /\bsector\b/i.test(String(value ?? ''));
}

export function cc6GiLayout(section = {}) {
  const i7 = cellValue(section, 'i7');
  const i8 = cellValue(section, 'i8');
  const i9 = cellValue(section, 'i9');
  const phone7 = looksLikePhone(i7);
  const phone9 = looksLikePhone(i9);
  if (phone9 && !phone7) return 'msme';
  if (phone7 && !phone9) return 'direct';
  if (looksLikeSector(i7) && !looksLikeSector(i8)) return 'msme';
  if (looksLikeSector(i8) && !looksLikeSector(i7)) return 'direct';
  return 'direct';
}

export function readCc6GeneralInfo(section = {}) {
  const cells = cc6GiLayout(section) === 'msme' ? MSME_CELLS : DIRECT_CELLS;
  return {
    layout: cc6GiLayout(section),
    phone: String(cellValue(section, cells.phone) ?? '').trim(),
    sector: String(cellValue(section, cells.sector) ?? '').trim(),
    nature: String(cellValue(section, cells.nature) ?? '').trim(),
  };
}

export function normalizeCc6GiCells(cells) {
  if (!cells || typeof cells !== 'object' || Array.isArray(cells)) return cells;
  if (cc6GiLayout(cells) !== 'msme') return cells;
  const info = readCc6GeneralInfo(cells);
  const out = { ...cells };
  delete out.I7;
  delete out.I8;
  delete out.I9;
  out[DIRECT_CELLS.phone] = info.phone;
  out[DIRECT_CELLS.sector] = info.sector;
  out[DIRECT_CELLS.nature] = info.nature;
  return out;
}
