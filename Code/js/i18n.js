import { appState, triggerRender } from './state.js';
import { $ } from './utils.js';

export const I18N_EN = new Map(Object.entries({
  'Cloud account দিয়ে Login করো': 'Log in with your cloud account',
  'তোমার আয়, খরচ ও সঞ্চয়ের হিসাব': 'Track your income, expenses and savings',
  'আজকের তারিখ': "Today's date",
  'প্রোফাইল খুলুন': 'Open profile',
  'প্রোফাইল': 'Profile',
  'এই মাসের আয় / বাজেট': 'Income / budget this month',
  'মোট খরচ': 'Total expenses',
  'হাতে অবশিষ্ট': 'Balance in hand',
  'সঞ্চয় / নেট ফলাফল': 'Savings / net result',
  'খরচ বাদে অবশিষ্ট': 'Left after expenses',
  'অবশিষ্ট': 'left',
  'নতুন লেনদেন যোগ করো': 'Add a new transaction',
  'লেনদেনের ধরন': 'Transaction type',
  'খরচ': 'Expense',
  'আয়': 'Income',
  'ধার দিয়েছি': 'I lent',
  'ধার নিয়েছি': 'I borrowed',
  'ক্যাটাগরি': 'Category',
  'টাকার মুদ্রা': 'Currency',
  'পরিমাণ (RMB)': 'Amount (RMB)',
  'পরিমাণ (': 'Amount (',
  'পরিমাণ': 'Amount',
  'যেমন 12.5': 'e.g. 12.5',
  'ব্যক্তির নাম': 'Person name',
  'বিবরণ (ঐচ্ছিক)': 'Description (optional)',
  'যেমন দুপুরের খাবার, বাজার, বাসা থেকে টাকা': 'e.g. lunch, groceries, money from home',
  '+ লেনদেন যোগ করো': '+ Add transaction',
  'ফর্ম পরিষ্কার': 'Clear form',
  'প্রতিদিনের ছোট খরচও লিখবে। একই খরচ দুইবার যোগ করবে না। ডেটা Cloud-এ সেভ হবে।': 'Log even your small daily expenses. Do not add the same expense twice. Data is saved to the cloud.',
  'এই মাসের খরচের অবস্থা': "This month's spending",
  'মাসিক বাজেট সেটিংস': 'Monthly budget settings',
  'মাসিক আয়ের মুদ্রা': 'Income currency',
  'মাসিক আয় / হাতখরচ (RMB)': 'Monthly income / allowance (RMB)',
  'মাসিক আয় / হাতখরচ': 'Monthly income / allowance',
  '১ RMB = কত BDT': '1 RMB = how many BDT',
  'সঞ্চয়ের লক্ষ্য (RMB)': 'Savings goal (RMB)',
  'সেটিংস সেভ': 'Save settings',
  'এই মাসের আয় যোগ করো': "Add this month's income",
  'শুরুতে মাসিক আয় ও সঞ্চয়ের লক্ষ্য 0 থাকে। নিজের আয় বসিয়ে সেটিংস সেভ করো। প্রতিটি মাসের এক্সচেঞ্জ রেট আলাদাভাবে সেভ হবে। মাস বদলালে সেই মাসের সংরক্ষিত রেট দেখাবে। আয় যোগ করার বোতামটি ব্যবহার করলে নির্বাচিত মাসে নির্ধারিত আয় এন্ট্রি তৈরি হবে।': "Monthly income and savings goal start at 0. Enter your income and save settings. The exchange rate is saved separately for each month, and switching months shows that month's saved rate. Using the add-income button creates the set income entry for the selected month.",
  'তোমার নির্ধারিত মাসিক খরচ': 'Your planned monthly expenses',
  'পরিকল্পিত খরচের বাইরে কিছু হলে সেটিও নতুন খরচ হিসেবে যোগ করো।': 'If you spend on anything outside the plan, add it as a new expense too.',
  'মোট পরিকল্পিত খরচ': 'Total planned expenses',
  'তোমার নোট করা হিসাব একসঙ্গে পেস্ট করো। সিস্টেম নাম, বাজার, SIM, Electricity, ধার দেওয়া এবং ধার নেওয়া টাকা শনাক্ত করে আলাদা করবে। Import করার আগে Preview দেখাবে।': 'Paste your noted entries all at once. The system will detect names, groceries, SIM, electricity, and money lent or borrowed, and separate them. A preview is shown before importing.',
  'এই হিসাবের তারিখ নির্বাচন করো': 'Select the date for these entries',
  'তোমার হিসাব এখানে কপি-পেস্ট করো': 'Copy-paste your entries here',
  'এখানে তোমার খরচের লিস্ট পেস্ট করো...': 'Paste your expense list here...',
  'ধার দেওয়া টাকা / পাওনা': 'Money lent / receivable',
  'মোট পাওনা': 'Total receivable',
  'ফেরত পেয়েছ': 'Received back',
  'এখনো কাউকে টাকা ধার দেওয়ার হিসাব নেই।': 'No money lent to anyone yet.',
  'যাদের কাছ থেকে ধার নিয়েছ': 'Money you borrowed from',
  'এখনো ফেরত দিতে হবে': 'Still to repay',
  'ফেরত দিয়েছ': 'Repaid',
  'এখনো কারো কাছ থেকে ধার নেওয়ার হিসাব নেই।': 'No money borrowed from anyone yet.',
  'ধার নেওয়া আয় নয়, এটি ফেরত দেওয়ার দায়। “ফেরত দিয়েছি” চাপলে বকেয়া কমবে।': 'Borrowed money is not income; it is a debt to repay. Pressing “Repaid” reduces the amount due.',
  'লেনদেনের ইতিহাস': 'Transaction history',
  'মাস': 'Month',
  'নির্দিষ্ট তারিখ': 'Specific date',
  'আজকে (Today)': 'Today',
  'তারিখ নির্বাচন': 'Select date',
  'আগের মাস': 'Previous month',
  'পরের মাস': 'Next month',
  'রবি': 'Sun',
  'সোম': 'Mon',
  'মঙ্গল': 'Tue',
  'বুধ': 'Wed',
  'বৃহঃ': 'Thu',
  'শুক্র': 'Fri',
  'শনি': 'Sat',
  'আজকের হিসাব দেখাও': "Show today's entries",
  'তারিখ সরাও': 'Clear date',
  'মাসের সব হিসাব': 'All month entries',
  'সব লেনদেন': 'All transactions',
  'শুধু খরচ': 'Expenses only',
  'শুধু আয়': 'Income only',
  'শুধু ধার': 'Loans only',
  'শুধু পাওনা ফেরত': 'Repayments received only',
  'শুধু ধার নিয়েছি': 'Borrowed only',
  'শুধু ধার ফেরত দিয়েছি': 'Debt repayments only',
  'CSV ডাউনলোড': 'Download CSV',
  'তারিখ': 'Date',
  'ধরন': 'Type',
  'বিবরণ': 'Description',
  'অ্যাকশন': 'Action',
  'Cloud synced tracker • CSV Backup নিয়মিত ডাউনলোড করে রাখো': 'Cloud synced tracker • Download a CSV backup regularly',
  'কার কাছ থেকে ধার নিয়েছ?': 'Who did you borrow from?',
  'কাকে ধার দিয়েছ?': 'Who did you lend to?',
  'ধার ফেরত পেয়েছি': 'Loan repaid to me',
  'ধার ফেরত দিয়েছি': 'I repaid a loan',
  'মুছুন': 'Delete',
  'নির্বাচিত তারিখে কোনো লেনদেন নেই।': 'No transactions on the selected date.',
  'এই মাসে এখনো কোনো খরচ যোগ করোনি।': 'No expenses added this month yet.',
  'পাওনা': 'owed to you',
  'ফেরত পেয়েছি': 'Received back',
  'ফেরত দিয়েছি': 'Repaid',
  'কোনো বকেয়া পাওনা নেই।': 'No outstanding receivables.',
  'দিতে হবে': 'to repay',
  'কোনো বকেয়া ধার নেই।': 'No outstanding debts.',
  'সঠিক পরিমাণ লিখো।': 'Enter a valid amount.',
  'কার কাছ থেকে ধার নিয়েছ তার নাম লিখো।': 'Enter the name of the person you borrowed from.',
  'যাকে টাকা ধার দিয়েছ তার নাম লিখো।': 'Enter the name of the person you lent to.',
  'এই লেনদেনটি মুছে ফেলবে?': 'Delete this transaction?',
  'এই মাসের Family Allowance ইতিমধ্যে যোগ করা আছে।': "This month's Family Allowance has already been added.",
  'মাসিক হাতখরচ': 'Monthly allowance',
  'এই মাসের আয় যোগ হয়েছে। মনে রেখো, উপরের বাজেটের সঙ্গে এই আয় যোগ হবে।': "This month's income has been added. Note that it will be added to the budget above.",
  'সঠিক পরিমাণ দাও।': 'Enter a valid amount.',
  'নির্বাচিত তারিখ': 'Selected date',
  'প্রতিটি লাইনের ক্যাটাগরি, মুদ্রা ও পরিমাণ Import-এর আগে বদলাতে পারবে।': "You can change each line's category, currency and amount before importing.",
  'ক্যাটাগরি / ধরন': 'Category / type',
  'মুদ্রা': 'Currency',
  'বাদ দাও': 'Skip',
  'যাচাই প্রয়োজন': 'Needs review',
  'Import করার মতো কোনো লেনদেন পাওয়া যায়নি।': 'No transactions found to import.',
  'আগে হিসাবের তারিখ নির্বাচন করো।': 'Select the date for these entries first.',
  'আগে তোমার হিসাব কপি-পেস্ট করো।': 'Paste your entries first.',
  'Cloud-এ সেভ হয়নি:': 'Not saved to the cloud:',
  'User-specific database setup হয়নি। নিচের SQL setup চালিয়ে আবার Login করো।': 'User-specific database setup is not done. Run the SQL setup and log in again.',
  'Email এবং কমপক্ষে ৬ অক্ষরের Password দাও।': 'Enter an email and a password of at least 6 characters.',
  'Account তৈরি হচ্ছে…': 'Creating account…',
  'Account তৈরি হয়েছে। Login হচ্ছে…': 'Account created. Logging in…',
  'Account request হয়েছে। Email confirmation লাগলে inbox দেখে confirm করো।': 'Account request sent. If email confirmation is required, check your inbox and confirm.',
  'পরিকল্পিত খরচ পরিবর্তন করো': 'Edit planned expenses',
  '+ নিজের খরচের নাম লিখো…': '+ Type your own category…',
  'খরচের নাম লিখো': 'Enter the expense name',
  '+ খরচ যোগ করো': '+ Add expense',
  'ডিফল্টে ফেরাও': 'Reset to default',
  'সেভ করো': 'Save',
  'বাতিল': 'Cancel',
  'কোনো পরিকল্পিত খরচ নেই। নিচের বোতাম দিয়ে যোগ করো।': 'No planned expenses yet. Add one with the button below.',
  'এই ডিফল্ট তালিকায় ফিরে যাবে। নিশ্চিত?': 'Reset to the default list. Are you sure?',
  '-- খরচ নির্বাচন করো --': '-- Select an expense --',
  '+ যোগ করো': '+ Add',
  'আগে একটি খরচ নির্বাচন করো।': 'Select an expense first.',
  'Edit Profile': 'Edit profile',
  'ডাকনাম (Nickname)': 'Nickname',
  'তোমার ডাকনাম লিখো': 'Enter your nickname',
  'অ্যাভাটার বেছে নাও': 'Choose an avatar',
  'মুদ্রা বদলালে আগের টাকার অঙ্ক convert হয় না, শুধু মুদ্রার নাম ও চিহ্ন বদলায়। সেটিংসে নতুন এক্সচেঞ্জ রেট সেট করে নাও।': 'Changing currency does not convert existing amounts; only the currency name and symbol change. Set the new exchange rate in Settings.',
}));

