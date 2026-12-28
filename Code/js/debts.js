import { appState, triggerRender } from './state.js';
import { persist } from './storage.js';
import { supabaseClient } from './supabase.js';
import { $, escapeHtml, money } from './utils.js';
import { tr } from './i18n.js';
import { MC } from './currency.js';
import { nextTransactionId } from './transactions.js';

let debtSyncInFlight = Promise.resolve();

/**
 * Normalize a person name for display while never replacing a provided name.
 * Only truly missing/blank historical entries fall back to "Unknown".
 */
function displayPersonName(raw) {
  const trimmed = String(raw ?? '').trim();
  return trimmed || 'Unknown';
}

/**
 * Group debt transactions by direction using a trimmed, case-insensitive key.
 * Preserves the first-seen trimmed display name for each person.
 */
export function groupDebtsByPerson(transactions, positiveType, negativeType) {
  const groups = new Map();
  (transactions || []).forEach((t) => {
    if (!t || (t.type !== positiveType && t.type !== negativeType)) return;
    const display = displayPersonName(t.person);
    const key = display.toLowerCase();
    const delta = t.type === positiveType ? Number(t.amount || 0) : -Number(t.amount || 0);
    const existing = groups.get(key);
    if (existing) {
      existing.amount += delta;
    } else {
      groups.set(key, { person: display, amount: delta });
    }
  });
  return [...groups.values()];
}

/**
 * Compute active per-person debt balances from transactions.
 * Returned amounts are in the user's main currency (MC()).
 */
export function computeDebtBalances(transactions, currencyCode = MC()) {
  const result = [];
  const pushGroup = (kind, positiveType, negativeType) => {
    groupDebtsByPerson(transactions, positiveType, negativeType)
      .filter((g) => g.amount > 0.001)
      .forEach((g) => {
        result.push({
          id: `tracker-${kind}-${encodeURIComponent(g.person)}`,
          type: kind,
          person_name: g.person,
          remaining_amount: Number(g.amount.toFixed(2)),
          currency: currencyCode,
          is_settled: false,
        });
      });
  };
  pushGroup('lent', 'loan', 'repayment');
  pushGroup('borrowed', 'borrow', 'borrowRepayment');
  return result;
}

async function runSyncUserDebts() {
  if (!appState.cloudReady || !appState.activeUserId) return;
  const userId = appState.activeUserId;
  const now = new Date().toISOString();
  const activeCurrency = MC();
  const computed = computeDebtBalances(appState.state.transactions, activeCurrency);

  // Fetch existing rows first without modifying anything; if this fails, existing data is untouched.
  const { data: existingRows, error: fetchError } = await supabaseClient
    .from('user_debts')
    .select('id, currency, is_settled, remaining_amount')
    .eq('user_id', userId);
  if (fetchError) {
    console.error('syncUserDebts: failed to read existing user_debts:', fetchError);
    throw fetchError;
  }

  const existingById = new Map((existingRows || []).map((r) => [r.id, r]));
  const activeIds = new Set(computed.map((r) => r.id));

  // Preserve existing debt currency if the record already exists in user_debts.
  const activeRows = computed.map((r) => {
    const prev = existingById.get(r.id);
    return {
      ...r,
      user_id: userId,
      currency: (prev && prev.currency) || r.currency,
      updated_at: now,
    };
  });

  // 1. Persist active debts FIRST. If this fails, no existing rows are altered or settled.
  if (activeRows.length) {
    const { error: upsertError } = await supabaseClient
      .from('user_debts')
      .upsert(activeRows, { onConflict: 'id' });
    if (upsertError) {
      console.error('syncUserDebts: failed to upsert active debts:', upsertError);
      throw upsertError;
    }
  }

  // 2. Mark previously synced tracker-* debts that are no longer active as settled (never DELETE).
  const toSettleIds = (existingRows || [])
    .filter(
      (r) =>
        typeof r.id === 'string' &&
        r.id.startsWith('tracker-') &&
        !activeIds.has(r.id) &&
        (!r.is_settled || Number(r.remaining_amount) !== 0)
    )
    .map((r) => r.id);

  if (toSettleIds.length) {
    const { error: settleError } = await supabaseClient
      .from('user_debts')
      .update({ remaining_amount: 0, is_settled: true, updated_at: now })
      .eq('user_id', userId)
      .in('id', toSettleIds);
    if (settleError) {
      console.error('syncUserDebts: failed to mark settled debts:', settleError);
      throw settleError;
    }
  }
}

