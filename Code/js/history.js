import {
  PAGE_SIZES,
  MONTH_NAMES_EN,
  MONTH_NAMES_BN,
  MONTH_NAMES_ZH,
} from './config.js';
import { appState, triggerRender } from './state.js';
import { $, escapeHtml, money, pad, getToday, selectedMonth } from './utils.js';
import { tr } from './i18n.js';
import { MC, SC, SS } from './currency.js';
import { removeTx } from './transactions.js';

export function formatHistoryDate(value) {
  if (!value) return tr('আজকে (Today)');
  const [y, m, d] = value.split('-').map(Number);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

export function drawHistoryCalendar() {
  const today = getToday();
  const y = appState.calendarView.getFullYear();
  const m = appState.calendarView.getMonth();
  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const prevDays = new Date(y, m, 0).getDate();
  const selected = $('historyDate').value;
  const todayKey = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const monthNames =
    appState.LANG === 'en'
      ? MONTH_NAMES_EN
      : appState.LANG === 'zh'
      ? MONTH_NAMES_ZH
      : MONTH_NAMES_BN;
  $('calendarTitle').textContent = `${monthNames[m]} ${y}`;
  const cells = [];
  for (let i = 0; i < 42; i++) {
    let day, dt;
    let other = false;
    if (i < first) {
      day = prevDays - first + i + 1;
      dt = new Date(y, m - 1, day);
      other = true;
    } else if (i >= first + days) {
      day = i - first - days + 1;
      dt = new Date(y, m + 1, day);
      other = true;
    } else {
      day = i - first + 1;
      dt = new Date(y, m, day);
    }
    const key = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    cells.push(
      `<button type="button" data-calendar-date="${key}" class="${other ? 'outside ' : ''}${
        key === selected ? 'selected ' : ''
      }${key === todayKey ? 'today' : ''}">${day}</button>`
    );
  }
  $('calendarDays').innerHTML = cells.join('');
  $('calendarDays')
    .querySelectorAll('[data-calendar-date]')
    .forEach((b) => {
      b.onclick = () => chooseHistoryDate(b.dataset.calendarDate);
    });
}

export function chooseHistoryDate(value) {
  $('historyDate').value = value;
  $('month').value = value.slice(0, 7);
  $('historyDateLabel').textContent = formatHistoryDate(value);
  $('historyCalendar').hidden = true;
  $('historyDateTrigger').setAttribute('aria-expanded', 'false');
  triggerRender();
}

export function openHistoryCalendar() {
  const today = getToday();
  const val =
    $('historyDate').value ||
    `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const [y, m] = val.split('-').map(Number);
  appState.calendarView = new Date(y, m - 1, 1);
  drawHistoryCalendar();
  $('historyCalendar').hidden = false;
  $('historyDateTrigger').setAttribute('aria-expanded', 'true');
}

export function renderPager(total, pages, start, shown) {
  const box = $('historyPager');
  if (!total) {
    box.innerHTML = '';
    return;
  }
  const L = (en, bn, zh) => (appState.LANG === 'bn' ? bn : appState.LANG === 'zh' ? zh : en);
  const from = start + 1;
  const to = start + shown;
  const range = L(
    `${from}–${to} of ${total}`,
    `${total}টির মধ্যে ${from}–${to}`,
    `第 ${from}–${to} 条，共 ${total} 条`
  );
  box.innerHTML = `<label class="pager-size"><span>${L(
    'Rows per page',
    'প্রতি পাতায়',
    '每页条数'
  )}</span><select id="pageSize" aria-label="${L(
    'Rows per page',
    'প্রতি পাতায়',
    '每页条数'
  )}">${PAGE_SIZES.map(
    (n) => `<option value="${n}" ${n === appState.pageSize ? 'selected' : ''}>${n}</option>`
  ).join('')}</select></label><span class="pager-range">${range}</span><div class="pager-nav"><button type="button" class="secondary small" id="pagePrev" aria-label="${L(
    'Previous page',
    'আগের পাতা',
    '上一页'
  )}" ${appState.histPage <= 1 ? 'disabled' : ''}>‹</button><span class="pager-page">${
    appState.histPage
  } / ${pages}</span><button type="button" class="secondary small" id="pageNext" aria-label="${L(
    'Next page',
    'পরের পাতা',
    '下一页'
  )}" ${appState.histPage >= pages ? 'disabled' : ''}>›</button></div>`;
  $('pageSize').onchange = (e) => {
    appState.pageSize = Number(e.target.value);
    try {
      localStorage.setItem('zuhayer_page_size', String(appState.pageSize));
    } catch (_) {}
    appState.histPage = 1;
    triggerRender();
  };
  $('pagePrev').onclick = () => {
    if (appState.histPage > 1) {
      appState.histPage--;
      triggerRender();
    }
  };
  $('pageNext').onclick = () => {
    if (appState.histPage < pages) {
      appState.histPage++;
      triggerRender();
    }
  };
}