export const ZH = new Map(Object.entries({
  'Track your income, expenses and savings': '记录你的收入、支出和储蓄',
  "Today's date": '今天日期',
  'Open profile': '打开个人资料',
  'Profile': '个人资料',
  'Income / budget this month': '本月收入 / 预算',
  'Total expenses': '总支出',
  'Balance in hand': '手头余额',
  'Savings / net result': '储蓄 / 净结果',
  'Left after expenses': '支出后剩余',
  'left': '剩余',
  'Add a new transaction': '添加新交易',
  'Transaction type': '交易类型',
  'Expense': '支出',
  'Income': '收入',
  'I lent': '我借出',
  'I borrowed': '我借入',
  'Category': '类别',
  'Currency': '货币',
  'Amount (RMB)': '金额 (RMB)',
  'Amount (': '金额 (',
  'Amount': '金额',
  'e.g. 12.5': '例如 12.5',
  'Person name': '姓名',
  'Description (optional)': '备注（可选）',
  'e.g. lunch, groceries, money from home': '例如 午餐、买菜、家里寄来的钱',
  '+ Add transaction': '+ 添加交易',
  'Clear form': '清空表单',
  'Log even your small daily expenses. Do not add the same expense twice. Data is saved to the cloud.': '每天的小额支出也请记录。不要重复添加同一笔支出。数据会保存到云端。',
  "This month's spending": '本月支出情况',
  'Monthly budget settings': '每月预算设置',
  'Income currency': '收入货币',
  'Monthly income / allowance (RMB)': '每月收入 / 生活费 (RMB)',
  'Monthly income / allowance': '每月收入 / 生活费',
  '1 RMB = how many BDT': '1 RMB = 多少 BDT',
  'Savings goal (RMB)': '储蓄目标 (RMB)',
  'Save settings': '保存设置',
  "Add this month's income": '添加本月收入',
  "Monthly income and savings goal start at 0. Enter your income and save settings. The exchange rate is saved separately for each month, and switching months shows that month's saved rate. Using the add-income button creates the set income entry for the selected month.": '初始时每月收入和储蓄目标为 0。请填写你的收入并保存设置。每个月的汇率会单独保存，切换月份时会显示该月保存的汇率。使用“添加本月收入”按钮会在所选月份生成设定的收入记录。',
  'Your planned monthly expenses': '你的每月计划支出',
  'If you spend on anything outside the plan, add it as a new expense too.': '计划之外的支出，也请作为新支出添加。',
  'Total planned expenses': '计划支出合计',
  'Smart Expense Import': '智能支出导入',
  'Paste your noted entries all at once. The system will detect names, groceries, SIM, electricity, and money lent or borrowed, and separate them. A preview is shown before importing.': '一次性粘贴你记录的账目。系统会识别姓名、买菜、SIM、电费、借出和借入的钱并分类。导入前会显示预览。',
  'Select the date for these entries': '选择这些账目的日期',
  'Copy-paste your entries here': '在此粘贴你的账目',
  'Paste your expense list here...': '在此粘贴你的支出清单...',
  'Smart Preview': '智能预览',
  'Clear': '清除',
  'Confirm & Import': '确认并导入',
  'Money lent / receivable': '借出的钱 / 应收款',
  'Total receivable': '应收总额',
  'Received back': '已收回',
  'No money lent to anyone yet.': '还没有借给任何人钱的记录。',
  'Money you borrowed from': '你向谁借了钱',
  'Still to repay': '仍需偿还',
  'Repaid': '已偿还',
  'No money borrowed from anyone yet.': '还没有向任何人借钱的记录。',
  'Borrowed money is not income; it is a debt to repay. Pressing “Repaid” reduces the amount due.': '借入的钱不是收入，而是需要偿还的债务。点击“已偿还”会减少欠款。',
  'Transaction history': '交易记录',
  'Month': '月份',
  'Specific date': '指定日期',
  'Today': '今天',
  'Select date': '选择日期',
  'Previous month': '上个月',
  'Next month': '下个月',
  'Sun': '日',
  'Mon': '一',
  'Tue': '二',
  'Wed': '三',
  'Thu': '四',
  'Fri': '五',
  'Sat': '六',
  "Show today's entries": '显示今天的账目',
  'Clear date': '清除日期',
  'All month entries': '本月全部账目',
  'All transactions': '全部交易',
  'Expenses only': '仅支出',
  'Income only': '仅收入',
  'Loans only': '仅借出',
  'Repayments received only': '仅收回款项',
  'Borrowed only': '仅借入',
  'Debt repayments only': '仅偿还债务',
  'Download CSV': '下载 CSV',
  'Date': '日期',
  'Type': '类型',
  'Description': '备注',
  'Action': '操作',
  'Cloud synced tracker • Download a CSV backup regularly': '云端同步记账 • 请定期下载 CSV 备份',
  'Who did you borrow from?': '向谁借的？',
  'Who did you lend to?': '借给了谁？',
  'Loan repaid to me': '对方还款',
  'I repaid a loan': '我已还款',
  'Delete': '删除',
  'No transactions on the selected date.': '所选日期没有交易。',
  'No expenses added this month yet.': '本月还没有添加支出。',
  'owed to you': '欠你',
  'No outstanding receivables.': '没有未收回的款项。',
  'to repay': '待还',
  'No outstanding debts.': '没有未还的债务。',
  'Enter a valid amount.': '请输入有效金额。',
  'Enter the name of the person you borrowed from.': '请输入借款来源的姓名。',
  'Enter the name of the person you lent to.': '请输入借款对象的姓名。',
  'Delete this transaction?': '删除这笔交易？',
  "This month's Family Allowance has already been added.": '本月的家庭生活费已添加。',
  'Monthly allowance': '每月生活费',
  "This month's income has been added. Note that it will be added to the budget above.": '本月收入已添加。注意：这笔收入会计入上方预算。',
  'Selected date': '所选日期',
  "You can change each line's category, currency and amount before importing.": '导入前可修改每一行的类别、货币和金额。',
  'Category / type': '类别 / 类型',
  'Skip': '跳过',
  'Needs review': '需核对',
  'No transactions found to import.': '没有可导入的交易。',
  'Select the date for these entries first.': '请先选择这些账目的日期。',
  'Paste your entries first.': '请先粘贴你的账目。',
  'Not saved to the cloud:': '未保存到云端：',
  'Edit planned expenses': '编辑计划支出',
  '+ Type your own category…': '+ 输入自定义类别…',
  'Enter the expense name': '请输入支出名称',
  '+ Add expense': '+ 添加支出',
  'Reset to default': '恢复默认',
  'Save': '保存',
  'Cancel': '取消',
  'No planned expenses yet. Add one with the button below.': '还没有计划支出，请用下方按钮添加。',
  'Reset to the default list. Are you sure?': '将恢复为默认列表，确定吗？',
  '-- Select an expense --': '-- 选择支出 --',
  '+ Add': '+ 添加',
  'Select an expense first.': '请先选择一项支出。',
  'Edit profile': '编辑资料',
  'Nickname': '昵称',
  'Enter your nickname': '输入你的昵称',
  'Choose an avatar': '选择头像',
  'Changing currency does not convert existing amounts; only the currency name and symbol change. Set the new exchange rate in Settings.': '更改货币不会换算已有金额，只会改变货币名称和符号。请在设置中设定新的汇率。',
  'Edit Currency': '编辑货币',
  'Main Currency': '主货币',
  'Secondary Currency': '副货币',
  'Dark mode': '深色模式',
  'Light mode': '浅色模式',
  'Language': '语言',
  'Logout': '退出登录',
  'Cloud connected': '云端已连接',
  'Saving…': '保存中…',
  'Cloud synced': '云端已同步',
  'Loading cloud…': '正在加载云端…',
  'Loading cloud...': '正在加载云端…',
  'Synced from another device': '已从其他设备同步',
  'Cloud sync error': '云端同步错误',
  'Database setup needed': '需要设置数据库',
  'Render error: ': '渲染错误：',
}));

