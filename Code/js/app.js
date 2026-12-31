import { DONUT_LIGHT, DONUT_DARK } from './config.js';
import { appState, setRenderFn } from './state.js';
import { loadLocalState, persist, setSyncDebtsFn } from './storage.js';
import {
  $,
  escapeHtml,
  money,
  formatInputNumber,
  chipTextColor,
  pad,
  getToday,
  getMonthNow,
  getTodayISO,
  selectedMonth,
  isExpenseEntry,
} from './utils.js';
import { tr, initLang, onLangChanged } from './i18n.js';
import { MC, MS, curCode, currentRate, fromRmb, bdt, initCurrency } from './currency.js';
import { initTheme, setAfterThemeApply } from './theme.js';
import { paintAvatar, profileInitials, renderProfile, initProfile } from './profile.js';
import { renderPlannedList, initBudget } from './budget.js';
import { monthTx, fillCats, initTransactions } from './transactions.js';
import { syncUserDebts, renderDebts, initDebts } from './debts.js';
import {
  formatHistoryDate,
  drawHistoryCalendar,
  renderHistory,
  initHistory,
} from './history.js';
import { renderSmartPreview, initImportExport } from './import-export.js';
import { initNotifications } from './notifications.js';
import { initAuth } from './auth.js';
import { initAiChat } from './ai-chat.js';

const CAN_HOVER =
  window.matchMedia && window.matchMedia('(hover:hover) and (pointer:fine)').matches;

function renderSpendDonut(sorted, exp) {
  const box = $('categoryBars');
  if (!sorted.length || !(exp > 0)) {
    box.innerHTML = `<div class="empty">${tr('এই মাসে এখনো কোনো খরচ যোগ করোনি।')}</div>`;
    return;
  }
  const pal = document.body.classList.contains('dark-mode') ? DONUT_DARK : DONUT_LIGHT;
  const R = 70;
  const C = 2 * Math.PI * R;
  const gap = sorted.length > 1 ? 3 : 0;
  const total = exp;
  let acc = 0;
  let segs = '';
  let rows = '';

  sorted.forEach(([name, val], i) => {
    const frac = val / exp;
    const col = pal[i % pal.length];
    const len = Math.max(0.6, frac * C - gap);
    segs += `<circle class="seg" data-i="${i}" cx="100" cy="100" r="${R}" fill="none" stroke="${col}" stroke-width="28" stroke-dasharray="${len.toFixed(
      2
    )} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-acc * C).toFixed(
      2
    )}"><title>${escapeHtml(name)}</title></circle>`;
    acc += frac;
    const pct = frac * 100;
    const pctText = pct < 1 ? '<1%' : `${Math.round(pct)}%`;
    rows += `<div class="legend-row" data-i="${i}"><span class="legend-chip" style="background:${col};color:${chipTextColor(
      col
    )}">${pctText}</span><span class="legend-name">${escapeHtml(
      name
    )}</span><strong class="legend-amt">${MS()}${money(val)}</strong></div>`;
  });

  box.innerHTML = `<div class="donut-wrap"><div class="donut"><svg viewBox="0 0 200 200" role="img" aria-label="${tr(
    'মোট খরচ'
  )}"><circle cx="100" cy="100" r="${R}" fill="none" stroke="var(--line)" stroke-width="28"/>${segs}</svg><div class="donut-center"><small>${tr(
    'মোট খরচ'
  )}</small><strong>${MS()}${money(exp)}</strong></div></div></div><div class="legend">${rows}</div>`;

  const lab = box.querySelector('.donut-center small');
  const amt = box.querySelector('.donut-center strong');
  const lab0 = lab.textContent;
  const amt0 = amt.textContent;
  const segsEl = [...box.querySelectorAll('.seg')];
  const rowsEl = [...box.querySelectorAll('.legend-row')];

  const show = (i) => {
    const [name, val] = sorted[i];
    const pct = (val / total) * 100;
    lab.textContent = `${name} · ${pct < 1 ? '<1' : pct.toFixed(pct < 10 ? 1 : 0)}%`;
    amt.textContent = MS() + money(val);
    box.classList.add('has-active');
    segsEl.forEach((c, k) => c.classList.toggle('active', k === i));
    rowsEl.forEach((r, k) => r.classList.toggle('active', k === i));
  };

  const clear = () => {
    lab.textContent = lab0;
    amt.textContent = amt0;
    box.classList.remove('has-active');
    segsEl.forEach((c) => c.classList.remove('active'));
    rowsEl.forEach((r) => r.classList.remove('active'));
  };

  [...segsEl, ...rowsEl].forEach((el) => {
    const i = Number(el.dataset.i);
    if (CAN_HOVER) {
      el.addEventListener('mouseenter', () => show(i));
      el.addEventListener('mouseleave', clear);
      el.addEventListener('click', () => show(i));
    } else {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (el.classList.contains('active')) clear();
        else show(i);
      });
    }
  });

  if (!CAN_HOVER) {
    if (box._outside) document.removeEventListener('click', box._outside);
    box._outside = (e) => {
      if (!box.contains(e.target)) clear();
    };
    document.addEventListener('click', box._outside);
  }
}