export function syncUserDebts() {
  debtSyncInFlight = debtSyncInFlight
    .catch(() => {})
    .then(() => runSyncUserDebts());
  return debtSyncInFlight;
}

export function recordRepayment(person, amount, date = null) {
  const targetName = String(person || '').trim();
  const value = Number(amount);
  if (!targetName) {
    return { ok: false, error: 'missing_person', message: tr('যাকে টাকা ধার দিয়েছ তার নাম লিখো।') };
  }
  const group = groupDebtsByPerson(appState.state.transactions, 'loan', 'repayment').find(
    (g) => g.person.toLowerCase() === targetName.toLowerCase()
  );
  if (!group || group.amount <= 0.001) {
    return { ok: false, error: 'no_balance', message: tr('কোনো বকেয়া পাওনা নেই।') };
  }
  if (!Number.isFinite(value) || value <= 0 || value > group.amount + 0.001) {
    return { ok: false, error: 'invalid_amount', message: tr('সঠিক পরিমাণ দাও।') };
  }
  const txDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : ($('date') && $('date').value) || '';
  const tx = {
    id: nextTransactionId(),
    type: 'repayment',
    date: txDate,
    category: 'Loan Repayment',
    amount: value,
    note:
      appState.LANG === 'zh'
        ? `${group.person} 已还款`
        : appState.LANG === 'en'
        ? `${group.person} paid back`
        : `${group.person} টাকা ফেরত দিয়েছে`,
    person: group.person,
  };
  appState.state.transactions.push(tx);
  persist();
  triggerRender();
  return { ok: true, transaction: tx, remaining: Math.max(0, group.amount - value) };
}

export function recordBorrowRepayment(person, amount, date = null) {
  const targetName = String(person || '').trim();
  const value = Number(amount);
  if (!targetName) {
    return { ok: false, error: 'missing_person', message: tr('কার কাছ থেকে ধার নিয়েছ তার নাম লিখো।') };
  }
  const group = groupDebtsByPerson(appState.state.transactions, 'borrow', 'borrowRepayment').find(
    (g) => g.person.toLowerCase() === targetName.toLowerCase()
  );
  if (!group || group.amount <= 0.001) {
    return { ok: false, error: 'no_balance', message: tr('কোনো বকেয়া ধার নেই।') };
  }
  if (!Number.isFinite(value) || value <= 0 || value > group.amount + 0.001) {
    return { ok: false, error: 'invalid_amount', message: tr('সঠিক পরিমাণ দাও।') };
  }
  const txDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : ($('date') && $('date').value) || '';
  const tx = {
    id: nextTransactionId(),
    type: 'borrowRepayment',
    date: txDate,
    category: 'Borrow Repayment',
    amount: value,
    note:
      appState.LANG === 'zh'
        ? `已还给 ${group.person}`
        : appState.LANG === 'en'
        ? `Repaid ${group.person}`
        : `${group.person}-কে ধার ফেরত দিয়েছ`,
    person: group.person,
  };
  appState.state.transactions.push(tx);
  persist();
  triggerRender();
  return { ok: true, transaction: tx, remaining: Math.max(0, group.amount - value) };
}

