/**
 * Deterministic sample values for DPR Fill Test Data.
 * Callers write these into existing React state. Nothing here submits a form.
 */

export const FILL_SUBMITS_FORM = false;

/**
 * Tenure already stored on the form. Empty, zero, and non-numeric values stay empty.
 * The forms' own getAssetSections(null) already uses the ≤7 row window, so this
 * function does not invent a tenure of 7.
 */
export function positiveTenure(value) {
  const parsed = Number(value);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  return null;
}

export function tenureInputValue(value) {
  const selected = positiveTenure(value);
  return selected == null ? '' : selected;
}

export function buildItemSchedule(mapping, { amountStart = 1001, loanPercent = null } = {}) {
  const schedule = {};
  const mirrors = {};
  let cursor = 0;

  Object.entries(mapping || {}).forEach(([name, spec]) => {
    const items = [];
    const maxItems = Number(spec.maxItems) || 0;
    const startRow = Number(spec.dataStartRow);
    for (let index = 0; index < maxItems; index += 1) {
      const row = startRow + index;
      const description = `${name} ${index + 1}`;
      const amount = amountStart + cursor;
      cursor += 1;
      items.push({
        description,
        amount,
        descriptionField: `D${row}`,
        amountField: `E${row}`,
      });
      mirrors[`D${row}`] = description;
      mirrors[`E${row}`] = amount;
    }
    const total = items.reduce((sum, item) => sum + item.amount, 0);
    const entry = { items, total };
    if (loanPercent != null) entry.loanPct = loanPercent;
    schedule[name] = entry;
  });

  return { schedule, mirrors };
}

export function loanAmountsForItemSchedule(schedule, loanPercent) {
  const amounts = {};
  Object.entries(schedule || {}).forEach(([name, category]) => {
    const total = Number(category.total) || 0;
    amounts[name] = total > 0 ? Number(((total * loanPercent) / 100).toFixed(2)) : '';
  });
  return amounts;
}

export function buildCellSchedule(sections, { amountStart = 1.01, loanPercent = 60, skipRows = [] } = {}) {
  const schedule = {};
  const loanPct = {};
  const loanAmt = {};
  const skip = new Set(skipRows);
  let step = 0;

  Object.entries(sections || {}).forEach(([category, section]) => {
    let total = 0;
    for (let row = section.start; row <= section.end; row += 1) {
      if (skip.has(row)) continue;
      const amount = Number((amountStart + step * 0.01).toFixed(2));
      step += 1;
      schedule[`d${row}`] = `${category} ${row - section.start + 1}`;
      schedule[`e${row}`] = amount;
      total += amount;
    }
    loanPct[category] = loanPercent;
    loanAmt[category] = total > 0 ? ((total * loanPercent) / 100).toFixed(2) : '';
  });

  return { schedule, loanPct, loanAmt };
}

export function stampCatalogExpenses(catalog, { amountStart = 500, zeroWhenLabelIncludes = 'Loss on sale' } = {}) {
  const grouped = {};
  let amount = amountStart;
  Object.entries(catalog || {}).forEach(([category, rows]) => {
    const bucket = {};
    (rows || []).forEach((row) => {
      bucket[row.d] = row.label;
      if (String(row.label).includes(zeroWhenLabelIncludes)) {
        bucket[row.e] = 0;
      } else {
        bucket[row.e] = amount;
        amount += 1;
      }
    });
    grouped[category] = bucket;
  });
  return grouped;
}

export function flattenExpenseGroups(grouped) {
  const flat = {};
  Object.values(grouped || {}).forEach((bucket) => {
    Object.assign(flat, bucket);
  });
  return flat;
}

export function stampNestedAmounts(nested, { amountStart = 500, zeroWhenLabelIncludes = 'Loss on sale', skipRows = [] } = {}) {
  const skip = new Set(skipRows.map((row) => String(row)));
  const next = {};
  let amount = amountStart;
  Object.entries(nested || {}).forEach(([category, bucket]) => {
    const copy = { ...bucket };
    Object.keys(copy).forEach((key) => {
      if (!String(key).startsWith('e')) return;
      const row = String(key).slice(1);
      if (skip.has(row)) {
        delete copy[`d${row}`];
        delete copy[key];
        return;
      }
      const label = String(copy[`d${row}`] || '');
      if (label.includes(zeroWhenLabelIncludes)) {
        copy[key] = 0;
      } else {
        copy[key] = amount;
        amount += 1;
      }
    });
    next[category] = copy;
  });
  return next;
}

