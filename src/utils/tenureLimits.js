/**
 * Term loan tenure limit for templates without a "greater than 7 years" workbook.
 * Only Term Loan Manufacturing/Service with stock, Service without stock and
 * Term Loan + CC support tenure above 7; every other template is capped at 7.
 */
export const MAX_TENURE_YEARS = 7;

/** Caps a tenure value at 7. Blank or non-numeric values are returned unchanged. */
export function capTenureYears(value, max = MAX_TENURE_YEARS) {
  if (value === undefined || value === null || value === '') return value;
  const years = parseInt(String(value).trim(), 10);
  if (!Number.isFinite(years) || years <= max) return value;
  return typeof value === 'number' ? max : String(max);
}

/**
 * Returns `data` with data[section][key] capped at 7. The same object is returned
 * when nothing changes, so React effects keyed on it do not re-run.
 */
export function capSectionTenure(data, section, key, max = MAX_TENURE_YEARS) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data;
  const sectionData = data[section];
  if (!sectionData || typeof sectionData !== 'object') return data;
  const capped = capTenureYears(sectionData[key], max);
  if (capped === sectionData[key]) return data;
  return { ...data, [section]: { ...sectionData, [key]: capped } };
}