function renderMonthlyChart() {
  const box = $('monthlyChart');
  if (!box) return;
  const txt = (zh, en, bn) => (appState.LANG === 'zh' ? zh : appState.LANG === 'en' ? en : bn);
  const T = $('monthlyTitle');
  if (T) T.textContent = txt('收支图表', 'Income vs expense', 'আয়-ব্যয়ের গ্রাফ');

  const by = {};
  appState.state.transactions.forEach((t) => {
    if (t.type !== 'income' && !isExpenseEntry(t)) return;
    const m = t.date.slice(0, 7);
    by[m] = by[m] || { inc: 0, exp: 0 };
    if (t.type === 'income') by[m].inc += Number(t.amount) || 0;
    else by[m].exp += Number(t.amount) || 0;
  });

  const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const selM = selectedMonth();
  const selectedHasAllowance = appState.state.transactions.some(
    (t) => t.type === 'income' && t.category === 'Family Allowance' && t.date.slice(0, 7) === selM
  );
  if (!selectedHasAllowance) {
    by[selM] = by[selM] || { inc: 0, exp: 0 };
    by[selM].inc += Number(appState.state.settings.income) || 0;
  }

  const years = [...new Set(Object.keys(by).map((m) => m.slice(0, 4)))].sort();
  if (!appState.mcYear || (!years.includes(appState.mcYear) && appState.mcYear !== (selM || '').slice(0, 4))) {
    appState.mcYear =
      (selM || '').slice(0, 4) || years[years.length - 1] || String(new Date().getFullYear());
  }

  const toggle = `<div class="mc-tabs"><button type="button" class="${
    appState.mcMode === 'month' ? 'on' : ''
  }" data-m="month">${txt('月', 'Monthly', 'মাসিক')}</button><button type="button" class="${
    appState.mcMode === 'year' ? 'on' : ''
  }" data-m="year">${txt('年', 'Yearly', 'বার্ষিক')}</button></div>`;
  const bindTabs = () =>
    box.querySelectorAll('.mc-tabs button').forEach((bt) => {
      bt.onclick = () => {
        appState.mcMode = bt.dataset.m;
        renderMonthlyChart();
      };
    });

  let items;
  let nav = '';
  let totalLabel = null;

  if (appState.mcMode === 'year') {
    const yi = Number(appState.mcYear);
    const minY = Number(years[0] || yi);
    const maxY = Number(years[years.length - 1] || yi);
    items = MN.map((n, i) => {
      const k = `${appState.mcYear}-${String(i + 1).padStart(2, '0')}`;
      const d = by[k] || { inc: 0, exp: 0 };
      return {
        key: k,
        label: n.slice(0, 3),
        inc: d.inc,
        exp: d.exp,
        title: `${n} ${appState.mcYear}`,
      };
    });
    nav = `<div class="mc-nav"><button type="button" id="mcPrev" ${
      yi <= minY ? 'disabled' : ''
    } aria-label="prev">‹</button><strong>${appState.mcYear}</strong><button type="button" id="mcNext" ${
      yi >= maxY ? 'disabled' : ''
    } aria-label="next">›</button></div>`;
    totalLabel = txt('全年', 'Whole year', 'পুরো বছর');
  } else {
    const ms = Object.keys(by).sort().slice(-6);
    items = ms.map((k) => ({
      key: k,
      label: MN[Number(k.slice(5, 7)) - 1],
      inc: by[k].inc,
      exp: by[k].exp,
      title: `${MN[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`,
    }));
  }

  if (!items.length || !items.some((i) => i.inc || i.exp)) {
    box.innerHTML = `${toggle}${nav}<div class="empty">${txt(
      '还没有数据。',
      'No data yet.',
      'এখনো কোনো ডেটা নেই।'
    )}</div>`;
    bindTabs();
    if ($('mcPrev')) {
      $('mcPrev').onclick = () => {
        appState.mcYear = String(Number(appState.mcYear) - 1);
        renderMonthlyChart();
      };
      $('mcNext').onclick = () => {
        appState.mcYear = String(Number(appState.mcYear) + 1);
        renderMonthlyChart();
      };
    }
    return;
  }

  const maxV = Math.max(1, ...items.flatMap((i) => [i.inc, i.exp]));
  const W = 320;
  const H = 170;
  const L = 8;
  const Rr = 8;
  const Tp = 10;
  const Bt = 26;
  const pw = W - L - Rr;
  const ph = H - Tp - Bt;
  const top = maxV * 1.05;
  const slot = pw / items.length;
  const bw = Math.min(18, slot / 2 - 2);
  let g = '';

  items.forEach((it, i) => {
    const cx = L + slot * i + slot / 2;
    const hi = (it.inc / top) * ph;
    const he = (it.exp / top) * ph;
    g +=
      `<g class="mc-col" data-i="${i}"><rect x="${L + slot * i}" y="${Tp}" width="${slot}" height="${
        ph + Bt
      }" fill="transparent"/>` +
      `<rect class="mc-bar" x="${cx - bw - 0.5}" y="${Tp + ph - hi}" width="${bw}" height="${Math.max(
        hi,
        it.inc > 0 ? 2 : 0
      )}" rx="2.5" fill="var(--green)"/>` +
      `<rect class="mc-bar" x="${cx + 0.5}" y="${Tp + ph - he}" width="${bw}" height="${Math.max(
        he,
        it.exp > 0 ? 2 : 0
      )}" rx="2.5" fill="var(--red)"/>` +
      `<text x="${cx}" y="${H - 8}" text-anchor="middle" ${
        items.length > 8 ? 'style="font-size:8px"' : ''
      }>${it.label}</text></g>`;
  });

  const li = txt('收入', 'Income', 'আয়');
  const le = txt('支出', 'Expense', 'খরচ');
  const ls = txt('结余', 'Net', 'সঞ্চয়/ঘাটতি');

  box.innerHTML = `${toggle}${nav}<div class="mc-legend"><span><i style="background:var(--green)"></i>${li}</span><span><i style="background:var(--red)"></i>${le}</span></div><svg class="mc-svg" viewBox="0 0 ${W} ${H}" role="img">${g}</svg><div class="mc-info" id="mcInfo"></div>`;
  bindTabs();
  if ($('mcPrev')) {
    $('mcPrev').onclick = () => {
      appState.mcYear = String(Number(appState.mcYear) - 1);
      renderMonthlyChart();
    };
    $('mcNext').onclick = () => {
      appState.mcYear = String(Number(appState.mcYear) + 1);
      renderMonthlyChart();
    };
  }

  const info = $('mcInfo');
  const cols = [...box.querySelectorAll('.mc-col')];
  const line = (title, inc, exp) => {
    const net = inc - exp;
    return `<b>${title}</b><br><span style="color:var(--green)">${li}: ${MS()}${money(
      inc
    )}</span> · <span style="color:var(--red)">${le}: ${MS()}${money(
      exp
    )}</span> · ${ls}: <b>${net < 0 ? '−' : ''}${MS()}${money(Math.abs(net))}</b>`;
  };
  const dflt = () => {
    if (appState.mcMode === 'year') {
      const inc = items.reduce((a, i) => a + i.inc, 0);
      const exp = items.reduce((a, i) => a + i.exp, 0);
      return line(`${appState.mcYear} · ${totalLabel}`, inc, exp);
    }
    const k = items.find((i) => i.key === selM) || items[items.length - 1];
    return line(k.title, k.inc, k.exp);
  };
  const show = (k) => {
    info.innerHTML = line(items[k].title, items[k].inc, items[k].exp);
    box.classList.add('mc-has-active');
    cols.forEach((c, j) => c.classList.toggle('on', j === k));
  };
  const reset = () => {
    info.innerHTML = dflt();
    box.classList.remove('mc-has-active');
    cols.forEach((c) => c.classList.remove('on'));
  };
  reset();

  const hov = () => matchMedia('(hover:hover)').matches;
  cols.forEach((c, k) => {
    c.addEventListener('mouseenter', () => {
      if (hov()) show(k);
    });
    c.addEventListener('mouseleave', () => {
      if (hov()) reset();
    });
    c.addEventListener('click', () => {
      if (c.classList.contains('on') && !hov()) reset();
      else show(k);
    });
  });
}

