import { CURRENCIES } from './config.js';
import { appState, triggerRender } from './state.js';
import { $, validRate, selectedMonth, money, getTodayISO } from './utils.js';
import { tr, applyLang } from './i18n.js';

const EXCHANGE_RATE_API = 'https://open.er-api.com/v6/latest';

// Map app display codes to ISO 4217 codes expected by ExchangeRate-API.
const API_CURRENCY_ALIASES = {
  RMB: 'CNY',
};

let lastFetchNotice = '';
let fetchInFlight = null;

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

export function toApiCurrencyCode(code) {
  const upper = String(code || '').trim().toUpperCase();
  return API_CURRENCY_ALIASES[upper] || upper;
}

export function getPairKey(from = MC(), to = SC()) {
  return `${String(from || '').trim().toUpperCase()}_${String(to || '').trim().toUpperCase()}`;
}

function ensureExchangeStore() {
  if (!appState.state.exchangeRates || typeof appState.state.exchangeRates !== 'object') {
    appState.state.exchangeRates = { pairs: {} };
  }
  if (!appState.state.exchangeRates.pairs || typeof appState.state.exchangeRates.pairs !== 'object') {
    appState.state.exchangeRates.pairs = {};
  }
  return appState.state.exchangeRates;
}

function normalizePairEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const mode = raw.mode === 'manual' ? 'manual' : 'auto';
  const entry = {
    mode,
    autoRate: Number.isFinite(Number(raw.autoRate)) && Number(raw.autoRate) > 0 ? Number(raw.autoRate) : null,
    autoUpdatedAt: raw.autoUpdatedAt || null,
    fetchedDate: raw.fetchedDate || null,
    manualRate: Number.isFinite(Number(raw.manualRate)) && Number(raw.manualRate) > 0 ? Number(raw.manualRate) : null,
    manualUpdatedAt: raw.manualUpdatedAt || null,
  };
  // Backwards-compatibility with earlier single-`rate` cached entries.
  const legacyRate = Number.isFinite(Number(raw.rate)) && Number(raw.rate) > 0 ? Number(raw.rate) : null;
  if (legacyRate !== null) {
    if (raw.source === 'manual' || (raw.mode === 'manual' && raw.source !== 'auto')) {
      if (entry.manualRate === null) {
        entry.manualRate = legacyRate;
        entry.manualUpdatedAt = entry.manualUpdatedAt || raw.updatedAt || null;
      }
    } else if (raw.source === 'auto' || raw.mode === 'auto') {
      if (entry.autoRate === null) {
        entry.autoRate = legacyRate;
        entry.autoUpdatedAt = entry.autoUpdatedAt || raw.updatedAt || null;
      }
    }
  }
  return entry;
}

export function getPairRateEntry(from = MC(), to = SC()) {
  const store = ensureExchangeStore();
  return normalizePairEntry(store.pairs[getPairKey(from, to)]);
}

export function getPairMode(from = MC(), to = SC()) {
  const entry = getPairRateEntry(from, to);
  return entry && entry.mode === 'manual' ? 'manual' : 'auto';
}

export function setPairMode(mode, from = MC(), to = SC(), persistFn = null) {
  const normalized = mode === 'manual' ? 'manual' : 'auto';
  const store = ensureExchangeStore();
  const key = getPairKey(from, to);
  const existing = normalizePairEntry(store.pairs[key]) || {
    mode: normalized,
    autoRate: null,
    autoUpdatedAt: null,
    fetchedDate: null,
    manualRate: null,
    manualUpdatedAt: null,
  };
  // Only change the active mode; never copy autoRate into manualRate or vice versa.
  store.pairs[key] = {
    ...existing,
    mode: normalized,
  };
  if (typeof persistFn === 'function') persistFn();
}

