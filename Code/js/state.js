import { PAGE_SIZES } from './config.js';
import { getToday } from './utils.js';

export function normalizeState(d) {
  const obj = d && typeof d === 'object' ? d : {};
  obj.settings = Object.assign(
    { income: 0, rate: 20, goal: 0, incomeCurrency: 'RMB' },
    obj.settings || {}
  );
  obj.transactions = Array.isArray(obj.transactions)
    ? obj.transactions.filter((t) => t && typeof t.date === 'string')
    : [];
  obj.monthRates = obj.monthRates && typeof obj.monthRates === 'object' ? obj.monthRates : {};
  const rawEr = obj.exchangeRates && typeof obj.exchangeRates === 'object' ? obj.exchangeRates : {};
  obj.exchangeRates = {
    pairs: rawEr.pairs && typeof rawEr.pairs === 'object' ? rawEr.pairs : {},
  };
  obj.profile = Object.assign(
    { nickname: '', avatar: '', mainCur: 'RMB', secondCur: 'BDT' },
    obj.profile && typeof obj.profile === 'object' ? obj.profile : {}
  );
  // Old builds stored the 750 / 75 defaults for fresh accounts.
  // If the budget was never saved by the user, reset it to 0.
  if (!obj.settings.saved && Number(obj.settings.income) === 750 && Number(obj.settings.goal) === 75) {
    obj.settings.income = 0;
    obj.settings.goal = 0;
  }
  if (obj.planned !== undefined && !Array.isArray(obj.planned)) {
    delete obj.planned;
  }
  return obj;
}

let initialPageSize = 10;
try {
  const v = Number(localStorage.getItem('zuhayer_page_size'));
  if (PAGE_SIZES.includes(v)) initialPageSize = v;
} catch (_) {}

let initialLang = 'en';
try {
  const savedLang = localStorage.getItem('zuhayer_lang');
  if (savedLang === 'bn' || savedLang === 'zh' || savedLang === 'en') {
    initialLang = savedLang;
  }
} catch (_) {}

const now = getToday();

export const appState = {
  KEY: 'joha_money_tracker_v1',
  activeUserId: null,
  activeEmail: '',
  themeKey: 'zuhayer_theme_guest',
  state: normalizeState({}),
  cloudReady: false,
  cloudChannel: null,
  cloudSaveTimer: null,
  cloudBooting: false,
  LANG: initialLang,
  smartRows: [],
  pageSize: initialPageSize,
  histPage: 1,
  histKey: '',
  mcMode: 'month',
  mcYear: null,
  planDraft: null,
  pmAvatar: '',
  calendarView: new Date(now.getFullYear(), now.getMonth(), 1),
  recoveryMode: /type=recovery/.test(location.hash),
  recoveryExpired: /error_code=otp_expired|error_description=.*expired/i.test(location.hash),
};

let renderFn = () => {};

export function setRenderFn(fn) {
  renderFn = fn;
}

export function triggerRender() {
  renderFn();
}
