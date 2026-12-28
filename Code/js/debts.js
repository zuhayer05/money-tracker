import { appState, triggerRender } from './state.js';
import { persist } from './storage.js';
import { supabaseClient } from './supabase.js';
import { $, escapeHtml, money } from './utils.js';
import { tr } from './i18n.js';
import { MC } from './currency.js';
import { nextTransactionId } from './transactions.js';

let debtSyncInFlight = Promise.resolve();

/**
 * Compute active per-person debt balances from transactions.
 * Returned amounts are in the user's main currency (MC()).
 */
export function computeDebtBalances(transactions, currencyCode = MC()) {
  const balances = new Map();
  const add = (kind, person, amount) => {
    const name = String(person || 'Unknown').trim() || 'Unknown';
    const key = `${kind}::${name}`;
    balances.set(key, (balances.get(key) || 0) + Number(amount || 0));
  };
  (transactions || []).forEach((t) => {
    if (t.type === 'loan') add('lent', t.person, t.amount);
    else if (t.type === 'borrow') add('borrowed', t.person, t.amount);
    else if (t.type === 'repayment') add('lent', t.person, -Number(t.amount || 0));
    else if (t.type === 'borrowRepayment') add('borrowed', t.person, -Number(t.amount || 0));
  });
  return [...balances.entries()]
    .filter(([, amount]) => amount > 0.001)
    .map(([key, amount]) => {
      const [kind, person] = key.split('::');
      return {
        id: `tracker-${kind}-${encodeURIComponent(person)}`,
        type: kind,
        person_name: person,
        remaining_amount: Number(amount.toFixed(2)),
        currency: currencyCode,
        is_settled: false,
      };
    });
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
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || value > amount) {
    return alert(tr('সঠিক পরিমাণ দাও।'));
  }
  appState.state.transactions.push({
    id: nextTransactionId(),
    type: 'repayment',
    date: $('date').value,
    category: 'Loan Repayment',
    amount: value,
    note:
      appState.LANG === 'zh'
        ? `${person} 已还款`
        : appState.LANG === 'en'
        ? `${person} paid back`
        : `${person} টাকা ফেরত দিয়েছে`,
    person,
  });
  persist();
  triggerRender();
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
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0 || value > amount) {
    return alert(tr('সঠিক পরিমাণ দাও।'));
  }
  appState.state.transactions.push({
    id: nextTransactionId(),
    type: 'borrowRepayment',
    date: $('date').value,
    category: 'Borrow Repayment',
    amount: value,
    note:
      appState.LANG === 'zh'
        ? `已还给 ${person}`
        : appState.LANG === 'en'
        ? `Repaid ${person}`
        : `${person}-কে ধার ফেরত দিয়েছ`,
    person,
  });
  persist();
  triggerRender();
}

export function renderDebts() {
  const loans = appState.state.transactions.filter((t) => t.type === 'loan');
  const repayments = appState.state.transactions.filter((t) => t.type === 'repayment');
  const people = {};
  loans.forEach((t) => {
    const person = t.person || 'Unknown';
    people[person] = (people[person] || 0) + t.amount;
  });
  repayments.forEach((t) => {
    const person = t.person || 'Unknown';
    people[person] = (people[person] || 0) - t.amount;
  });
  const totalLent = loans.reduce((a, t) => a + t.amount, 0);
  const totalReturned = repayments.reduce((a, t) => a + t.amount, 0);
  $('loanTotal').textContent = `${money(Math.max(0, totalLent - totalReturned))} ${MC()}`;
  $('loanReturned').textContent = `${money(totalReturned)} ${MC()}`;
  const active = Object.entries(people).filter(([, v]) => v > 0.001);
  $('loanList').innerHTML = active.length
    ? active
        .map(
          ([person, amount]) =>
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
  const debts = {};
  borrows.forEach((t) => {
    const person = t.person || 'Unknown';
    debts[person] = (debts[person] || 0) + t.amount;
  });
  borrowPayments.forEach((t) => {
    const person = t.person || 'Unknown';
    debts[person] = (debts[person] || 0) - t.amount;
  });
  const totalBorrowed = borrows.reduce((a, t) => a + t.amount, 0);
  const totalBorrowPaid = borrowPayments.reduce((a, t) => a + t.amount, 0);
  $('borrowTotal').textContent = `${money(Math.max(0, totalBorrowed - totalBorrowPaid))} ${MC()}`;
  $('borrowReturned').textContent = `${money(totalBorrowPaid)} ${MC()}`;
  const debtActive = Object.entries(debts).filter(([, v]) => v > 0.001);
  $('borrowList').innerHTML = debtActive.length
    ? debtActive
        .map(
          ([person, amount]) =>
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
