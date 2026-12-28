import { DEFAULT_PLANNED, EXPENSE_CATS } from './config.js';
import { appState, triggerRender } from './state.js';
import { persist } from './storage.js';
import { $, escapeHtml, money, selectedMonth } from './utils.js';
import { tr } from './i18n.js';
import { MC, SC, fromRmb, setManualPairRate } from './currency.js';
import { nextTransactionId } from './transactions.js';

export function getPlanned() {
  return Array.isArray(appState.state.planned) ? appState.state.planned : DEFAULT_PLANNED;
}

export function renderPlanAdd(PL) {
  const editing = !$('plannedEditor').hidden;
  $('plannedAdd').hidden = editing;
  $('plannedActions').hidden = editing || PL.length === 0;
  if (editing) return;
  const used = PL.map((p) => p[0]);
  const sel = $('planPickCat');
  const prev = sel.value;
  sel.innerHTML =
    `<option value="">${tr('-- খরচ নির্বাচন করো --')}</option>` +
    EXPENSE_CATS.filter((c) => !used.includes(c))
      .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
      .join('') +
    `<option value="__custom__">${tr('+ নিজের খরচের নাম লিখো…')}</option>`;
  if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
  $('planPickBtn').textContent = tr('+ যোগ করো');
}

export function renderPlannedList() {
  const PL = getPlanned();
  renderPlanAdd(PL);
  const totalPlanned = PL.reduce((s, p) => s + (Number(p[1]) || 0), 0);
  $('plannedList').innerHTML =
    (PL.length
      ? PL.map(
          ([name, val]) =>
            `<div class="barrow"><div class="barhead"><span>${escapeHtml(name)}</span><strong>${money(val)} ${MC()}</strong></div><div class="track"><div class="fill" style="width:${
              totalPlanned ? (val / totalPlanned) * 100 : 0
            }%"></div></div></div>`
        ).join('')
      : `<div class="plan-empty">${tr('কোনো পরিকল্পিত খরচ নেই। নিচের বোতাম দিয়ে যোগ করো।')}</div>`) +
    `<div class="barhead" style="margin-top:15px"><strong>${tr('মোট পরিকল্পিত খরচ')}</strong><strong>${money(totalPlanned)} ${MC()}</strong></div>`;
}

function planCatOptions(sel) {
  const list = EXPENSE_CATS.includes(sel) ? EXPENSE_CATS : [sel, ...EXPENSE_CATS];
  return (
    list
      .map(
        (c) =>
          `<option value="${escapeHtml(c)}" ${c === sel ? 'selected' : ''}>${escapeHtml(c)}</option>`
      )
      .join('') + `<option value="__custom__">${tr('+ নিজের খরচের নাম লিখো…')}</option>`
  );
}

function planDraftTotal() {
  return appState.planDraft.reduce((s, p) => s + (Number(p[1]) || 0), 0);
}

export function openPlanEditor() {
  appState.planDraft = getPlanned().map((p) => [p[0], Number(p[1]) || 0]);
  $('plannedEditor').hidden = false;
  $('plannedActions').hidden = true;
  $('plannedAdd').hidden = true;
  renderPlanEditor();
}

export function closePlanEditor() {
  appState.planDraft = null;
  $('plannedEditor').hidden = true;
  $('plannedActions').hidden = getPlanned().length === 0;
  $('plannedAdd').hidden = false;
}