let scheduleColumnBalance = () => {};

function render() {
  renderProfile();
  const txs = monthTx();
  const inc = txs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0);
  const exp = txs.filter(isExpenseEntry).reduce((s, t) => s + Number(t.amount || 0), 0);
  const lent = txs.filter((t) => t.type === 'loan').reduce((s, t) => s + Number(t.amount || 0), 0);
  const returned = txs.filter((t) => t.type === 'repayment').reduce((s, t) => s + Number(t.amount || 0), 0);
  const borrowed = txs.filter((t) => t.type === 'borrow').reduce((s, t) => s + Number(t.amount || 0), 0);
  const base = Number(appState.state.settings.income) || 0;
  const hasAllowance = txs.some((t) => t.type === 'income' && t.category === 'Family Allowance');
  const totalIncome = inc + (hasAllowance ? 0 : base);
  // borrowRepayment is already included in `exp`; do not subtract it twice.
  const balance = totalIncome + returned + borrowed - exp - lent;

  $('incomeStat').textContent = `${money(totalIncome)} ${MC()}`;
  $('incomeBdt').textContent = bdt(totalIncome);
  $('expenseStat').textContent = `${money(exp)} ${MC()}`;
  $('expenseBdt').textContent = bdt(exp);
  $('balanceStat').textContent = `${money(balance)} ${MC()}`;
  $('balanceBdt').textContent = bdt(balance);
  $('savingStat').textContent = `${money(balance)} ${MC()}`;
  $('savingBdt').textContent =
    bdt(balance) +
    (balance < 0
      ? appState.LANG === 'zh'
        ? ' 超出预算'
        : appState.LANG === 'en'
        ? ' over budget'
        : ' বাজেটের বেশি'
      : ` ${tr('অবশিষ্ট')}`);
  $('balanceStat').className = `value ${balance >= 0 ? 'green' : 'red'}`;
  $('savingStat').className = `value ${balance >= 0 ? 'green' : 'red'}`;

  $('budgetHint').textContent =
    balance < 0
      ? appState.LANG === 'zh'
        ? `警告：已超出预算 ${money(-balance)} ${MC()}。`
        : appState.LANG === 'en'
        ? `Warning: you are ${money(-balance)} ${MC()} over budget.`
        : `সতর্কতা: বাজেটের চেয়ে ${money(-balance)} ${MC()} বেশি খরচ হয়েছে।`
      : appState.LANG === 'zh'
      ? `还剩 ${money(balance)} ${MC()}。储蓄目标：${money(appState.state.settings.goal)} ${MC()}。`
      : appState.LANG === 'en'
      ? `${money(balance)} ${MC()} still left. Savings goal: ${money(
          appState.state.settings.goal
        )} ${MC()}.`
      : `এখনও ${money(balance)} ${MC()} অবশিষ্ট। সঞ্চয়ের লক্ষ্য ${money(
          appState.state.settings.goal
        )} ${MC()}।`;

  renderPlannedList();

  const by = {};
  txs
    .filter(isExpenseEntry)
    .forEach((t) => {
      const cat = t.category || (t.type === 'borrowRepayment' ? 'Borrow Repayment' : 'Other');
      by[cat] = (by[cat] || 0) + Number(t.amount || 0);
    });
  const sorted = Object.entries(by).sort((a, b) => b[1] - a[1]);
  renderSpendDonut(sorted, exp);

  try {
    renderMonthlyChart();
  } catch (e) {
    console.error(e);
  }

  renderHistory();
  renderDebts();

  $('incomeCurrency').value = appState.state.settings.incomeCurrency || 'RMB';
  $('monthlyIncome').value = formatInputNumber(
    fromRmb(appState.state.settings.income, appState.state.settings.incomeCurrency || 'RMB')
  );
  $('monthlyIncomeLabel').textContent = `${tr('মাসিক আয় / হাতখরচ')} (${curCode(
    appState.state.settings.incomeCurrency || 'RMB'
  )})`;
  $('rate').value = currentRate();
  $('savingGoal').value = appState.state.settings.goal;
  $('amountLabel').textContent = `${tr('পরিমাণ')} (${curCode($('entryCurrency').value)})`;

  scheduleColumnBalance();
}

