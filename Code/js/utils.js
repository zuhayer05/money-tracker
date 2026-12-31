export const $ = (id) => document.getElementById(id);

export const pad = (n) => String(n).padStart(2, '0');

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

export function money(n) {
  return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function formatInputNumber(n) {
  const num = Number(n || 0);
  if (!Number.isFinite(num)) return '0';
  return String(Math.round(num * 100) / 100);
}

export function chipTextColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#10201B' : '#FFFFFF';
}

export function validRate(value) {
  const rate = Number(value);
  return Number.isFinite(rate) && rate > 0 ? rate : 20;
}

export function getToday() {
  return new Date();
}

export function getMonthNow() {
  const d = getToday();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function getTodayISO() {
  const d = getToday();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function selectedMonth() {
  const el = $('month');
  return (el && el.value) || getMonthNow();
}

/**
 * Treat regular expenses and borrowed-debt repayments as monthly expense outflows.
 */
export function isExpenseEntry(t) {
  return Boolean(t) && (t.type === 'expense' || t.type === 'borrowRepayment');
}
