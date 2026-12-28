import { EXPENSE_CATS, INCOME_CATS } from './config.js';
import { appState, triggerRender } from './state.js';
import { persist } from './storage.js';
import { $, escapeHtml, money, selectedMonth } from './utils.js';
import { tr, applyLang } from './i18n.js';
import { MC, SC, MS, SS, curCode, currentRate, rateForDate, toRmb } from './currency.js';
import { monthTx, nextTransactionId } from './transactions.js';

export function parseSmartLine(line) {
  let raw = line.trim();
  if (!raw) return null;
  const date = $('smartDate').value;
  const head = raw.match(
    /^(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(.+)$/i
  );
  if (head) raw = head[3].trim();

  const income = raw.match(/^(ammu|ammi|family|allowance)\s+([\d.]+)\s*k\b/i);
  if (income) {
    const bdtAmount = Number(income[2]) * 1000;
    return {
      type: 'income',
      date,
      category: 'Family Allowance',
      amount: bdtAmount / currentRate(),
      currency: 'BDT',
      originalAmount: bdtAmount,
      note:
        appState.LANG === 'zh'
          ? `来自 Ammu ${SS()}${money(bdtAmount)}（汇率 ${currentRate()}）`
          : appState.LANG === 'en'
          ? `From Ammu ${SS()}${money(bdtAmount)} (rate ${currentRate()})`
          : `Ammu থেকে ${SS()}${money(bdtAmount)} (রেট ${currentRate()})`,
      raw,
      review: false,
    };
  }

  const borrowMatch = raw.match(/^borrow\s+([A-Z][a-z]+)\s+(.+)$/i);
  const personMatch =
    raw.match(/^(fardin|ahad)\s+(.+)$/i) || raw.match(/^loan\s+([A-Z][a-z]+)\s+(.+)$/i);
  const calc = raw.match(/=\s*([\d.]+)\s*$/);
  const expression = raw.match(/([\d.]+)\s*[*x×]\s*([\d.]+)/i);
  const subtract = raw.match(/([\d.]+)\s*-\s*([\d.]+)/);
  let amount = calc
    ? Number(calc[1])
    : expression
    ? Number(expression[1]) * Number(expression[2])
    : subtract
    ? Number((Number(subtract[1]) - Number(subtract[2])).toFixed(2))
    : null;
  if (amount === null) {
    const nums = raw.match(/(\d+(?:\.\d+)?)(?:\s*k)?\s*$/i);
    if (nums) amount = Number(nums[1]) * (/k$/i.test(raw) ? 1000 : 1);
  }
  if (!amount || !Number.isFinite(amount)) {
    return { type: 'skip', raw, reason: 'পরিমাণ বোঝা যায়নি', review: true };
  }
  if (borrowMatch) {
    const person = borrowMatch[1];
    const detail = borrowMatch[2];
    return {
      type: 'borrow',
      date,
      category: 'Money Lent / Borrowed',
      amount,
      note: detail.replace(/[\d.*x×=\-\s]+$/, '').trim() || detail,
      person,
      raw,
      review: false,
    };
  }
  if (personMatch) {
    let person = personMatch[1].toLowerCase();
    person = person.charAt(0).toUpperCase() + person.slice(1);
    let detail = personMatch[2];
    if (/^loan\s/i.test(raw)) {
      const m = raw.match(/^loan\s+\S+\s+(.+)$/i);
      detail = m ? m[1] : detail;
    }
    return {
      type: 'loan',
      date,
      category: 'Money Lent',
      amount,
      note: detail.replace(/[\d.*x×=\-\s]+$/, '').trim() || detail,
      person,
      raw,
      review: false,
    };
  }

  const low = raw.toLowerCase();
  let category = 'Grocery / Bazar';
  let review = false;
  if (/\b(sim|top.?up)\b/i.test(low)) category = 'SIM Top-up';
  else if (/electric|current|বিদ্যুৎ/i.test(low)) category = 'Current';
  else if (/water|পানি/i.test(low)) category = 'Water';
  else if (/wash|laundry/i.test(low)) category = 'Washing';
  else if (/vpn/i.test(low)) category = 'VPN';
  else if (/scooter/i.test(low)) category = 'Scooter';
  else if (/weekend|bbq|barbecue|outing|event|hangout|restaurant|cafe|কাচ্চি|রেস্টুরেন্ট/i.test(low))
    category = 'Weekend';
  else if (/friday/i.test(low)) category = 'Friday';
  else if (/bike.?package|package/i.test(low)) category = 'Bike Package';
  else if (/ruti.?maker|kitchen|utensil/i.test(low)) category = 'Kitchen / Household';
  else if (/^\d+(?:\.\d+)?$/.test(low) || /dune/i.test(low)) {
    category = 'Other / Review';
    review = true;
  }
  return {
    type: 'expense',
    date,
    category,
    amount,
    note: raw.replace(/[\d.*x×=\-\s]+$/, '').trim(),
    raw,
    review,
  };
}

export function renderSmartPreview() {
  $('smartPreview').innerHTML =
    `<p class="hint"><strong>${tr('নির্বাচিত তারিখ')}: ${escapeHtml(
      $('smartDate').value
    )}</strong> • ${tr(
      'প্রতিটি লাইনের ক্যাটাগরি, মুদ্রা ও পরিমাণ Import-এর আগে বদলাতে পারবে।'
    )}</p>` +
    appState.smartRows
      .map(
        (r, i) =>
          `<div style="padding:10px 0;border-bottom:1px solid var(--line);font-size:12px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><strong>${escapeHtml(
            r.raw
          )}</strong><div style="text-align:right"><strong>${
            r.type === 'skip' ? 'SKIP' : `${money(r.amount)} ${MC()}`
          }</strong>${
            r.type !== 'skip' && r.currency === 'BDT'
              ? `<div style="font-size:10px;font-weight:400;opacity:.65;margin-top:2px">${SS()}${money(
                  r.originalAmount ?? r.amount * rateForDate(r.date)
                )} ${SC()}</div>`
              : ''
          }</div></div><div class="formgrid" style="margin-top:8px"><div class="field"><label>ক্যাটাগরি / ধরন</label><select data-smart-category="${i}">${(r.type ===
          'income'
            ? INCOME_CATS
            : r.type === 'loan' || r.type === 'borrow'
            ? ['Money Lent / Borrowed']
            : EXPENSE_CATS
          )
            .map(
              (c) =>
                `<option value="${escapeHtml(c)}" ${
                  c === (r.category || '') ? 'selected' : ''
                }>${escapeHtml(c)}</option>`
            )
            .join('')}</select></div><div class="field"><label>মুদ্রা</label><select data-smart-currency="${i}"><option value="RMB" ${
            r.currency !== 'BDT' ? 'selected' : ''
          }>${MC()} (${MS()})</option><option value="BDT" ${
            r.currency === 'BDT' ? 'selected' : ''
          }>${SC()} (${SS()})</option></select></div><div class="field"><label>পরিমাণ (<span data-smart-unit="${i}">${curCode(
            r.currency || 'RMB'
          )}</span>)</label><input data-smart-amount="${i}" type="number" min="0.01" step="0.01" value="${
            r.originalAmount ?? (r.currency === 'BDT' ? r.amount * currentRate() : r.amount)
          }"></div><div class="field"><label>লেনদেনের ধরন</label><select data-smart-type="${i}"><option value="expense" ${
            r.type === 'expense' ? 'selected' : ''
          }>খরচ</option><option value="income" ${
            r.type === 'income' ? 'selected' : ''
          }>আয়</option><option value="loan" ${
            r.type === 'loan' ? 'selected' : ''
          }>ধার দিয়েছি</option><option value="borrow" ${
            r.type === 'borrow' ? 'selected' : ''
          }>ধার নিয়েছি</option><option value="skip" ${
            r.type === 'skip' ? 'selected' : ''
          }>বাদ দাও</option></select></div></div><div style="color:var(--muted);margin-top:5px">${
            r.review ? tr('যাচাই প্রয়োজন') : ''
          } ${r.person ? '• ' + escapeHtml(r.person) : ''}</div></div>`
      )
      .join('') +
    `<div class="actions"><button id="confirmSmart" type="button">Confirm & Import</button></div>`;

  applyLang();

  $('smartPreview')
    .querySelectorAll('[data-smart-category]')
    .forEach((el) => {
      el.onchange = () => {
        const i = Number(el.dataset.smartCategory);
        appState.smartRows[i].category = el.value;
      };
    });
  $('smartPreview')
    .querySelectorAll('[data-smart-currency]')
    .forEach((el) => {
      el.onchange = () => {
        const i = Number(el.dataset.smartCurrency);
        const r = appState.smartRows[i];
        let typed = Number(document.querySelector(`[data-smart-amount="${i}"]`).value);
        if (!Number.isFinite(typed) || typed <= 0) {
          typed = Number(r.originalAmount ?? r.amount) || 0;
        }
        r.currency = el.value;
        r.originalAmount = typed;
        r.amount = toRmb(typed, el.value, r.date);
        renderSmartPreview();
      };
    });
  $('smartPreview')
    .querySelectorAll('[data-smart-amount]')
    .forEach((el) => {
      el.onchange = () => {
        const i = Number(el.dataset.smartAmount);
        const r = appState.smartRows[i];
        r.originalAmount = Number(el.value);
        r.amount = toRmb(r.originalAmount, r.currency || 'RMB', r.date);
        renderSmartPreview();
      };
    });
  $('smartPreview')
    .querySelectorAll('[data-smart-type]')
    .forEach((el) => {
      el.onchange = () => {
        const i = Number(el.dataset.smartType);
        const r = appState.smartRows[i];
        r.type = el.value;
        if (el.value === 'loan' || el.value === 'borrow') {
          r.category = 'Money Lent / Borrowed';
        } else if (el.value === 'income' && !INCOME_CATS.includes(r.category)) {
          r.category = 'Other Income';
        } else if (el.value === 'expense' && !EXPENSE_CATS.includes(r.category)) {
          r.category = 'Other / Review';
        }
        renderSmartPreview();
      };
    });
  $('confirmSmart').onclick = () => {
    const valid = appState.smartRows.filter(
      (r) =>
        r.type !== 'skip' &&
        Number.isFinite(Number(r.amount)) &&
        Number(r.amount) > 0 &&
        Number.isFinite(Number(r.originalAmount ?? r.amount)) &&
        Number(r.originalAmount ?? r.amount) > 0
    );
    if (!valid.length) return alert(tr('Import করার মতো কোনো লেনদেন পাওয়া যায়নি।'));
    if (
      !confirm(
        appState.LANG === 'zh'
          ? `将导入 ${valid.length} 笔交易，继续吗？`
          : appState.LANG === 'en'
          ? `${valid.length} transactions will be imported. Continue?`
          : `${valid.length}টি লেনদেন Import হবে। চালিয়ে যাবে?`
      )
    ) {
      return;
    }
    valid.forEach((r) =>
      appState.state.transactions.push({
        id: nextTransactionId(),
        type: r.type,
        date: r.date,
        category: r.category,
        amount: toRmb(r.originalAmount ?? r.amount, r.currency || 'RMB', r.date),
        currency: r.currency || 'RMB',
        originalAmount: r.originalAmount ?? r.amount,
        note: r.note || r.raw,
        person: r.person,
      })
    );
    persist();
    $('smartPreview').innerHTML = '';
    $('smartText').value = '';
    triggerRender();
    alert(
      appState.LANG === 'zh'
        ? `已添加 ${valid.length} 笔交易。`
        : appState.LANG === 'en'
        ? `${valid.length} transactions added.`
        : `${valid.length}টি লেনদেন যোগ হয়েছে।`
    );
  };
}

export function initImportExport() {
  $('smartDate').addEventListener('change', () => {
    if ($('smartDate').value) {
      $('month').value = $('smartDate').value.slice(0, 7);
      triggerRender();
    }
  });
  $('previewSmart').onclick = () => {
    if (!$('smartDate').value) return alert(tr('আগে হিসাবের তারিখ নির্বাচন করো।'));
    if (!$('smartText').value.trim()) return alert(tr('আগে তোমার হিসাব কপি-পেস্ট করো।'));
    $('month').value = $('smartDate').value.slice(0, 7);
    const lines = $('smartText')
      .value.split(/\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    appState.smartRows = lines.map(parseSmartLine).filter(Boolean);
    renderSmartPreview();
  };
  $('clearSmart').onclick = () => {
    $('smartText').value = '';
    $('smartPreview').innerHTML = '';
    appState.smartRows = [];
  };
  $('exportCsv').onclick = () => {
    const rows = [
      ['Date', 'Type', 'Category', 'Note', `Amount (${MC()})`],
      ...monthTx().map((t) => [t.date, t.type, t.category, t.note, t.amount]),
    ];
    const csv =
      '\uFEFF' +
      rows
        .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
        .join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = `zuhayer-expenses-${selectedMonth()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
}
