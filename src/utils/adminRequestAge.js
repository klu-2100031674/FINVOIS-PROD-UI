/** Frozen request age for admin MSME / MEPMA / DPR Request dashboards. */

function startOfLocalDay(ms) {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function calendarDaysAgo(createdAt, nowMs) {
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created) || !Number.isFinite(nowMs)) return null;
  return Math.round((startOfLocalDay(nowMs) - startOfLocalDay(created)) / 86400000);
}

export function requestAgeRowClass(createdAt, nowMs) {
  const days = calendarDaysAgo(createdAt, nowMs);
  if (days == null || days <= 0) return '';
  if (days === 1) return 'bg-yellow-50';
  return 'bg-red-50';
}

export function formatRequestAge(createdAt, nowMs) {
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created) || !Number.isFinite(nowMs)) return '—';
  const elapsed = Math.max(0, nowMs - created);
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(elapsed / 3600000);
  if (hours < 24) return `${hours} Hour${hours === 1 ? '' : 's'}`;
  const days = Math.floor(elapsed / 86400000);
  if (days < 30) return `${days} days`;

  const start = new Date(created);
  const end = new Date(nowMs);
  let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
  const monthAnchor = new Date(start.getFullYear(), start.getMonth() + months, start.getDate());
  if (monthAnchor.getTime() > end.getTime()) months -= 1;
  const afterMonths = new Date(start.getFullYear(), start.getMonth() + Math.max(months, 0), start.getDate());
  const remDays = Math.max(0, Math.floor((startOfLocalDay(nowMs) - startOfLocalDay(afterMonths.getTime())) / 86400000));
  const monthCount = Math.max(months, 0);
  return `${monthCount} Months, ${remDays} days`;
}
