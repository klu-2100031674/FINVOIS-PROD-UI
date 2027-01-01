import { normalizeUserRole } from './normalizeUserRole';

/**
 * Maps backend role values to user-facing labels only.
 * Never use for routes, API payloads, or role comparisons.
 */
function hasCompanyContext(userContext) {
  if (!userContext) return false;
  const companyId =
    userContext.companyId?._id ||
    userContext.companyId?.id ||
    userContext.companyId ||
    userContext.company_id ||
    userContext.company?.id ||
    userContext.company?._id;
  return Boolean(companyId || userContext.company_name);
}

export function formatRoleForDisplay(role, userContext = null) {
  if (!role) {
    if (hasCompanyContext(userContext)) return 'Company user';
    return 'User';
  }
  const r = normalizeUserRole(role);
  if (r === 'agent') return 'Channel partner';
  if (r === 'sbi_executive') return 'SBI Executive';
  if (r === 'boi_executive') return 'BOI Executive';
  if (r === 'company_admin') return 'Company admin';
  // Display label kept as "Super admin" even though the code-level role is `admin`.
  if (r === 'admin') return 'Super admin';
  if (r === 'company_user') return 'Company user';
  if (r === 'customer_service') return 'Customer Service';
  if (r === 'department') return 'Department';
  if (r === 'msme_dpr_viewer') return 'MSME DPR Viewer';
  if (r === 'mepma_dpr_viewer') return 'MEPMA DPR Viewer';
  if (r === 'dpr_request_viewer') return 'DPR Request Viewer';
  if (r === 'msme_service') return 'MSME Service Provider';
  if (r === 'customer') return 'Customer';
  if (r === 'lead_manager') return 'Lead manager';
  if (r === 'bank_manager') return 'Bank manager';
  if (r === 'user') {
    if (hasCompanyContext(userContext)) return 'Company user';
    return 'User';
  }
  return String(role).replace(/_/g, ' ');
}