export function setManualPairRate(rate, from = MC(), to = SC(), date = getTodayISO()) {
  const num = Number(rate);
  if (!Number.isFinite(num) || num <= 0) return false;
  const store = ensureExchangeStore();
  const key = getPairKey(from, to);
  const existing = normalizePairEntry(store.pairs[key]) || {
    mode: 'manual',
    autoRate: null,
    autoUpdatedAt: null,
    fetchedDate: null,
    manualRate: null,
    manualUpdatedAt: null,
  };
  // Preserve cached autoRate/autoUpdatedAt/fetchedDate untouched.
  store.pairs[key] = {
    ...existing,
    mode: 'manual',
    manualRate: num,
    manualUpdatedAt: date,
  };
  return true;
}

export function currentRate() {
  const entry = getPairRateEntry(MC(), SC());
  if (entry && entry.mode === 'manual') {
    if (entry.manualRate !== null) return validRate(entry.manualRate);
    // Fallback if user switched to MANUAL before entering a custom rate.
    const monthRate = appState.state.monthRates[selectedMonth()];
    if (monthRate !== undefined && Number(monthRate) > 0) return validRate(monthRate);
    return validRate(appState.state.settings.rate);
  }
  // AUTO mode: always prefer the latest fetched ExchangeRate-API rate over saved monthRates.
  if (entry && entry.autoRate !== null) {
    return validRate(entry.autoRate);
  }
  const monthRate = appState.state.monthRates[selectedMonth()];
  if (monthRate !== undefined && Number(monthRate) > 0) {
    return validRate(monthRate);
  }
  return validRate(appState.state.settings.rate);
}

/**
 * Historical rate lookup for transaction conversion.
 * Always prefers the saved monthly rate for that transaction's month
 * so historical transactions are never recalculated using today's rate.
 */
export function rateForDate(date) {
  const month = date ? date.slice(0, 7) : selectedMonth();
  const monthRate = appState.state.monthRates[month];
  if (monthRate !== undefined && Number(monthRate) > 0) {
    return validRate(monthRate);
  }
  return currentRate();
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

function l10n(en, bn, zh) {
  return appState.LANG === 'zh' ? zh : appState.LANG === 'bn' ? bn : en;
}

function formatApiDate(data) {
  if (data && typeof data.time_last_update_unix === 'number' && Number.isFinite(data.time_last_update_unix)) {
    return new Date(data.time_last_update_unix * 1000).toISOString().slice(0, 10);
  }
  if (data && data.date) return String(data.date).slice(0, 10);
  return getTodayISO();
}

export async function fetchLiveRate(from = MC(), to = SC(), fetchImpl = fetch) {
  const src = String(from || '').trim().toUpperCase();
  const dst = String(to || '').trim().toUpperCase();
  if (!src || !dst) {
    return { ok: false, reason: 'invalid', message: l10n('Invalid currency pair.', 'অবৈধ মুদ্রা জোড়া।', '无效的货币对。') };
  }
  if (src === dst) {
    return { ok: true, rate: 1, date: getTodayISO(), apiFrom: toApiCurrencyCode(src), apiTo: toApiCurrencyCode(dst) };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, reason: 'offline', message: l10n('Offline — using saved rate.', 'অফলাইন — সংরক্ষিত রেট ব্যবহার হচ্ছে।', '离线状态 — 使用已保存汇率。') };
  }

  const apiFrom = toApiCurrencyCode(src);
  const apiTo = toApiCurrencyCode(dst);
  const url = `${EXCHANGE_RATE_API}/${encodeURIComponent(apiFrom)}`;

  try {
    const res = await fetchImpl(url);
    if (!res.ok) {
      if (res.status === 404 || res.status === 422) {
        return {
          ok: false,
          reason: 'unsupported',
          message: l10n(
            `Live rate unavailable for ${src}/${dst}. Switch to MANUAL to enter a rate.`,
            `${src}/${dst}-এর লাইভ রেট পাওয়া যায়নি। MANUAL মোডে রেট বসান।`,
            `${src}/${dst} 暂不支持实时汇率，请切换到手动模式输入。`
          ),
        };
      }
      return {
        ok: false,
        reason: 'http',
        message: l10n(
          `Exchange rate fetch failed (${res.status}). Using saved rate.`,
          `রেট আনা যায়নি (${res.status})। সংরক্ষিত রেট ব্যবহার হচ্ছে।`,
          `获取汇率失败 (${res.status})，使用已保存汇率。`
        ),
      };
    }
    const data = await res.json();
    if (!data || (data.result && data.result !== 'success')) {
      return {
        ok: false,
        reason: 'unsupported',
        message: l10n(
          `Live rate unavailable for ${src}/${dst}. Switch to MANUAL to enter a rate.`,
          `${src}/${dst}-এর লাইভ রেট পাওয়া যায়নি। MANUAL মোডে রেট বসান।`,
          `${src}/${dst} 暂不支持实时汇率，请切换到手动模式输入。`
        ),
      };
    }
    const rate = data.rates ? Number(data.rates[apiTo]) : NaN;
    if (!Number.isFinite(rate) || rate <= 0) {
      return {
        ok: false,
        reason: 'unsupported',
        message: l10n(
          `Live rate unavailable for ${src}/${dst}. Switch to MANUAL to enter a rate.`,
          `${src}/${dst}-এর লাইভ রেট পাওয়া যায়নি। MANUAL মোডে রেট বসান।`,
          `${src}/${dst} 暂不支持实时汇率，请切换到手动模式输入。`
        ),
      };
    }
    return { ok: true, rate, date: formatApiDate(data), apiFrom, apiTo, provider: 'open.er-api.com' };
  } catch (_) {
    return {
      ok: false,
      reason: 'network',
      message: l10n(
        'Could not reach exchange rate service. Using saved rate.',
        'রেট সার্ভিসে সংযোগ হয়নি। সংরক্ষিত রেট ব্যবহার হচ্ছে।',
        '无法连接汇率服务，使用已保存汇率。'
      ),
    };
  }
}

