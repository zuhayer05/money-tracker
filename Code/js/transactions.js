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

export function removeTx(id) {
  if (confirm(tr('এই লেনদেনটি মুছে ফেলবে?'))) {
    appState.state.transactions = appState.state.transactions.filter((t) => t.id !== id);
    persist();
    triggerRender();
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
    const entered = Number($('amount').value);
    const currency = $('entryCurrency').value;
    const type = $('type').value;
    const person = $('loanPerson').value.trim();
    const date = $('date').value;
    if (!Number.isFinite(entered) || entered <= 0) return alert(tr('সঠিক পরিমাণ লিখো।'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return alert(tr('সঠিক তারিখ নির্বাচন করো।'));
    if ((type === 'loan' || type === 'borrow') && !person) {
      return alert(
        tr(type === 'borrow' ? 'কার কাছ থেকে ধার নিয়েছ তার নাম লিখো।' : 'যাকে টাকা ধার দিয়েছ তার নাম লিখো।')
      );
    }
    appState.state.transactions.push({
      id: nextTransactionId(),
      type,
      date,
      category: $('category').value,
      amount: toRmb(entered, currency, date),
      currency,
      originalAmount: entered,
      note:
        $('note').value.trim() ||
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
          : ''),
      person: type === 'loan' || type === 'borrow' ? person : undefined,
    });
    persist();
    $('amount').value = '';
    $('note').value = '';
    $('loanPerson').value = '';
    triggerRender();
  });

  $('clearForm').onclick = () => {
    $('amount').value = '';
    $('note').value = '';
    $('loanPerson').value = '';
  };
}