export function renderHistory() {
  let history = appState.state.transactions
    .filter((t) =>
      $('historyDate').value ? t.date === $('historyDate').value : t.date.slice(0, 7) === selectedMonth()
    )
    .filter((t) => $('filter').value === 'all' || t.type === $('filter').value)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const hKey = [selectedMonth(), $('historyDate').value, $('filter').value].join('|');
  if (hKey !== appState.histKey) {
    appState.histKey = hKey;
    appState.histPage = 1;
  }
  const totalRows = history.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / appState.pageSize));
  if (appState.histPage > totalPages) appState.histPage = totalPages;
  const startIdx = (appState.histPage - 1) * appState.pageSize;
  history = history.slice(startIdx, startIdx + appState.pageSize);
  renderPager(totalRows, totalPages, startIdx, history.length);

  $('transactions').innerHTML = history.length
    ? history
        .map((t) => {
          const shown =
            t.currency === 'BDT' && t.originalAmount != null
              ? `${SS()}${money(t.originalAmount)} (≈ ${money(t.amount)} ${MC()})`
              : `${money(t.amount)} ${MC()}`;
          const positive = ['income', 'repayment', 'borrow'].includes(t.type);
          const label = tr(
            {
              income: 'আয়',
              loan: 'ধার দিয়েছি',
              repayment: 'ধার ফেরত পেয়েছি',
              borrow: 'ধার নিয়েছি',
              borrowRepayment: 'ধার ফেরত দিয়েছি',
            }[t.type] || 'খরচ'
          );
          const tone = positive
            ? 'green'
            : ['loan', 'borrowRepayment'].includes(t.type)
            ? 'amber'
            : 'red';
          return `<tr><td>${escapeHtml(t.date)}</td><td><span class="${tone}">${label}</span></td><td>${escapeHtml(
            t.category
          )}</td><td>${escapeHtml(t.note || '')}</td><td class="amount ${tone}">${
            positive ? '+' : '−'
          }${shown}</td><td><button class="danger small" type="button" data-remove-id="${t.id}">${tr(
            'মুছুন'
          )}</button></td></tr>`;
        })
        .join('')
    : `<tr><td colspan="6" class="empty">${tr('নির্বাচিত তারিখে কোনো লেনদেন নেই।')}</td></tr>`;
}

export function initHistory() {
  $('historyDateLabel').textContent = formatHistoryDate($('historyDate').value);
  $('historyDateTrigger').addEventListener('click', () => {
    if ($('historyCalendar').hidden) {
      openHistoryCalendar();
    } else {
      $('historyCalendar').hidden = true;
      $('historyDateTrigger').setAttribute('aria-expanded', 'false');
    }
  });
  $('calendarPrev').onclick = () => {
    appState.calendarView.setMonth(appState.calendarView.getMonth() - 1);
    drawHistoryCalendar();
  };
  $('calendarNext').onclick = () => {
    appState.calendarView.setMonth(appState.calendarView.getMonth() + 1);
    drawHistoryCalendar();
  };
  $('calendarToday').onclick = () => {
    const today = getToday();
    chooseHistoryDate(
      `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
    );
  };
  $('calendarClear').onclick = () => {
    $('historyDate').value = '';
    $('historyDateLabel').textContent = tr('আজকে (Today)');
    $('historyCalendar').hidden = true;
    $('historyDateTrigger').setAttribute('aria-expanded', 'false');
    triggerRender();
  };
  document.addEventListener('click', (e) => {
    if (!$('historyDatePicker').contains(e.target)) {
      $('historyCalendar').hidden = true;
      $('historyDateTrigger').setAttribute('aria-expanded', 'false');
    }
  });
  $('month').addEventListener('change', () => {
    if ($('historyDate').value && $('historyDate').value.slice(0, 7) !== selectedMonth()) {
      $('historyDate').value = '';
      $('historyDateLabel').textContent = tr('আজকে (Today)');
    }
    triggerRender();
  });
  $('filter').addEventListener('change', triggerRender);
  $('clearHistoryDate').onclick = () => {
    $('historyDate').value = '';
    $('historyDateLabel').textContent = tr('আজকে (Today)');
    triggerRender();
  };
  $('transactions').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-id]');
    if (!btn) return;
    removeTx(Number(btn.dataset.removeId));
  });
}