function initColumnBalancer() {
  const cols = document.querySelector('.cols');
  if (!cols) return;
  const colEls = [...cols.querySelectorAll(':scope > .col')];
  const cards = colEls
    .flatMap((c) => [...c.children])
    .sort((a, b) => (parseInt(a.style.order, 10) || 0) - (parseInt(b.style.order, 10) || 0));
  const GAP = 16;
  let timer = null;
  let last = '';

  function balance() {
    if (window.matchMedia('(max-width:800px)').matches) return;
    const h = [0, 0];
    const plan = [];
    cards.forEach((c) => {
      const i = h[0] <= h[1] ? 0 : 1;
      plan.push(i);
      h[i] += c.offsetHeight + GAP;
    });
    const key = plan.join('');
    if (key === last && cards.every((c, k) => c.parentElement === colEls[plan[k]])) return;
    last = key;
    colEls.forEach((col, ci) =>
      cards.filter((c, k) => plan[k] === ci).forEach((c) => col.appendChild(c))
    );
  }

  scheduleColumnBalance = () => {
    clearTimeout(timer);
    timer = setTimeout(balance, 60);
  };

  window.addEventListener('resize', scheduleColumnBalance);
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(scheduleColumnBalance);
    cards.forEach((c) => ro.observe(c));
  }
  setTimeout(balance, 300);
}