export function renderPlanEditor() {
  if (!appState.planDraft) return;
  const rows = appState.planDraft.length
    ? appState.planDraft
        .map(
          (p, i) =>
            `<div class="plan-row"><select data-plan-cat="${i}" aria-label="${tr('ক্যাটাগরি')}">${planCatOptions(
              p[0]
            )}</select><input data-plan-amt="${i}" type="number" min="0" step="0.01" value="${
              p[1]
            }" aria-label="${tr('পরিমাণ')} (${MC()})"><button class="danger small" type="button" data-plan-del="${i}" aria-label="${tr('মুছুন')}">✕</button></div>`
        )
        .join('')
    : `<div class="plan-empty">${tr('কোনো পরিকল্পিত খরচ নেই। নিচের বোতাম দিয়ে যোগ করো।')}</div>`;
  $('plannedEditor').innerHTML =
    rows +
    `<div class="plan-total"><span>${tr('মোট পরিকল্পিত খরচ')}</span><strong id="planDraftTotal">${money(
      planDraftTotal()
    )} ${MC()}</strong></div><div class="actions"><button class="secondary small" type="button" id="planAdd">${tr(
      '+ খরচ যোগ করো'
    )}</button><button class="secondary small" type="button" id="planReset">${tr(
      'ডিফল্টে ফেরাও'
    )}</button></div><div class="actions"><button type="button" id="planSave">${tr(
      'সেভ করো'
    )}</button><button class="secondary" type="button" id="planCancel">${tr(
      'বাতিল'
    )}</button></div>`;

  $('plannedEditor')
    .querySelectorAll('[data-plan-cat]')
    .forEach((el) => {
      el.onchange = () => {
        const i = Number(el.dataset.planCat);
        if (el.value === '__custom__') {
          const name = (prompt(tr('খরচের নাম লিখো')) || '').trim();
          if (name) appState.planDraft[i][0] = name;
          renderPlanEditor();
        } else {
          appState.planDraft[i][0] = el.value;
        }
      };
    });
  $('plannedEditor')
    .querySelectorAll('[data-plan-amt]')
    .forEach((el) => {
      el.oninput = () => {
        appState.planDraft[Number(el.dataset.planAmt)][1] = Math.max(0, Number(el.value) || 0);
        $('planDraftTotal').textContent = `${money(planDraftTotal())} ${MC()}`;
      };
    });
  $('plannedEditor')
    .querySelectorAll('[data-plan-del]')
    .forEach((el) => {
      el.onclick = () => {
        appState.planDraft.splice(Number(el.dataset.planDel), 1);
        renderPlanEditor();
      };
    });
  $('planAdd').onclick = () => {
    const used = appState.planDraft.map((p) => p[0]);
    appState.planDraft.push([EXPENSE_CATS.find((c) => !used.includes(c)) || 'Other', 0]);
    renderPlanEditor();
  };
  $('planReset').onclick = () => {
    if (confirm(tr('এই ডিফল্ট তালিকায় ফিরে যাবে। নিশ্চিত?'))) {
      appState.planDraft = DEFAULT_PLANNED.map((p) => [p[0], p[1]]);
      renderPlanEditor();
    }
  };
  $('planSave').onclick = () => {
    appState.state.planned = appState.planDraft
      .filter((p) => String(p[0]).trim())
      .map((p) => [String(p[0]).trim(), Number(p[1]) || 0]);
    persist();
    closePlanEditor();
    triggerRender();
  };
  $('planCancel').onclick = closePlanEditor;
}

export function syncAllowance(m) {
  const cur = appState.state.settings.incomeCurrency || 'RMB';
  const inRmb = Number(appState.state.settings.income) || 0;
  const fam = appState.state.transactions.filter(
    (t) => t.type === 'income' && t.category === 'Family Allowance' && t.date.slice(0, 7) === m
  );
  const target =
    fam.find((t) => t.isBase) ||
    fam.find((t) => /মাসিক হাতখরচ|Monthly allowance/.test(t.note || '')) ||
    (fam.length === 1 ? fam[0] : null);
  if (!target) return;
  target.amount = inRmb;
  target.currency = cur;
  target.originalAmount = fromRmb(inRmb, cur, target.date);
  target.isBase = true;
}

export function addPlannedExpense(name, amount) {
  const cleanName = String(name || '').trim();
  if (!cleanName) {
    return { ok: false, error: 'missing_name', message: tr('আগে একটি খরচ নির্বাচন করো।') };
  }
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    return { ok: false, error: 'invalid_amount', message: tr('সঠিক পরিমাণ লিখো।') };
  }
  const list = getPlanned().map((p) => [p[0], Number(p[1]) || 0]);
  const ex = list.find((p) => p[0] === cleanName);
  if (ex) ex[1] += amt;
  else list.push([cleanName, amt]);
  appState.state.planned = list;
  persist();
  triggerRender();
  return { ok: true, name: cleanName, amount: ex ? ex[1] : amt, planned: list };
}

export function removePlannedExpense(name) {
  const cleanName = String(name || '').trim();
  if (!cleanName) {
    return { ok: false, error: 'missing_name', message: tr('আগে একটি খরচ নির্বাচন করো।') };
  }
  const list = getPlanned().map((p) => [p[0], Number(p[1]) || 0]);
  const next = list.filter((p) => p[0] !== cleanName);
  if (next.length === list.length) {
    return { ok: false, error: 'not_found', message: 'Planned expense not found.' };
  }
  appState.state.planned = next;
  persist();
  triggerRender();
  return { ok: true, removed: cleanName, planned: next };
}