export function buildRowKeyedAssets(sections, { amountStart = 1.01, loanPercent = 60 } = {}) {
  const items = {};
  const loanPct = {};
  const loanAmt = {};
  let step = 0;
  Object.entries(sections || {}).forEach(([category, section]) => {
    items[category] = {};
    let total = 0;
    for (let row = section.start; row <= section.end; row += 1) {
      const amount = Number((amountStart + step * 0.01).toFixed(2));
      step += 1;
      items[category][row] = {
        description: `${category} ${row - section.start + 1}`,
        amount,
        isActive: true,
      };
      total += amount;
    }
    loanPct[category] = loanPercent;
    loanAmt[category] = total > 0 ? ((total * loanPercent) / 100).toFixed(2) : '';
  });
  return { items, loanPct, loanAmt };
}

export function excelCellsFromItemSchedule(schedule) {
  const cells = {};
  Object.values(schedule || {}).forEach((category) => {
    (category.items || []).forEach((item) => {
      cells[item.descriptionField] = item.description;
      cells[item.amountField] = item.amount;
    });
  });
  return cells;
}

/** Same required-field rules FRCC1 uses, so a filled state can be checked without mounting React. */
export function frcc1StyleErrors(formData) {
  const errors = {};
  const gi = formData['General Information'] || {};
  const mf = formData['Means of Finance'] || {};
  const fy = formData['Financial Years'] || {};
  const ie = formData['Indirect Expenses'] || {};
  const pb = formData['Prepared By'] || {};
  const required = [
    ['General Information', 'i5', gi.i5],
    ['General Information', 'i6', gi.i6],
    ['General Information', 'i7', gi.i7],
    ['General Information', 'i8', gi.i8],
    ['General Information', 'i9', gi.i9],
    ['General Information', 'i10', gi.i10],
    ['Means of Finance', 'i12', mf.i12],
    ['Means of Finance', 'i13', mf.i13],
    ['Means of Finance', 'h14', mf.h14],
    ['Means of Finance', 'h15', mf.h15],
    ['Means of Finance', 'h16', mf.h16],
    ['Financial Years', 'i18', fy.i18],
    ['Financial Years', 'i19', fy.i19],
    ['Financial Years', 'i20', fy.i20],
    ['Financial Years', 'i21', fy.i21],
    ['Financial Years', 'i22', fy.i22],
    ['Indirect Expenses', 'i24', ie.i24],
    ['Indirect Expenses', 'H25', ie.H25],
    ['Indirect Expenses', 'i26', ie.i26],
    ['Indirect Expenses', 'h27', ie.h27],
    ['Indirect Expenses', 'h28', ie.h28],
    ['Indirect Expenses', 'i29', ie.i29],
    ['Indirect Expenses', 'i30', ie.i30],
    ['Prepared By', 'j96', pb.j96],
    ['Prepared By', 'j97', pb.j97],
  ];
  required.forEach(([section, id, value]) => {
    if (value === '' || value === null || value === undefined) {
      errors[`${section}.${id}`] = 'This field is required';
    }
  });
  if (gi.i8 && !/^\d{10}$/.test(String(gi.i8).trim())) {
    errors['General Information.i8'] = 'Enter a valid 10-digit contact number';
  }
  if (mf.h14 !== '' && mf.h14 != null && Number(mf.h14) <= 0) {
    errors['Means of Finance.h14'] = 'Interest rate must be greater than 0';
  }
  if (mf.h16 !== '' && mf.h16 != null && Number(mf.h16) < 15) {
    errors['Means of Finance.h16'] = 'Working capital must be 15% or more of turnover';
  }
  ['i29', 'i30'].forEach((id) => {
    if (ie[id] === '' || ie[id] == null) return;
    const months = Number(ie[id]);
    if (months < 1 || months > 12) errors[`Indirect Expenses.${id}`] = 'Months must be between 1 and 12';
  });
  return errors;
}