export const tx = (k) => {
  if (appState.LANG === 'bn') return k;
  const e = I18N_EN.has(k) ? I18N_EN.get(k) : k;
  return appState.LANG === 'zh' && ZH.has(e) ? ZH.get(e) : e;
};

export const tr = tx;

export const known = (k) => I18N_EN.has(k) || ZH.has(k);

const i18nText = new WeakMap();
const i18nAttr = new WeakMap();

export function applyLang() {
  document.documentElement.lang = appState.LANG;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
  const nodes = [];
  let n;
  while ((n = w.nextNode())) nodes.push(n);
  nodes.forEach((node) => {
    const pe = node.parentElement;
    if (!pe) return;
    const pn = pe.nodeName;
    if (pn === 'SCRIPT' || pn === 'STYLE' || pn === 'TEXTAREA' || pe.closest('#authGate')) return;
    let o = i18nText.get(node);
    if (o === undefined) {
      const k0 = node.nodeValue.trim();
      if (!known(k0)) return;
      o = node.nodeValue;
      i18nText.set(node, o);
    }
    const k = o.trim();
    node.nodeValue = appState.LANG === 'bn' ? o : o.replace(k, () => tx(k));
  });
  document.querySelectorAll('[placeholder],[aria-label],[title]').forEach((el) => {
    if (el.closest('#authGate')) return;
    ['placeholder', 'aria-label', 'title'].forEach((a) => {
      if (!el.hasAttribute(a)) return;
      let m = i18nAttr.get(el);
      if (!m) {
        m = {};
        i18nAttr.set(el, m);
      }
      if (m[a] === undefined) {
        const v = el.getAttribute(a);
        if (!known(v)) return;
        m[a] = v;
      }
      el.setAttribute(a, appState.LANG === 'bn' ? m[a] : tx(m[a]));
    });
  });
}

export function refreshLangUI() {
  document.querySelectorAll('.lang-opt').forEach((b) => {
    const on = b.dataset.lang === appState.LANG;
    b.classList.toggle('secondary', !on);
    b.setAttribute('aria-pressed', String(on));
  });
}

let onLangChangedHooks = [];
export function onLangChanged(fn) {
  onLangChangedHooks.push(fn);
}

export function setLang(l) {
  appState.LANG = l === 'bn' || l === 'zh' ? l : 'en';
  try {
    localStorage.setItem('zuhayer_lang', appState.LANG);
  } catch (_) {}
  onLangChangedHooks.forEach((fn) => fn());
  triggerRender();
  applyLang();
  refreshLangUI();
}

export function initLang() {
  const toggle = $('langToggle');
  const options = $('langOptions');
  const closeOptions = () => {
    if (options) options.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  };

  if (toggle && options) {
    toggle.addEventListener('click', () => {
      const open = options.hidden;
      options.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    });
  }

  document.querySelectorAll('.lang-opt').forEach((b) => {
    b.addEventListener('click', () => {
      setLang(b.dataset.lang);
      closeOptions();
    });
  });

  applyLang();
  refreshLangUI();
}