export function saveBudgetSettings(payload = {}) {
  const month =
    payload.month && /^\d{4}-\d{2}$/.test(payload.month) ? payload.month : selectedMonth();
  const currency = payload.currency === 'BDT' ? 'BDT' : 'RMB';
  const income = Number(payload.income ?? 0);
  const newRate = Number(payload.rate);
  const goal = Number(payload.goal ?? 0);

  if (!Number.isFinite(income) || income < 0 || !Number.isFinite(goal) || goal < 0) {
    return {
      ok: false,
      error: 'invalid_budget',
      message:
        appState.LANG === 'zh'
          ? '收入和储蓄目标必须大于或等于 0。'
          : appState.LANG === 'en'
          ? 'Income and savings goal must be zero or greater.'
          : 'আয় ও সঞ্চয়ের লক্ষ্য শূন্য বা তার বেশি হতে হবে।',
    };
  }
  if (!Number.isFinite(newRate) || newRate <= 0) {
    return {
      ok: false,
      error: 'invalid_rate',
      message:
        appState.LANG === 'zh'
          ? '汇率必须大于 0。'
          : appState.LANG === 'en'
          ? 'Exchange rate must be greater than zero.'
          : 'বিনিময় হার শূন্যের বেশি হতে হবে।',
    };
  }

  appState.state.monthRates[month] = newRate;
  setManualPairRate(newRate, MC(), SC());
  appState.state.settings.income = currency === 'BDT' ? income / newRate : income;
  appState.state.settings.incomeCurrency = currency;
  appState.state.settings.goal = goal;
  appState.state.settings.saved = true;
  syncAllowance(month);
  persist();
  triggerRender();
  return {
    ok: true,
    month,
    currency,
    income: appState.state.settings.income,
    rate: newRate,
    goal,
    message:
      appState.LANG === 'zh'
        ? `${month} 的设置已保存。基础预算已换算为 ${MC()} 并保存。`
        : appState.LANG === 'en'
        ? `Settings for ${month} saved. The base budget has been converted to ${MC()} and stored.`
        : `${month} মাসের সেটিংস সেভ হয়েছে। বাজেটের মূল হিসাব ${MC()}-তে রূপান্তর করে রাখা হয়েছে।`,
  };
}

export function addMonthlyAllowance(month = null) {
  const m = month && /^\d{4}-\d{2}$/.test(month) ? month : selectedMonth();
  if (!(Number(appState.state.settings.income) > 0)) {
    return {
      ok: false,
      error: 'no_income',
      message:
        appState.LANG === 'zh'
          ? '请先填写每月收入并保存设置。'
          : appState.LANG === 'en'
          ? 'Enter your monthly income and save settings first.'
          : 'আগে মাসিক আয় লিখে সেটিংস সেভ করো।',
    };
  }
  if (
    appState.state.transactions.some(
      (t) => t.type === 'income' && t.category === 'Family Allowance' && t.date.slice(0, 7) === m
    )
  ) {
    return {
      ok: false,
      error: 'already_added',
      message: tr('এই মাসের Family Allowance ইতিমধ্যে যোগ করা আছে।'),
    };
  }
  const tx = {
    id: nextTransactionId(),
    type: 'income',
    date: `${m}-01`,
    category: 'Family Allowance',
    amount: Number(appState.state.settings.income) || 0,
    currency: appState.state.settings.incomeCurrency || 'RMB',
    originalAmount: fromRmb(
      Number(appState.state.settings.income) || 0,
      appState.state.settings.incomeCurrency || 'RMB'
    ),
    note: tr('মাসিক হাতখরচ'),
    isBase: true,
  };
  appState.state.transactions.push(tx);
  persist();
  triggerRender();
  return {
    ok: true,
    transaction: tx,
    message: tr('এই মাসের আয় যোগ হয়েছে। মনে রেখো, উপরের বাজেটের সঙ্গে এই আয় যোগ হবে।'),
  };
}

export function initBudget() {
  $('planPickBtn').onclick = () => {
    let name = $('planPickCat').value;
    if (!name) return alert(tr('আগে একটি খরচ নির্বাচন করো।'));
    if (name === '__custom__') {
      name = (prompt(tr('খরচের নাম লিখো')) || '').trim();
      if (!name) return;
    }
    const res = addPlannedExpense(name, $('planPickAmt').value);
    if (!res.ok) return alert(res.message);
    $('planPickAmt').value = '';
    $('planPickCat').value = '';
  };

  $('editPlanned').addEventListener('click', openPlanEditor);

  $('saveSettings').onclick = () => {
    const res = saveBudgetSettings({
      currency: $('incomeCurrency').value,
      income: $('monthlyIncome').value || 0,
      rate: $('rate').value,
      goal: $('savingGoal').value || 0,
      month: selectedMonth(),
    });
    alert(res.message);
  };

  $('addAllowance').onclick = () => {
    const res = addMonthlyAllowance(selectedMonth());
    alert(res.message);
  };
}
