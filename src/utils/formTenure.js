/**
 * Loan tenure in years from the report form data, or null. The API uses it to pick the
 * workbook (up to / above 7 years), which decides the sheets that can be offered.
 */
export function getFormTenure(templateId, formData) {
  const field = String(templateId || '').toUpperCase() === 'TERM_LOAN_CC' ? 'i47' : 'i46';

  const find = (value) => {
    if (!value || typeof value !== 'object') return null;
    for (const [key, item] of Object.entries(value)) {
      if (key.toLowerCase() === field) {
        const tenure = parseInt(String(item ?? '').trim(), 10);
        if (Number.isFinite(tenure)) return tenure;
      }
    }
    for (const [key, item] of Object.entries(value)) {
      const tenure = key === 'rawFormData' ? null : find(item);
      if (tenure !== null) return tenure;
    }
    return null;
  };
  return find(formData);
}