export async function maybeRefreshDailyRate(options = {}) {
  const { force = false, persistFn = null, fetchImpl = fetch } = options;
  const from = MC();
  const to = SC();
  const key = getPairKey(from, to);
  const today = getTodayISO();
  const existing = getPairRateEntry(from, to);

  // Never fetch or overwrite when in MANUAL mode.
  if (existing && existing.mode === 'manual') {
    lastFetchNotice = '';
    renderRateStatus();
    return { ok: true, skipped: 'manual', pairKey: key, rate: existing.manualRate, mode: 'manual' };
  }

  // Auto mode refreshes at most once per calendar day unless forced.
  if (!force && existing && existing.fetchedDate === today && existing.autoRate !== null) {
    lastFetchNotice = '';
    renderRateStatus();
    return { ok: true, skipped: 'cached', pairKey: key, rate: validRate(existing.autoRate), mode: 'auto' };
  }

  if (fetchInFlight && !force) return fetchInFlight;

  const task = (async () => {
    const result = await fetchLiveRate(from, to, fetchImpl);
    if (result.ok) {
      const store = ensureExchangeStore();
      const latest = normalizePairEntry(store.pairs[key]) || {
        mode: 'auto',
        autoRate: null,
        autoUpdatedAt: null,
        fetchedDate: null,
        manualRate: null,
        manualUpdatedAt: null,
      };
      // Always store the fetched rate in autoRate; never overwrite manualRate or force mode back to auto.
      store.pairs[key] = {
        ...latest,
        autoRate: Number(result.rate.toFixed(6)),
        autoUpdatedAt: result.date || today,
        fetchedDate: today,
      };
      if (latest.mode === 'manual') {
        lastFetchNotice = '';
        renderRateStatus();
        return { ok: true, skipped: 'manual', pairKey: key, rate: latest.manualRate, mode: 'manual' };
      }
      lastFetchNotice = '';
      if (typeof persistFn === 'function') persistFn();
      renderRateStatus();
      triggerRender();
      return {
        ok: true,
        pairKey: key,
        rate: store.pairs[key].autoRate,
        updatedAt: store.pairs[key].autoUpdatedAt,
        mode: 'auto',
      };
    }
    lastFetchNotice = result.message || '';
    renderRateStatus();
    return { ok: false, pairKey: key, reason: result.reason, message: result.message, mode: 'auto' };
  })();

  fetchInFlight = task;
  try {
    return await task;
  } finally {
    if (fetchInFlight === task) fetchInFlight = null;
  }
}

