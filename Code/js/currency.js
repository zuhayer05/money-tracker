import { CURRENCIES } from './config.js';
import { appState, triggerRender } from './state.js';
import { $, validRate, selectedMonth, money } from './utils.js';
import { tr, applyLang } from './i18n.js';

export function curInfo(code) {
  return CURRENCIES.find((c) => c[0] === code) || [code, code, code];
}

export function MC() {
  return (appState.state.profile || {}).mainCur || 'RMB';
}

export function SC() {
  return (appState.state.profile || {}).secondCur || 'BDT';
}

export function MS() {
  return curInfo(MC())[1];
}

export function SS() {
  return curInfo(SC())[1];
}

// Internally 'RMB' = main-currency slot and 'BDT' = secondary-currency slot (keeps old data valid)
export const curCode = (slot) => (slot === 'BDT' ? SC() : MC());
export const curSym = (slot) => (slot === 'BDT' ? SS() : MS());

export function currentRate() {
  return validRate(appState.state.monthRates[selectedMonth()] ?? appState.state.settings.rate);
}

export function rateForDate(date) {
  const month = date ? date.slice(0, 7) : selectedMonth();
  return validRate(appState.state.monthRates[month] ?? appState.state.settings.rate);
}

export function toRmb(amount, currency, date) {
  return currency === 'BDT' ? Number(amount) / rateForDate(date) : Number(amount);
}

export function fromRmb(amount, currency, date) {
  return currency === 'BDT' ? Number(amount) * rateForDate(date) : Number(amount);
}

export function bdt(n) {
  return SS() + money(n * currentRate());
}

export function applyCurrencyLabels() {
  const en = appState.LANG === 'en';
  const mt = `${MC()} (${MS()})`;
  const st = `${SC()} (${SS()})`;
  ['entryCurrency', 'incomeCurrency'].forEach((id) => {
    const sel = $(id);
    if (sel) {
      [...sel.options].forEach((o) => {
        o.textContent = o.value === 'BDT' ? st : mt;
      });
    }
  });
  $('rateLabel').textContent =
    appState.LANG === 'zh'
      ? `1 ${MC()} = 多少 ${SC()}`
      : en
      ? `1 ${MC()} = how many ${SC()}`
      : `১ ${MC()} = কত ${SC()}`;
  $('goalLabel').textContent =
    appState.LANG === 'zh'
      ? `储蓄目标 (${MC()})`
      : en
      ? `Savings goal (${MC()})`
      : `সঞ্চয়ের লক্ষ্য (${MC()})`;
  $('planPickAmt').placeholder = MC();
  $('amountLabel').textContent = `${tr('পরিমাণ')} (${curCode($('entryCurrency').value)})`;
}

export function openCurrencyModal() {
  const opts = CURRENCIES.map(
    (c) => `<option value="${c[0]}" title="${c[2]}">${c[0]} (${c[1]})</option>`
  ).join('');
  $('pmMainCur').innerHTML = opts;
  $('pmSecCur').innerHTML = opts;
  $('pmMainCur').value = MC();
  $('pmSecCur').value = SC();
  $('currencyModal').hidden = false;
  applyLang();
}

export function closeCurrencyModal() {
  $('currencyModal').hidden = true;
}

export function initCurrency(persistFn) {
  $('editCurrencyBtn').addEventListener('click', () => {
    const m = document.querySelector('.profile-menu');
    if (m) m.open = false;
    openCurrencyModal();
  });
  $('cmCancel').onclick = closeCurrencyModal;
  $('currencyModal').addEventListener('click', (e) => {
    if (e.target === $('currencyModal')) closeCurrencyModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('currencyModal').hidden) closeCurrencyModal();
  });
  $('cmSave').onclick = () => {
    const mainCur = $('pmMainCur').value;
    const secondCur = $('pmSecCur').value;
    if (mainCur === secondCur) {
      return alert(
        appState.LANG === 'zh'
          ? '请选择两种不同的货币。'
          : appState.LANG === 'en'
          ? 'Choose two different currencies.'
          : 'দুটি আলাদা মুদ্রা বেছে নাও।'
      );
    }
    appState.state.profile = Object.assign({}, appState.state.profile, { mainCur, secondCur });
    persistFn();
    triggerRender();
    closeCurrencyModal();
  };
}