export function repayTo(person, amount) {
  const raw = prompt(
    appState.LANG === 'zh'
      ? `${person} 还了多少 ${MC()}？`
      : appState.LANG === 'en'
      ? `How many ${MC()} did ${person} pay back?`
      : `${person} কত ${MC()} ফেরত দিয়েছে?`,
    String(amount)
  );
  if (raw === null) return;
  const res = recordRepayment(person, raw, $('date').value);
  if (!res.ok) alert(res.message);
}

export function payBorrow(person, amount) {
  const raw = prompt(
    appState.LANG === 'zh'
      ? `你还给 ${person} 多少 ${MC()}？`
      : appState.LANG === 'en'
      ? `How many ${MC()} did you repay to ${person}?`
      : `${person}-কে কত ${MC()} ফেরত দিয়েছ?`,
    String(amount)
  );
  if (raw === null) return;
  const res = recordBorrowRepayment(person, raw, $('date').value);
  if (!res.ok) alert(res.message);
}

export function renderDebts() {
  const loans = appState.state.transactions.filter((t) => t.type === 'loan');
  const repayments = appState.state.transactions.filter((t) => t.type === 'repayment');
  const totalLent = loans.reduce((a, t) => a + t.amount, 0);
  const totalReturned = repayments.reduce((a, t) => a + t.amount, 0);
  $('loanTotal').textContent = `${money(Math.max(0, totalLent - totalReturned))} ${MC()}`;
  $('loanReturned').textContent = `${money(totalReturned)} ${MC()}`;
  const active = groupDebtsByPerson(appState.state.transactions, 'loan', 'repayment').filter(
    (g) => g.amount > 0.001
  );
  $('loanList').innerHTML = active.length
    ? active
        .map(
          ({ person, amount }) =>
            `<div class="barrow"><div class="barhead"><strong>${escapeHtml(person)}</strong><strong>${money(
              amount
            )} ${MC()} ${tr('পাওনা')}</strong></div><button class="secondary small" type="button" data-repay-person="${encodeURIComponent(
              person
            )}" data-repay-amount="${amount}">${tr('ফেরত পেয়েছি')}</button></div>`
        )
        .join('')
    : tr('কোনো বকেয়া পাওনা নেই।');

  const borrows = appState.state.transactions.filter((t) => t.type === 'borrow');
  const borrowPayments = appState.state.transactions.filter((t) => t.type === 'borrowRepayment');
  const totalBorrowed = borrows.reduce((a, t) => a + t.amount, 0);
  const totalBorrowPaid = borrowPayments.reduce((a, t) => a + t.amount, 0);
  $('borrowTotal').textContent = `${money(Math.max(0, totalBorrowed - totalBorrowPaid))} ${MC()}`;
  $('borrowReturned').textContent = `${money(totalBorrowPaid)} ${MC()}`;
  const debtActive = groupDebtsByPerson(
    appState.state.transactions,
    'borrow',
    'borrowRepayment'
  ).filter((g) => g.amount > 0.001);
  $('borrowList').innerHTML = debtActive.length
    ? debtActive
        .map(
          ({ person, amount }) =>
            `<div class="barrow"><div class="barhead"><strong>${escapeHtml(person)}</strong><strong>${money(
              amount
            )} ${MC()} ${tr('দিতে হবে')}</strong></div><button class="secondary small" type="button" data-borrow-person="${encodeURIComponent(
              person
            )}" data-borrow-amount="${amount}">${tr('ফেরত দিয়েছি')}</button></div>`
        )
        .join('')
    : tr('কোনো বকেয়া ধার নেই।');
}

export function initDebts() {
  $('loanList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-repay-person]');
    if (!btn) return;
    repayTo(decodeURIComponent(btn.dataset.repayPerson), Number(btn.dataset.repayAmount));
  });
  $('borrowList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-borrow-person]');
    if (!btn) return;
    payBorrow(decodeURIComponent(btn.dataset.borrowPerson), Number(btn.dataset.borrowAmount));
  });
}
