import { EXPENSE_CATS, INCOME_CATS } from './config.js';
import { appState, triggerRender } from './state.js';
import { persist } from './storage.js';
import { $, selectedMonth, formatInputNumber } from './utils.js';
import { tr } from './i18n.js';
import { curCode, toRmb, fromRmb } from './currency.js';

export function nextTransactionId() {
  const maxId = (appState.state.transactions || []).reduce(
    (max, t) => Math.max(max, Number(t && t.id) || 0),
    0
  );
  return Math.max(Date.now(), maxId + 1);
}

export function monthTx() {
  return appState.state.transactions.filter((t) => t.date.slice(0, 7) === selectedMonth());
}

export function fillCats() {
  const typ = $('type').value;
  const cats =
    typ === 'income'
      ? INCOME_CATS
      : typ === 'loan' || typ === 'borrow'
      ? ['Money Lent / Borrowed']
      : EXPENSE_CATS;
  $('category').innerHTML = cats.map((c) => `<option>${c}</option>`).join('');
  $('loanPersonField').style.display = typ === 'loan' || typ === 'borrow' ? 'flex' : 'none';
  $('loanPerson').required = typ === 'loan' || typ === 'borrow';
  $('loanPersonLabel').textContent =
    typ === 'borrow' ? tr('কার কাছ থেকে ধার নিয়েছ?') : tr('কাকে টাকা ধার দিয়েছ?');
  $('amountLabel').textContent = `${tr('পরিমাণ')} (${curCode($('entryCurrency').value)})`;
}

export function addTransaction(payload = {}) {
  const type = String(payload.type || 'expense').trim();
  const allowedTypes = ['expense', 'income', 'loan', 'borrow'];
  if (!allowedTypes.includes(type)) {
    return { ok: false, error: 'invalid_type', message: tr('সঠিক লেনদেনের ধরন নির্বাচন করো।') };
  }
  const entered = Number(payload.amount);
  if (!Number.isFinite(entered) || entered <= 0) {
    return { ok: false, error: 'invalid_amount', message: tr('সঠিক পরিমাণ লিখো।') };
  }
  const date = String(payload.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, error: 'invalid_date', message: tr('সঠিক তারিখ নির্বাচন করো।') };
  }
  const currency = payload.currency === 'BDT' ? 'BDT' : 'RMB';
  const person = String(payload.person || '').trim();
  if ((type === 'loan' || type === 'borrow') && !person) {
    return {
      ok: false,
      error: 'missing_person',
      message: tr(
        type === 'borrow'
          ? 'কার কাছ থেকে ধার নিয়েছ তার নাম লিখো।'
          : 'যাকে টাকা ধার দিয়েছ তার নাম লিখো।'
      ),
    };
  }
  const defaultCats =
    type === 'income'
      ? INCOME_CATS
      : type === 'loan' || type === 'borrow'
      ? ['Money Lent / Borrowed']
      : EXPENSE_CATS;
  const category = String(payload.category || '').trim() || defaultCats[0];
  const note =
    String(payload.note || '').trim() ||
    (type === 'loan'
      ? appState.LANG === 'zh'
        ? `借给 ${person}`
        : appState.LANG === 'en'
        ? `Lent to ${person}`
        : `${person}-কে ধার দেওয়া`
      : type === 'borrow'
      ? appState.LANG === 'zh'
        ? `向 ${person} 借入`
        : appState.LANG === 'en'
        ? `Borrowed from ${person}`
        : `${person}-এর কাছ থেকে ধার নেওয়া`
      : '');

  const tx = {
    id: nextTransactionId(),
    type,
    date,
    category,
    amount: toRmb(entered, currency, date),
    currency,
    originalAmount: entered,
    note,
    person: type === 'loan' || type === 'borrow' ? person : undefined,
  };
  appState.state.transactions.push(tx);
  persist();
  triggerRender();
  return { ok: true, transaction: tx };
}

export function deleteTransaction(id) {
  const numId = Number(id);
  const before = appState.state.transactions.length;
  appState.state.transactions = appState.state.transactions.filter((t) => t.id !== numId);
  if (appState.state.transactions.length === before) {
    return { ok: false, error: 'not_found', message: 'Transaction not found.' };
  }
  persist();
  triggerRender();
  return { ok: true, deletedId: numId };
}

export function removeTx(id) {
  if (confirm(tr('এই লেনদেনটি মুছে ফেলবে?'))) {
    deleteTransaction(id);
  }
}

export function initTransactions() {
  $('type').addEventListener('change', fillCats);
  fillCats();

  $('entryCurrency').addEventListener('change', () => {
    $('amountLabel').textContent = `${tr('পরিমাণ')} (${curCode($('entryCurrency').value)})`;
  });

  $('incomeCurrency').addEventListener('change', () => {
    const cur = $('incomeCurrency').value;
    $('monthlyIncomeLabel').textContent = `${tr('মাসিক আয় / হাতখরচ')} (${curCode(cur)})`;
    $('monthlyIncome').value = formatInputNumber(fromRmb(appState.state.settings.income, cur));
  });

  // Form validation also runs in JavaScript because required hidden fields are not browser-validated.
  $('entryForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const res = addTransaction({
      type: $('type').value,
      date: $('date').value,
      category: $('category').value,
      amount: $('amount').value,
      currency: $('entryCurrency').value,
      note: $('note').value,
      person: $('loanPerson').value,
    });
    if (!res.ok) return alert(res.message);
    $('amount').value = '';
    $('note').value = '';
    $('loanPerson').value = '';
  });

  $('clearForm').onclick = () => {
    $('amount').value = '';
    $('note').value = '';
    $('loanPerson').value = '';
  };
}