function initMenus() {
  const openMenus = () =>
    document.querySelectorAll('details.profile-menu[open], details.notification-menu[open]');

  ['pointerdown', 'click'].forEach((t) => {
    document.addEventListener(
      t,
      (e) => {
        openMenus().forEach((d) => {
          if (!d.contains(e.target)) d.open = false;
        });
      },
      true
    );
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      openMenus().forEach((d) => {
        d.open = false;
      });
    }
  });

  document.querySelectorAll('details.profile-menu, details.notification-menu').forEach((d) => {
    d.addEventListener('toggle', () => {
      if (d.open) {
        document
          .querySelectorAll('details.profile-menu, details.notification-menu')
          .forEach((o) => {
            if (o !== d) o.open = false;
          });
      }
    });
  });
}

function bootstrap() {
  try {
    $('footYear').textContent = new Date().getFullYear();
  } catch (_) {}

  const today = getToday();
  const monthNow = getMonthNow();
  const todayISO = getTodayISO();
  $('month').value = monthNow;
  $('date').value = todayISO;
  $('smartDate').value = todayISO;
  $('todayDateDisplay').textContent = `${pad(today.getDate())} ${
    ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][
      today.getMonth()
    ]
  } ${today.getFullYear()}`;

  appState.state = loadLocalState();
  setRenderFn(render);
  setSyncDebtsFn(syncUserDebts);

  setAfterThemeApply((dark) => {
    if ($('avatarBadge')) {
      const p = appState.state.profile || {};
      paintAvatar($('avatarBadge'), p.avatar, profileInitials(), dark);
    }
  });

  onLangChanged(() => {
    fillCats();
    $('historyDateLabel').textContent = formatHistoryDate($('historyDate').value);
    if (!$('historyCalendar').hidden) drawHistoryCalendar();
    if (appState.smartRows.length) renderSmartPreview();
  });

  initTheme();
  initProfile();
  initCurrency(persist);
  initTransactions();
  initBudget();
  initDebts();
  initHistory();
  initImportExport();
  initNotifications();
  initLang();
  initMenus();
  initColumnBalancer();
  initAiChat();
  initAuth();
}

bootstrap();
