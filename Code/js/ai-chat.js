import { appState, triggerRender } from './state.js';
import { supabaseClient } from './supabase.js';
import { persist, saveCloudStateNow } from './storage.js';
import { $, getTodayISO, selectedMonth, money } from './utils.js';
import { addTransaction, deleteTransaction } from './transactions.js';
import { recordRepayment, recordBorrowRepayment, groupDebtsByPerson } from './debts.js';
import {
  addPlannedExpense,
  removePlannedExpense,
  saveBudgetSettings,
  addMonthlyAllowance,
} from './budget.js';
import {
  MC,
  SC,
  setPairMode,
  setManualPairRate,
  maybeRefreshDailyRate,
  currentRate,
  bdt,
} from './currency.js';

const AI_ENDPOINT = '/.netlify/functions/ai-intent';
const PENDING_TTL_MS = 5 * 60 * 1000;
const WELCOME_TEXT =
  'Type in English, বাংলা, Banglish, or 中文. Every change asks for your confirmation first.';
const executedActionIds = new Set();
const inFlightActionIds = new Set();
let chatSessionEpoch = 0;

/**
 * Clear chat history, pending action state, and invalidate in-flight AI responses
 * when signing out or switching accounts.
 */
export function resetAiChatState() {
  chatSessionEpoch += 1;
  executedActionIds.clear();
  inFlightActionIds.clear();
  const log = $('aiChatLog');
  if (log) {
    const welcome = document.createElement('div');
    welcome.className = 'ai-msg ai-msg-bot';
    welcome.textContent = WELCOME_TEXT;
    log.replaceChildren(welcome);
  }
  const input = $('aiChatInput');
  if (input) input.value = '';
  const sendBtn = $('aiChatSend');
  if (sendBtn) sendBtn.disabled = false;
  const panel = $('aiChatPanel');
  if (panel) panel.hidden = true;
  const toggleBtn = $('aiChatToggle');
  if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
}

function makeActionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `act-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function l10n(lang, en, bn, zh) {
  if (lang === 'bn') return bn;
  if (lang === 'zh') return zh;
  return en;
}

function activeLang(detected) {
  if (detected === 'bn' || detected === 'zh' || detected === 'en') return detected;
  return appState.LANG || 'en';
}

function mapCurrencySlot(code) {
  if (!code) return 'RMB';
  const upper = String(code).trim().toUpperCase();
  if (upper === SC().toUpperCase()) return 'BDT';
  if (upper === MC().toUpperCase() || upper === 'CNY' || upper === 'RMB') return 'RMB';
  return 'RMB';
}

export function answerSummaryQuery(intentResult) {
  if (!appState.cloudReady || !appState.activeUserId) {
    return { ok: false, message: 'Please log in first.' };
  }
  const data = (intentResult && intentResult.data) || {};
  const lang = activeLang(intentResult && intentResult.detected_language);
  const topic = data.topic || 'overview';
  const targetDate = data.date || getTodayISO();
  const targetMonth = data.month || targetDate.slice(0, 7) || selectedMonth();
  const allTxs = Array.isArray(appState.state.transactions) ? appState.state.transactions : [];
  const mainCur = MC();
  const fmt = (val) => `${money(val)} ${mainCur} (${bdt(val)})`;

  if (topic === 'today_expenses') {
    const dayExp = allTxs.filter((t) => t.type === 'expense' && t.date === targetDate);
    if (!dayExp.length) {
      return {
        ok: true,
        message: l10n(
          lang,
          `No expenses recorded on ${targetDate}.`,
          `${targetDate} তারিখে কোনো খরচ যোগ করা হয়নি।`,
          `${targetDate} 暂无支出记录。`
        ),
      };
    }
    const total = dayExp.reduce((s, t) => s + Number(t.amount || 0), 0);
    return {
      ok: true,
      message: l10n(
        lang,
        `Expenses on ${targetDate}: ${fmt(total)} (${dayExp.length} item${dayExp.length === 1 ? '' : 's'}).`,
        `${targetDate} তারিখে মোট খরচ: ${fmt(total)} (${dayExp.length}টি এন্ট্রি)।`,
        `${targetDate} 总支出：${fmt(total)}（共 ${dayExp.length} 笔）。`
      ),
    };
  }

  const mTx = allTxs.filter((t) => typeof t.date === 'string' && t.date.slice(0, 7) === targetMonth);
  const inc = mTx.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0);
  const exp = mTx.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount || 0), 0);
  const lent = mTx.filter((t) => t.type === 'loan').reduce((s, t) => s + Number(t.amount || 0), 0);
  const returned = mTx.filter((t) => t.type === 'repayment').reduce((s, t) => s + Number(t.amount || 0), 0);
  const borrowed = mTx.filter((t) => t.type === 'borrow').reduce((s, t) => s + Number(t.amount || 0), 0);
  const borrowPaid = mTx.filter((t) => t.type === 'borrowRepayment').reduce((s, t) => s + Number(t.amount || 0), 0);
  const base = Number((appState.state.settings && appState.state.settings.income) || 0);
  const hasAllowance = mTx.some((t) => t.type === 'income' && t.category === 'Family Allowance');
  const totalIncome = inc + (hasAllowance ? 0 : base);
  const balance = totalIncome + returned + borrowed - exp - lent - borrowPaid;
  const goal = Number((appState.state.settings && appState.state.settings.goal) || 0);

  if (topic === 'month_expenses') {
    if (!mTx.some((t) => t.type === 'expense')) {
      return {
        ok: true,
        message: l10n(
          lang,
          `No expenses recorded for ${targetMonth}.`,
          `${targetMonth} মাসে কোনো খরচ যোগ করা হয়নি।`,
          `${targetMonth} 暂无支出记录。`
        ),
      };
    }
    return {
      ok: true,
      message: l10n(
        lang,
        `Total expenses in ${targetMonth}: ${fmt(exp)}.`,
        `${targetMonth} মাসে মোট খরচ: ${fmt(exp)}।`,
        `${targetMonth} 总支出：${fmt(exp)}。`
      ),
    };
  }

  if (topic === 'month_income') {
    return {
      ok: true,
      message: l10n(
        lang,
        `Income / budget in ${targetMonth}: ${fmt(totalIncome)}.`,
        `${targetMonth} মাসে মোট আয় / বাজেট: ${fmt(totalIncome)}।`,
        `${targetMonth} 收入 / 预算：${fmt(totalIncome)}。`
      ),
    };
  }

  if (topic === 'balance') {
    return {
      ok: true,
      message: l10n(
        lang,
        `Balance left in ${targetMonth}: ${fmt(balance)}.`,
        `${targetMonth} মাসে হাতে অবশিষ্ট: ${fmt(balance)}।`,
        `${targetMonth} 剩余余额：${fmt(balance)}。`
      ),
    };
  }

  if (topic === 'budget') {
    return {
      ok: true,
      message: l10n(
        lang,
        `${targetMonth} budget: Income ${fmt(totalIncome)} · Expenses ${fmt(exp)} · Left ${fmt(balance)} · Savings goal ${money(goal)} ${mainCur}.`,
        `${targetMonth} বাজেট: আয় ${fmt(totalIncome)} · খরচ ${fmt(exp)} · অবশিষ্ট ${fmt(balance)} · সঞ্চয়ের লক্ষ্য ${money(goal)} ${mainCur}।`,
        `${targetMonth} 预算：收入 ${fmt(totalIncome)} · 支出 ${fmt(exp)} · 剩余 ${fmt(balance)} · 储蓄目标 ${money(goal)} ${mainCur}。`
      ),
    };
  }

  if (topic === 'debts') {
    const lentActive = groupDebtsByPerson(allTxs, 'loan', 'repayment').filter((g) => g.amount > 0.001);
    const borrowActive = groupDebtsByPerson(allTxs, 'borrow', 'borrowRepayment').filter((g) => g.amount > 0.001);
    const totalLent = lentActive.reduce((s, g) => s + g.amount, 0);
    const totalBorrow = borrowActive.reduce((s, g) => s + g.amount, 0);
    if (!lentActive.length && !borrowActive.length) {
      return {
        ok: true,
        message: l10n(
          lang,
          'You have no outstanding lent or borrowed debts.',
          'তোমার কোনো বকেয়া পাওনা বা ধার নেই।',
          '当前没有未结清的借出或借入款项。'
        ),
      };
    }
    return {
      ok: true,
      message: l10n(
        lang,
        `Outstanding debts — Receivable (lent): ${fmt(totalLent)} (${lentActive.length}) · To repay (borrowed): ${fmt(totalBorrow)} (${borrowActive.length}).`,
        `বকেয়া হিসাব — পাওনা (ধার দিয়েছ): ${fmt(totalLent)} (${lentActive.length} জন) · দিতে হবে (ধার নিয়েছ): ${fmt(totalBorrow)} (${borrowActive.length} জন)।`,
        `未结清债务 — 应收（借出）：${fmt(totalLent)}（${lentActive.length}人）· 待还（借入）：${fmt(totalBorrow)}（${borrowActive.length}人）。`
      ),
    };
  }

  return {
    ok: true,
    message: l10n(
      lang,
      `${targetMonth} overview — Income: ${fmt(totalIncome)} · Expenses: ${fmt(exp)} · Balance: ${fmt(balance)}.`,
      `${targetMonth} সারসংক্ষেপ — আয়: ${fmt(totalIncome)} · খরচ: ${fmt(exp)} · অবশিষ্ট: ${fmt(balance)}।`,
      `${targetMonth} 概览 — 收入：${fmt(totalIncome)} · 支出：${fmt(exp)} · 余额：${fmt(balance)}。`
    ),
  };
}

export function createPendingAction(intentResult, userId, now = Date.now()) {
  if (!intentResult || typeof intentResult !== 'object') return null;
  if (!userId || intentResult.intent === 'unknown' || intentResult.intent === 'query_summary') return null;
  if (Array.isArray(intentResult.missing_fields) && intentResult.missing_fields.length > 0) {
    return null;
  }
  const snapshot = Object.freeze({
    intent: intentResult.intent,
    detected_language: intentResult.detected_language || 'en',
    data: Object.freeze({ ...(intentResult.data || {}) }),
  });
  return Object.freeze({
    actionId: makeActionId(),
    userId,
    createdAt: now,
    expiresAt: now + PENDING_TTL_MS,
    payload: snapshot,
  });
}

export async function executeConfirmedAction(pending, { now = Date.now(), isTrusted = false } = {}) {
  if (!isTrusted) {
    return { ok: false, error: 'untrusted_event', message: 'User confirmation click required.' };
  }
  if (!pending || !pending.actionId || !pending.payload) {
    return { ok: false, error: 'invalid_action', message: 'No valid pending action.' };
  }
  if (!appState.cloudReady || !appState.activeUserId) {
    return { ok: false, error: 'not_authenticated', message: 'Please log in first.' };
  }
  if (pending.userId !== appState.activeUserId) {
    return { ok: false, error: 'user_mismatch', message: 'Action belongs to a different account.' };
  }
  if (now > pending.expiresAt) {
    return { ok: false, error: 'expired', message: 'This confirmation expired. Please send the request again.' };
  }
  if (executedActionIds.has(pending.actionId) || inFlightActionIds.has(pending.actionId)) {
    return { ok: false, error: 'duplicate', message: 'This action has already been executed.' };
  }

  inFlightActionIds.add(pending.actionId);
  const { intent, data } = pending.payload;
  const today = getTodayISO();
  let res;

  try {
    if (intent === 'add_transaction') {
      res = addTransaction({
        type: data.type || 'expense',
        date: data.date || today,
        category: data.category,
        amount: data.amount,
        currency: mapCurrencySlot(data.currency),
        note: data.note,
        person: data.person,
      });
    } else if (intent === 'delete_transaction') {
      res = deleteTransaction(data.id);
    } else if (intent === 'record_repayment') {
      res = recordRepayment(data.person, data.amount, data.date || today);
    } else if (intent === 'record_borrow_repayment') {
      res = recordBorrowRepayment(data.person, data.amount, data.date || today);
    } else if (intent === 'save_budget_settings') {
      res = saveBudgetSettings({
        currency: mapCurrencySlot(data.currency || appState.state.settings.incomeCurrency),
        income: data.income ?? appState.state.settings.income,
        rate: data.rate ?? currentRate(),
        goal: data.goal ?? appState.state.settings.goal,
        month: data.month || selectedMonth(),
      });
    } else if (intent === 'add_monthly_allowance') {
      res = addMonthlyAllowance(data.month || selectedMonth());
    } else if (intent === 'add_planned_expense') {
      res = addPlannedExpense(data.name, data.amount);
    } else if (intent === 'remove_planned_expense') {
      res = removePlannedExpense(data.name);
    } else if (intent === 'set_rate_mode') {
      const mode = data.mode === 'manual' ? 'manual' : 'auto';
      setPairMode(mode, MC(), SC(), persist);
      triggerRender();
      if (mode === 'auto') {
        maybeRefreshDailyRate({ force: true, persistFn: persist }).catch(() => {});
      }
      res = { ok: true, message: `Exchange rate mode set to ${mode.toUpperCase()}.` };
    } else if (intent === 'set_manual_rate') {
      const from = data.from || MC();
      const to = data.to || SC();
      const ok = setManualPairRate(data.rate, from, to, today);
      if (ok) {
        persist();
        triggerRender();
        res = { ok: true, message: `Manual rate saved: 1 ${from} = ${money(data.rate)} ${to}.` };
      } else {
        res = { ok: false, error: 'invalid_rate', message: 'Invalid exchange rate.' };
      }
    } else if (intent === 'set_currency_pair') {
      const mainCur = data.mainCur || MC();
      const secondCur = data.secondCur || SC();
      if (mainCur === secondCur) {
        res = { ok: false, error: 'same_currency', message: 'Choose two different currencies.' };
      } else {
        appState.state.profile = Object.assign({}, appState.state.profile, { mainCur, secondCur });
        persist();
        triggerRender();
        maybeRefreshDailyRate({ force: false, persistFn: persist }).catch(() => {});
        res = { ok: true, message: `Currency pair updated to ${mainCur} / ${secondCur}.` };
      }
    } else {
      res = { ok: false, error: 'unsupported_intent', message: 'Unsupported action.' };
    }

    if (!res || !res.ok) {
      return res || { ok: false, error: 'action_failed', message: 'Could not complete this action.' };
    }

    // Wait for actual Supabase cloud upsert confirmation before reporting success.
    const cloud = await saveCloudStateNow();
    if (!cloud.ok) {
      return {
        ok: false,
        error: 'cloud_save_failed',
        message: `Saved locally, but cloud sync failed: ${cloud.message}`,
      };
    }

    executedActionIds.add(pending.actionId);
    return res;
  } finally {
    inFlightActionIds.delete(pending.actionId);
  }
}

function summarizeAction(pending) {
  const { intent, detected_language, data } = pending.payload;
  const lang = activeLang(detected_language);
  const rows = [];
  const push = (label, value) => {
    if (value !== undefined && value !== null && String(value) !== '') {
      rows.push([label, String(value)]);
    }
  };
  push(l10n(lang, 'Action', 'কাজ', '操作'), intent.replace(/_/g, ' '));
  if (data.type) push(l10n(lang, 'Type', 'ধরন', '类型'), data.type);
  if (data.person) push(l10n(lang, 'Person', 'ব্যক্তি', '姓名'), data.person);
  if (data.name) push(l10n(lang, 'Item', 'খরচ', '项目'), data.name);
  if (data.amount !== undefined) push(l10n(lang, 'Amount', 'পরিমাণ', '金额'), `${money(data.amount)} ${data.currency || MC()}`);
  if (data.income !== undefined) push(l10n(lang, 'Monthly Income', 'মাসিক আয়', '月收入'), `${money(data.income)} ${data.currency || MC()}`);
  if (data.goal !== undefined) push(l10n(lang, 'Savings Goal', 'সঞ্চয়ের লক্ষ্য', '储蓄目标'), `${money(data.goal)} ${MC()}`);
  if (data.rate !== undefined) push(l10n(lang, 'Rate', 'রেট', '汇率'), money(data.rate));
  if (data.mode) push(l10n(lang, 'Mode', 'মোড', '模式'), data.mode.toUpperCase());
  if (data.mainCur || data.secondCur) push(l10n(lang, 'Pair', 'জোড়া', '货币对'), `${data.mainCur || MC()} / ${data.secondCur || SC()}`);
  if (data.category) push(l10n(lang, 'Category', 'ক্যাটাগরি', '类别'), data.category);
  if (data.date) push(l10n(lang, 'Date', 'তারিখ', '日期'), data.date);
  if (data.month) push(l10n(lang, 'Month', 'মাস', '月份'), data.month);
  if (data.note) push(l10n(lang, 'Note', 'বিবরণ', '备注'), data.note);
  if (data.id !== undefined) push('ID', data.id);
  return rows;
}

function appendMessage(log, role, text) {
  const el = document.createElement('div');
  el.className = `ai-msg ai-msg-${role}`;
  el.textContent = text;
  log.appendChild(el);
  log.scrollTop = log.scrollHeight;
  return el;
}

function renderConfirmationCard(log, pending) {
  const lang = activeLang(pending.payload.detected_language);
  const card = document.createElement('div');
  card.className = 'ai-confirm-card';

  const title = document.createElement('strong');
  title.textContent = l10n(lang, 'Confirm this change?', 'এই পরিবর্তনটি নিশ্চিত করবেন?', '确认执行以下更改吗？');
  card.appendChild(title);

  const list = document.createElement('dl');
  list.className = 'ai-confirm-details';
  summarizeAction(pending).forEach(([k, v]) => {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    list.append(dt, dd);
  });
  card.appendChild(list);

  const actions = document.createElement('div');
  actions.className = 'ai-confirm-actions';

  const confirmBtn = document.createElement('button');
  confirmBtn.type = 'button';
  confirmBtn.className = 'small';
  confirmBtn.textContent = l10n(lang, 'Confirm', 'নিশ্চিত করুন', '确认');

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'secondary small';
  cancelBtn.textContent = l10n(lang, 'Cancel', 'বাতিল', '取消');

  const disableBoth = () => {
    confirmBtn.disabled = true;
    cancelBtn.disabled = true;
  };

  confirmBtn.addEventListener('click', async (event) => {
    if (!event.isTrusted) return;
    disableBoth();
    const epochAtClick = chatSessionEpoch;
    const result = await executeConfirmedAction(pending, { isTrusted: true });
    if (epochAtClick !== chatSessionEpoch) return;
    if (result && result.ok) {
      card.classList.add('is-done');
      appendMessage(
        log,
        'bot',
        result.message || l10n(lang, 'Done. Saved to cloud.', 'হয়েছে। Cloud-এ সেভ হয়েছে।', '已完成并同步到云端。')
      );
    } else {
      card.classList.add('is-error');
      appendMessage(
        log,
        'error',
        (result && result.message) || l10n(lang, 'Could not complete this action.', 'কাজটি সম্পন্ন হয়নি।', '操作失败。')
      );
    }
  });

  cancelBtn.addEventListener('click', () => {
    disableBoth();
    card.classList.add('is-cancelled');
    appendMessage(log, 'bot', l10n(lang, 'Cancelled. No data was changed.', 'বাতিল করা হয়েছে। কোনো ডেটা বদলায়নি।', '已取消，未修改任何数据。'));
  });

  actions.append(confirmBtn, cancelBtn);
  card.appendChild(actions);
  log.appendChild(card);
  log.scrollTop = log.scrollHeight;
}

export function initAiChat() {
  const toggleBtn = $('aiChatToggle');
  const panel = $('aiChatPanel');
  const closeBtn = $('aiChatClose');
  const form = $('aiChatForm');
  const input = $('aiChatInput');
  const sendBtn = $('aiChatSend');
  const log = $('aiChatLog');
  if (!toggleBtn || !panel || !form || !input || !log) return;

  const setOpen = (open) => {
    panel.hidden = !open;
    toggleBtn.setAttribute('aria-expanded', String(open));
    if (open) input.focus();
  };

  toggleBtn.addEventListener('click', () => setOpen(panel.hidden));
  if (closeBtn) closeBtn.addEventListener('click', () => setOpen(false));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const message = input.value.trim();
    if (!message) return;
    if (!appState.cloudReady || !appState.activeUserId) {
      appendMessage(log, 'error', 'Please log in first.');
      return;
    }

    appendMessage(log, 'user', message);
    input.value = '';
    sendBtn.disabled = true;
    const reqEpoch = chatSessionEpoch;
    const reqUserId = appState.activeUserId;

    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (reqEpoch !== chatSessionEpoch || appState.activeUserId !== reqUserId) return;
      const token = session && session.access_token;
      if (!token) {
        appendMessage(log, 'error', 'Session expired. Please log in again.');
        return;
      }

      const res = await fetch(AI_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message, today: getTodayISO() }),
      });

      const body = await res.json().catch(() => ({}));
      if (reqEpoch !== chatSessionEpoch || appState.activeUserId !== reqUserId) return;
      if (!res.ok || !body.ok || !body.result) {
        appendMessage(log, 'error', body.message || `AI request failed (${res.status}).`);
        return;
      }

      const intentResult = body.result;
      const lang = activeLang(intentResult.detected_language);

      if (intentResult.intent === 'query_summary') {
        const answer = answerSummaryQuery(intentResult);
        appendMessage(log, answer.ok ? 'bot' : 'error', answer.message);
        return;
      }

      if (intentResult.intent === 'unknown') {
        appendMessage(
          log,
          'bot',
          l10n(
            lang,
            'I could not match that to a tracker action. Try e.g. "Spent 50 on lunch today".',
            'আমি এটি বুঝতে পারিনি। যেমন লিখুন: "আজকে ৫০ টাকা খাবার খরচ"।',
            '我无法识别该操作，例如请输入：“今天午饭花了50”。'
          )
        );
        return;
      }

      if (Array.isArray(intentResult.missing_fields) && intentResult.missing_fields.length > 0) {
        appendMessage(
          log,
          'bot',
          l10n(
            lang,
            `Please provide: ${intentResult.missing_fields.join(', ')}`,
            `দয়া করে এই তথ্যগুলো দিন: ${intentResult.missing_fields.join(', ')}`,
            `请补充以下信息：${intentResult.missing_fields.join('、')}`
          )
        );
        return;
      }

      const pending = createPendingAction(intentResult, appState.activeUserId);
      if (!pending) {
        appendMessage(log, 'error', 'Could not prepare confirmation card.');
        return;
      }
      renderConfirmationCard(log, pending);
    } catch (_) {
      appendMessage(log, 'error', 'Could not reach AI assistant. Please try again.');
    } finally {
      sendBtn.disabled = false;
      input.focus();
    }
  });
}