export function renderRateStatus() {
  const statusEl = $('rateStatusText');
  const badgeEl = $('rateModeBadge');
  const autoBtn = $('rateModeAuto');
  const manualBtn = $('rateModeManual');
  const refreshBtn = $('rateRefreshBtn');
  const noticeEl = $('rateFetchMsg');
  if (!statusEl) return;

  const from = MC();
  const to = SC();
  const entry = getPairRateEntry(from, to);
  const mode = entry && entry.mode === 'manual' ? 'manual' : 'auto';
  const hasAuto = Boolean(entry && entry.autoRate !== null);
  const hasManual = Boolean(entry && entry.manualRate !== null);
  const rate = currentRate();

  let badgeText = 'SAVED';
  let sourceLabel = l10n('Saved', 'সংরক্ষিত', '已保存');
  let updated = l10n('Saved', 'সংরক্ষিত', '已保存');
  let isLiveAuto = false;

  if (mode === 'manual') {
    badgeText = 'MANUAL';
    sourceLabel = hasManual
      ? l10n('Manual', 'ম্যানুয়াল', '手动')
      : l10n('Enter manual rate', 'ম্যানুয়াল রেট দিন', '请输入手动汇率');
    updated = hasManual && entry.manualUpdatedAt ? entry.manualUpdatedAt : sourceLabel;
  } else if (hasAuto) {
    badgeText = 'AUTO';
    sourceLabel = 'ExchangeRate-API';
    updated = entry.autoUpdatedAt || getTodayISO();
    isLiveAuto = true;
  }

  if (badgeEl) {
    badgeEl.textContent = badgeText;
    badgeEl.classList.toggle('manual', !isLiveAuto);
  }
  statusEl.textContent = l10n(
    `1 ${from} = ${money(rate)} ${to} · ${sourceLabel} · ${updated}`,
    `১ ${from} = ${money(rate)} ${to} · ${sourceLabel} · ${updated}`,
    `1 ${from} = ${money(rate)} ${to} · ${sourceLabel} · ${updated}`
  );
  if (autoBtn) {
    autoBtn.classList.toggle('on', mode === 'auto');
    autoBtn.setAttribute('aria-pressed', String(mode === 'auto'));
  }
  if (manualBtn) {
    manualBtn.classList.toggle('on', mode === 'manual');
    manualBtn.setAttribute('aria-pressed', String(mode === 'manual'));
  }
  if (refreshBtn) {
    refreshBtn.disabled = mode === 'manual';
  }
  if (noticeEl) {
    noticeEl.textContent = lastFetchNotice;
    noticeEl.hidden = !lastFetchNotice;
  }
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
  renderRateStatus();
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
    lastFetchNotice = '';
    persistFn();
    triggerRender();
    closeCurrencyModal();
    maybeRefreshDailyRate({ force: false, persistFn });
  };

  const autoBtn = $('rateModeAuto');
  const manualBtn = $('rateModeManual');
  const refreshBtn = $('rateRefreshBtn');

  if (autoBtn) {
    autoBtn.addEventListener('click', () => {
      setPairMode('auto', MC(), SC(), persistFn);
      lastFetchNotice = '';
      triggerRender();
      maybeRefreshDailyRate({ force: true, persistFn });
    });
  }
  if (manualBtn) {
    manualBtn.addEventListener('click', () => {
      setPairMode('manual', MC(), SC(), persistFn);
      lastFetchNotice = '';
      triggerRender();
      if ($('rate')) $('rate').focus();
    });
  }
  if (refreshBtn) {
    refreshBtn.addEventListener('click', async () => {
      refreshBtn.disabled = true;
      try {
        await maybeRefreshDailyRate({ force: true, persistFn });
      } finally {
        renderRateStatus();
      }
    });
  }
}
