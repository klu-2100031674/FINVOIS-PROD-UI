/**
 * Yearly term loan interest rate (%), shared by the Term Loan and vehicle forms.
 * Same rule as the Term Loan + CC form: greater than 0 and up to 100.
 */
export const TERM_LOAN_RATE_MIN = 0.01;
export const TERM_LOAN_RATE_MAX = 100;
export const TERM_LOAN_RATE_HINT = 'Enter yearly rate, e.g. 10.5';
export const TERM_LOAN_RATE_ERROR = 'Rate of interest must be greater than 0 and up to 100';

const isBlank = (value) => value === undefined || value === null || String(value).trim() === '';

export function isValidTermLoanRate(value) {
  if (isBlank(value)) return false;
  const rate = Number(value);
  return Number.isFinite(rate) && rate > 0 && rate <= TERM_LOAN_RATE_MAX;
}

/** Message for a rate that was typed but is out of range; '' while the field is blank or valid. */
export function termLoanRateError(value) {
  return isBlank(value) || isValidTermLoanRate(value) ? '' : TERM_LOAN_RATE_ERROR;
}
