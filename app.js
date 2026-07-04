// ===== 数据管理 =====
const STORAGE_KEY = 'ledger_data';
const SETTINGS_KEY = 'ledger_settings';

function getDefaultCategories() {
  return {
    expense: ['餐饮', '交通', '购物', '住房', '娱乐', '医疗', '教育', '其他'],
    income: ['工资', '兼职', '投资', '红包', '报销', '其他'],
  };
}

function getDefaultCategoryIcons() {
  return {
    '餐饮': '🍜', '交通': '🚗', '购物': '🛒', '住房': '🏠',
    '娱乐': '🎮', '医疗': '🏥', '教育': '📚', '其他': '📌',
    '工资': '💼', '兼职': '💻', '投资': '📈', '红包': '🧧',
    '报销': '📋',
  };
}

// 可选图标列表（新增分类时供选择）
const AVAILABLE_ICONS = ['🍜','🍔','☕','🎮','📚','🚗','🏠','💊','🎁','💻','👕','🛒','💼','📈','🧧','📋','💰','💸','📌'];

function isBuiltInCategory(type, name) {
  return getDefaultCategories()[type].includes(name);
}

function getDefaultData() {
  return {
    ledgers: [
      {
        id: 'default',
        name: '默认账本',
        records: [],
        categories: getDefaultCategories(),
        budget: 0,
        createdAt: new Date().toISOString(),
      },
    ],
    activeLedgerId: 'default',
  };
}

function migrateData(raw) {
  // 已是新格式
  if (raw.ledgers && Array.isArray(raw.ledgers)) return raw;
  // 从旧格式迁移
  return {
    ledgers: [
      {
        id: 'default',
        name: '默认账本',
        records: (raw.records || []).map(r => ({ ...r })),
        categories: raw.categories || getDefaultCategories(),
        budget: 0,
        createdAt: new Date().toISOString(),
      },
    ],
    activeLedgerId: 'default',
  };
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return migrateData(JSON.parse(raw));
  } catch (e) {
    console.error('数据加载失败', e);
  }
  return getDefaultData();
}

function saveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error('保存数据失败', e);
  }
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return { darkMode: false };
}

function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (e) {
    console.error('保存设置失败', e);
  }
}

function ensureDefaultCategories(data) {
  const defaults = getDefaultCategories();
  const defaultIcons = getDefaultCategoryIcons();
  (data.ledgers || []).forEach(ledger => {
    if (!ledger.categories) ledger.categories = getDefaultCategories();
    if (!ledger.categoryIcons) ledger.categoryIcons = {};
    // 补回缺失的内置分类
    ['expense', 'income'].forEach(type => {
      const current = ledger.categories[type] || [];
      defaults[type].forEach(defCat => {
        if (!current.includes(defCat)) {
          current.unshift(defCat); // 加在最前面
        }
      });
      ledger.categories[type] = current;
      // 补全内置分类的默认图标
      current.forEach(cat => {
        if (defaultIcons[cat] && !ledger.categoryIcons[cat]) {
          ledger.categoryIcons[cat] = defaultIcons[cat];
        }
      });
    });
  });
  return data;
}

function renderEmojiPickers() {
  const pickers = document.querySelectorAll('.emoji-picker');
  pickers.forEach(picker => {
    picker.innerHTML = AVAILABLE_ICONS.map(icon => {
      const isFirst = icon === AVAILABLE_ICONS[0];
      return `<span class="emoji-option${isFirst ? ' selected' : ''}" onclick="selectEmoji(this)">${icon}</span>`;
    }).join('');
  });
}

function selectEmoji(el) {
  const picker = el.parentElement;
  picker.querySelectorAll('.emoji-option').forEach(opt => opt.classList.remove('selected'));
  el.classList.add('selected');
}

let appData = ensureDefaultCategories(loadData());
let appSettings = loadSettings();

// ===== 工具函数 =====
function formatMoney(amount) {
  return '¥' + Math.abs(amount).toFixed(2);
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function getCategoryIcon(category, type) {
  const ledger = getActiveLedger();
  // 优先使用自定义图标
  if (ledger.categoryIcons && ledger.categoryIcons[category]) {
    return ledger.categoryIcons[category];
  }
  // 其次使用内置默认图标
  const defaultIcons = getDefaultCategoryIcons();
  if (defaultIcons[category]) return defaultIcons[category];
  // 兜底
  return type === 'income' ? '💰' : '💸';
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function escapeJs(str) {
  return str.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function getLocalDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function showToast(msg, duration = 2000) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => toast.classList.remove('show'), duration);
}

// ===== 当前账本 =====
function getActiveLedger() {
  let ledger = appData.ledgers.find(l => l.id === appData.activeLedgerId);
  if (!ledger) {
    appData.activeLedgerId = appData.ledgers[0]?.id || 'default';
    ledger = appData.ledgers.find(l => l.id === appData.activeLedgerId);
  }
  return ledger || appData.ledgers[0];
}

// ===== 状态 =====
let currentYear = new Date().getFullYear();
let currentMonth = new Date().getMonth() + 1;
let pieChart = null;
let trendChart = null;
let statsMode = 'month'; // 'month' | 'year'

// ===== 渲染 =====
function renderAll() {
  updateMonthDisplay();
  renderLedgerSelect();
  renderSummary();
  renderBudget();
  renderCategories();
  renderRecords();
  updateCategorySelect();
  updateLedgerManageUI();
  if (isStatsOpen()) renderCharts();
}

function updateMonthDisplay() {
  document.getElementById('currentMonth').textContent = `${currentYear}年${currentMonth}月`;
}

function getMonthRecords() {
  const ledger = getActiveLedger();
  const ym = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
  return (ledger.records || [])
    .filter(r => r.date.startsWith(ym))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

function getYearRecords() {
  const ledger = getActiveLedger();
  const y = `${currentYear}-`;
  return (ledger.records || [])
    .filter(r => r.date.startsWith(y))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function renderSummary() {
  const records = getMonthRecords();
  let income = 0, expense = 0;
  records.forEach(r => {
    if (r.type === 'income') income += r.amount;
    else expense += r.amount;
  });
  const balance = income - expense;

  document.getElementById('balance').textContent = (balance < 0 ? '-' : '') + formatMoney(balance);
  document.getElementById('totalIncome').textContent = formatMoney(income);
  document.getElementById('totalExpense').textContent = formatMoney(expense);

  const balEl = document.getElementById('balance');
  balEl.style.color = balance >= 0 ? 'var(--color-primary)' : 'var(--color-expense)';
}

// ===== 预算 =====
function renderBudget() {
  const ledger = getActiveLedger();
  const budget = ledger.budget || 0;
  const records = getMonthRecords();
  const spent = records.filter(r => r.type === 'expense').reduce((s, r) => s + r.amount, 0);

  const bar = document.getElementById('budgetBar');
  const text = document.getElementById('budgetText');

  bar.classList.remove('warning', 'danger');
  text.classList.remove('over-budget');

  if (!budget || budget === 0) {
    bar.style.width = '0%';
    text.textContent = '尚未设置预算';
  } else {
    const pct = Math.min((spent / budget) * 100, 100);
    bar.style.width = pct + '%';

    if (pct >= 100) {
      bar.classList.add('danger');
      text.classList.add('over-budget');
      text.textContent = `已超支！已花 ${formatMoney(spent)} / 预算 ${formatMoney(budget)}（超出 ${formatMoney(spent - budget)}）`;
    } else if (pct >= 80) {
      bar.classList.add('warning');
      text.textContent = `已花 ${formatMoney(spent)} / 预算 ${formatMoney(budget)}（剩余 ${formatMoney(budget - spent)}）`;
    } else {
      text.textContent = `已花 ${formatMoney(spent)} / 预算 ${formatMoney(budget)}（剩余 ${formatMoney(budget - spent)}）`;
    }
  }

  // 隐藏编辑器
  document.getElementById('budgetEditor').style.display = 'none';
  document.getElementById('budgetEditBtn').textContent = budget ? '修改' : '设置';
}

function showBudgetEditor() {
  const ledger = getActiveLedger();
  document.getElementById('budgetInput').value = ledger.budget || '';
  document.getElementById('budgetEditor').style.display = 'flex';
  document.getElementById('budgetInput').focus();
}

function saveBudget() {
  const val = parseFloat(document.getElementById('budgetInput').value);
  if (isNaN(val) || val < 0) {
    alert('请输入有效的预算金额');
    return;
  }
  const ledger = getActiveLedger();
  ledger.budget = val;
  renderBudget();
  saveData(appData);
  showToast(val > 0 ? `月预算已设为 ${formatMoney(val)}` : '已清除预算');
}

// ===== 账本选择器 =====
function renderLedgerSelect() {
  const select = document.getElementById('ledgerSelect');
  select.innerHTML = appData.ledgers.map(l =>
    `<option value="${l.id}" ${l.id === appData.activeLedgerId ? 'selected' : ''}>${escapeHtml(l.name)}</option>`
  ).join('');
}

function switchLedger(ledgerId) {
  if (appData.activeLedgerId === ledgerId) return;
  appData.activeLedgerId = ledgerId;
  destroyCharts();
  renderAll();
  saveData(appData);
}

function addLedger() {
  const name = prompt('请输入新账本名称：', `账本${appData.ledgers.length + 1}`);
  if (!name || !name.trim()) return;
  const trimmed = name.trim();
  const newLedger = {
    id: genId(),
    name: trimmed,
    records: [],
    categories: getDefaultCategories(),
    budget: 0,
    createdAt: new Date().toISOString(),
  };
  appData.ledgers.push(newLedger);
  appData.activeLedgerId = newLedger.id;
  destroyCharts();
  renderAll();
  saveData(appData);
  showToast(`已创建账本「${trimmed}」`);
}

function renameLedger() {
  const ledger = getActiveLedger();
  const newName = prompt('请输入新名称：', ledger.name);
  if (!newName || !newName.trim() || newName.trim() === ledger.name) return;
  ledger.name = newName.trim();
  renderAll();
  saveData(appData);
  showToast(`已重命名为「${ledger.name}」`);
}

function deleteLedger() {
  if (appData.ledgers.length <= 1) {
    alert('至少保留一个账本');
    return;
  }
  const ledger = getActiveLedger();
  if (!confirm(`确定要删除账本「${ledger.name}」及其所有记录吗？此操作不可恢复。`)) return;
  appData.ledgers = appData.ledgers.filter(l => l.id !== ledger.id);
  appData.activeLedgerId = appData.ledgers[0].id;
  destroyCharts();
  renderAll();
  saveData(appData);
  showToast('账本已删除');
}

function updateLedgerManageUI() {
  const ledger = getActiveLedger();
  const nameEl = document.getElementById('currentLedgerName');
  if (nameEl) nameEl.textContent = ledger.name;
  const delBtn = document.getElementById('deleteLedgerBtn');
}

// ===== 暗色模式 =====
function applyTheme() {
  const isDark = appSettings.darkMode;
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  document.getElementById('darkModeToggle').textContent = isDark ? '☀️' : '🌙';
  // 更新图表配色
  updateChartColors();
}

function toggleDarkMode() {
  appSettings.darkMode = !appSettings.darkMode;
  applyTheme();
  saveSettings(appSettings);
}

// ===== 记录操作 =====
function addRecord(e) {
  e.preventDefault();

  const type = document.querySelector('input[name="type"]:checked').value;
  const amount = parseFloat(document.getElementById('amount').value);
  const category = document.getElementById('category').value;
  const date = document.getElementById('date').value;
  const note = document.getElementById('note').value.trim();

  if (!amount || amount <= 0) { alert('请输入有效金额'); return; }
  if (!category) { alert('请选择分类'); return; }
  if (!date) { alert('请选择日期'); return; }

  const ledger = getActiveLedger();
  ledger.records.push({ id: genId(), type, amount, category, date, note });

  document.getElementById('amount').value = '';
  document.getElementById('note').value = '';
  renderAll();
  saveData(appData);

  // 预算超出提醒
  if (type === 'expense') {
    const budget = ledger.budget || 0;
    if (budget > 0) {
      const ym = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
      const spent = ledger.records
        .filter(r => r.type === 'expense' && r.date.startsWith(ym))
        .reduce((s, r) => s + r.amount, 0);
      if (spent > budget) {
        showToast(`⚠️ 本月已超支 ${formatMoney(spent - budget)}！`, 3000);
      } else if (spent >= budget * 0.9) {
        showToast(`⚠️ 本月预算仅剩 ${formatMoney(budget - spent)}`, 3000);
      }
    }
  }
}

function deleteRecord(id) {
  if (!confirm('确定要删除这条记录吗？')) return;
  const ledger = getActiveLedger();
  ledger.records = ledger.records.filter(r => r.id !== id);
  renderAll();
  saveData(appData);
}

function addCategory(type) {
  const inputId = type === 'expense' ? 'newExpenseCategory' : 'newIncomeCategory';
  const iconPickerId = type === 'expense' ? 'expenseIconPicker' : 'incomeIconPicker';
  const input = document.getElementById(inputId);
  const name = input.value.trim();
  if (!name) { alert('请输入分类名称'); return; }
  const ledger = getActiveLedger();
  if (ledger.categories[type].includes(name)) { alert('该分类已存在'); return; }
  // 获取选中的图标
  const picker = document.getElementById(iconPickerId);
  const selectedIcon = picker ? picker.querySelector('.emoji-option.selected') : null;
  const icon = selectedIcon ? selectedIcon.textContent : (type === 'income' ? '💰' : '💸');
  // 初始化 categoryIcons
  if (!ledger.categoryIcons) ledger.categoryIcons = {};
  ledger.categoryIcons[name] = icon;
  ledger.categories[type].push(name);
  input.value = '';
  // 重置图标选中
  if (picker) {
    picker.querySelectorAll('.emoji-option').forEach(opt => opt.classList.remove('selected'));
    const first = picker.querySelector('.emoji-option');
    if (first) { first.classList.add('selected'); }
  }
  document.querySelector('.category-manager details').open = true;
  renderAll();
  saveData(appData);
}

function deleteCategory(type, name) {
  if (isBuiltInCategory(type, name)) { alert('内置分类不可删除'); return; }
  const ledger = getActiveLedger();
  const hasRecords = ledger.records.some(r => r.type === type && r.category === name);
  if (hasRecords) { alert(`分类"${name}"下有记录，无法删除`); return; }
  if (ledger.categories[type].length <= 1) { alert('至少保留一个分类'); return; }
  ledger.categories[type] = ledger.categories[type].filter(c => c !== name);
  // 清理自定义图标
  if (ledger.categoryIcons && ledger.categoryIcons[name]) {
    delete ledger.categoryIcons[name];
  }
  renderAll();
  saveData(appData);
}

function editCategory(type, oldName) {
  if (isBuiltInCategory(type, oldName)) { alert('内置分类不可修改'); return; }
  const newName = prompt(`修改分类名称：`, oldName);
  if (!newName || !newName.trim() || newName.trim() === oldName) return;
  const trimmed = newName.trim();
  const ledger = getActiveLedger();
  if (ledger.categories[type].includes(trimmed)) { alert('该分类已存在'); return; }
  // 更新分类列表
  ledger.categories[type] = ledger.categories[type].map(c => c === oldName ? trimmed : c);
  // 迁移自定义图标
  if (!ledger.categoryIcons) ledger.categoryIcons = {};
  if (ledger.categoryIcons[oldName]) {
    ledger.categoryIcons[trimmed] = ledger.categoryIcons[oldName];
    delete ledger.categoryIcons[oldName];
  }
  // 更新所有使用该分类的记录
  ledger.records.forEach(r => {
    if (r.type === type && r.category === oldName) {
      r.category = trimmed;
    }
  });
  renderAll();
  saveData(appData);
  showToast(`分类已修改为「${trimmed}」`);
}

function updateCategorySelect() {
  const type = document.querySelector('input[name="type"]:checked').value;
  const select = document.getElementById('category');
  const ledger = getActiveLedger();
  const categories = ledger.categories[type];
  select.innerHTML = '<option value="">选择分类</option>' +
    categories.map(c => `<option value="${escapeHtml(c)}">${getCategoryIcon(c, type)} ${escapeHtml(c)}</option>`).join('');
}

function renderCategories() {
  const ledger = getActiveLedger();
  const expenseList = document.getElementById('expenseCategories');
  const incomeList = document.getElementById('incomeCategories');

  expenseList.innerHTML = ledger.categories.expense.map(c => {
    const builtIn = isBuiltInCategory('expense', c);
    const actions = builtIn ? '' : `
      <span class="cat-edit" title="编辑">✎</span>
      <span class="cat-delete" title="删除">×</span>
    `;
    return `<li data-category="${escapeHtml(c)}" data-type="expense">${getCategoryIcon(c, 'expense')} <span class="cat-name">${escapeHtml(c)}</span>${actions}</li>`;
  }).join('');

  incomeList.innerHTML = ledger.categories.income.map(c => {
    const builtIn = isBuiltInCategory('income', c);
    const actions = builtIn ? '' : `
      <span class="cat-edit" title="编辑">✎</span>
      <span class="cat-delete" title="删除">×</span>
    `;
    return `<li data-category="${escapeHtml(c)}" data-type="income">${getCategoryIcon(c, 'income')} <span class="cat-name">${escapeHtml(c)}</span>${actions}</li>`;
  }).join('');

  // 直接绑定编辑/删除按钮事件
  try {
    expenseList.querySelectorAll('.cat-edit').forEach(btn => {
      btn.onclick = () => {
        try {
          const li = btn.parentElement;
          editCategory(li.getAttribute('data-type'), li.getAttribute('data-category'));
        } catch (e) { alert('编辑出错: ' + e.message); }
      };
    });
    expenseList.querySelectorAll('.cat-delete').forEach(btn => {
      btn.onclick = () => {
        try {
          const li = btn.parentElement;
          deleteCategory(li.getAttribute('data-type'), li.getAttribute('data-category'));
        } catch (e) { alert('删除出错: ' + e.message); }
      };
    });
    incomeList.querySelectorAll('.cat-edit').forEach(btn => {
      btn.onclick = () => {
        try {
          const li = btn.parentElement;
          editCategory(li.getAttribute('data-type'), li.getAttribute('data-category'));
        } catch (e) { alert('编辑出错: ' + e.message); }
      };
    });
    incomeList.querySelectorAll('.cat-delete').forEach(btn => {
      btn.onclick = () => {
        try {
          const li = btn.parentElement;
          deleteCategory(li.getAttribute('data-type'), li.getAttribute('data-category'));
        } catch (e) { alert('删除出错: ' + e.message); }
      };
    });
  } catch (e) { /* 初始渲染时可能还没有按钮 */ }
}

function renderRecords() {
  const records = getMonthRecords();
  const listEl = document.getElementById('recordList');

  if (records.length === 0) {
    listEl.innerHTML = '<p class="empty-hint">暂无记录，开始记一笔吧 ✍️</p>';
    return;
  }

  listEl.innerHTML = records.map(r => {
    const icon = getCategoryIcon(r.category, r.type);
    const iconClass = r.type === 'expense' ? 'expense-icon' : 'income-icon';
    const amountClass = r.type;
    const prefix = r.type === 'income' ? '+' : '-';
    try {
      const dateStr = new Date(r.date).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
      return `
        <div class="record-item">
          <div class="record-left">
            <div class="record-icon ${iconClass}">${icon}</div>
            <div class="record-info">
              <div class="record-category">${escapeHtml(r.category)}</div>
              <div class="record-detail">
                <span>${dateStr}</span>
                ${r.note ? `<span>${escapeHtml(r.note)}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="record-right">
            <div class="record-amount ${amountClass}">${prefix}${formatMoney(r.amount)}</div>
            <button class="btn btn-danger" onclick="deleteRecord('${r.id}')" title="删除">🗑</button>
          </div>
        </div>
      `;
    } catch (e) {
      return '';
    }
  }).join('');
}

// ===== 统计图表 =====
function getChartColors() {
  const isDark = appSettings.darkMode;
  return {
    text: isDark ? '#9ca3af' : '#6b7280',
    grid: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
    pieColors: [
      '#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
      '#06b6d4', '#f97316', '#ec4899', '#84cc16', '#14b8a6',
      '#6366f1', '#e11d48',
    ],
  };
}

function updateChartColors() {
  if (pieChart) {
    const colors = getChartColors();
    if (pieChart.options.plugins.legend) {
      pieChart.options.plugins.legend.labels.color = colors.text;
    }
    pieChart.update();
  }
  if (trendChart) {
    const colors = getChartColors();
    if (trendChart.options.scales.x) {
      trendChart.options.scales.x.ticks.color = colors.text;
      trendChart.options.scales.x.grid.color = colors.grid;
    }
    if (trendChart.options.scales.y) {
      trendChart.options.scales.y.ticks.color = colors.text;
      trendChart.options.scales.y.grid.color = colors.grid;
    }
    if (trendChart.options.plugins.legend) {
      trendChart.options.plugins.legend.labels.color = colors.text;
    }
    trendChart.update();
  }
}

function isStatsOpen() {
  const details = document.getElementById('statsDetails');
  return details && details.open;
}

function destroyCharts() {
  if (pieChart) { pieChart.destroy(); pieChart = null; }
  if (trendChart) { trendChart.destroy(); trendChart = null; }
}

function renderCharts() {
  if (!isStatsOpen()) return;
  if (typeof Chart === 'undefined') return;

  destroyCharts();

  if (statsMode === 'month') {
    renderMonthCharts();
  } else {
    renderYearCharts();
  }
}

function renderMonthCharts() {
  const colors = getChartColors();
  const records = getMonthRecords();
  const expenseRecords = records.filter(r => r.type === 'expense');

  // --- 饼图：当月支出分类占比 ---
  const catMap = {};
  expenseRecords.forEach(r => {
    catMap[r.category] = (catMap[r.category] || 0) + r.amount;
  });
  const catEntries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);

  const pieCtx = document.getElementById('pieChart').getContext('2d');
  if (catEntries.length > 0) {
    pieChart = new Chart(pieCtx, {
      type: 'doughnut',
      data: {
        labels: catEntries.map(e => e[0]),
        datasets: [{
          data: catEntries.map(e => e[1]),
          backgroundColor: colors.pieColors.slice(0, catEntries.length),
          borderColor: appSettings.darkMode ? '#1f2937' : '#fff',
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: colors.text, padding: 16, font: { size: 11 } },
          },
          title: {
            display: true,
            text: `支出分类占比（${currentYear}年${currentMonth}月）`,
            color: colors.text,
            font: { size: 13, weight: 'bold' },
          },
        },
      },
    });
  } else {
    pieChart = new Chart(pieCtx, {
      type: 'doughnut',
      data: { labels: ['暂无数据'], datasets: [{ data: [1], backgroundColor: ['#d1d5db'] }] },
      options: {
        responsive: true,
        plugins: {
          title: { display: true, text: '支出分类占比（暂无数据）', color: colors.text, font: { size: 13, weight: 'bold' } },
        },
      },
    });
  }

  // --- 柱状图：当月每日收支趋势 ---
  renderMonthTrendChart(records, colors);
}

function renderMonthTrendChart(records, colors) {
  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
  const labels = [];
  const expenseData = [];
  const incomeData = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    labels.push(d + '日');
    const dayRecords = records.filter(r => r.date === ds);
    expenseData.push(dayRecords.filter(r => r.type === 'expense').reduce((s, r) => s + r.amount, 0));
    incomeData.push(dayRecords.filter(r => r.type === 'income').reduce((s, r) => s + r.amount, 0));
  }

  const trendCtx = document.getElementById('trendChart').getContext('2d');
  trendChart = new Chart(trendCtx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: '支出', data: expenseData, backgroundColor: '#ef4444', borderRadius: 4 },
        { label: '收入', data: incomeData, backgroundColor: '#10b981', borderRadius: 4 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        title: { display: true, text: `每日收支趋势（${currentYear}年${currentMonth}月）`, color: colors.text, font: { size: 13, weight: 'bold' } },
        legend: { labels: { color: colors.text } },
      },
      scales: {
        x: { ticks: { color: colors.text, maxTicksLimit: 15 }, grid: { color: colors.grid } },
        y: { ticks: { color: colors.text, callback: v => '¥' + v }, grid: { color: colors.grid } },
      },
    },
  });
}

function renderYearCharts() {
  const colors = getChartColors();
  const records = getYearRecords();
  const expenseRecords = records.filter(r => r.type === 'expense');

  // --- 饼图：年度支出分类占比 ---
  const catMap = {};
  expenseRecords.forEach(r => {
    catMap[r.category] = (catMap[r.category] || 0) + r.amount;
  });
  const catEntries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);

  const pieCtx = document.getElementById('pieChart').getContext('2d');
  if (catEntries.length > 0) {
    pieChart = new Chart(pieCtx, {
      type: 'doughnut',
      data: {
        labels: catEntries.map(e => e[0]),
        datasets: [{
          data: catEntries.map(e => e[1]),
          backgroundColor: colors.pieColors.slice(0, catEntries.length),
          borderColor: appSettings.darkMode ? '#1f2937' : '#fff',
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { position: 'bottom', labels: { color: colors.text, padding: 16, font: { size: 11 } } },
          title: { display: true, text: `支出分类占比（${currentYear}年）`, color: colors.text, font: { size: 13, weight: 'bold' } },
        },
      },
    });
  } else {
    pieChart = new Chart(pieCtx, {
      type: 'doughnut',
      data: { labels: ['暂无数据'], datasets: [{ data: [1], backgroundColor: ['#d1d5db'] }] },
      options: {
        responsive: true,
        plugins: {
          title: { display: true, text: '支出分类占比（暂无数据）', color: colors.text, font: { size: 13, weight: 'bold' } },
        },
      },
    });
  }

  // --- 柱状图：月度收支对比 ---
  const labels = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
  const expenseData = [];
  const incomeData = [];

  for (let m = 1; m <= 12; m++) {
    const ym = `${currentYear}-${String(m).padStart(2, '0')}`;
    const mRecords = records.filter(r => r.date.startsWith(ym));
    expenseData.push(mRecords.filter(r => r.type === 'expense').reduce((s, r) => s + r.amount, 0));
    incomeData.push(mRecords.filter(r => r.type === 'income').reduce((s, r) => s + r.amount, 0));
  }

  const trendCtx = document.getElementById('trendChart').getContext('2d');
  trendChart = new Chart(trendCtx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: '支出', data: expenseData, backgroundColor: '#ef4444', borderRadius: 4 },
        { label: '收入', data: incomeData, backgroundColor: '#10b981', borderRadius: 4 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        title: { display: true, text: `月度收支对比（${currentYear}年）`, color: colors.text, font: { size: 13, weight: 'bold' } },
        legend: { labels: { color: colors.text } },
      },
      scales: {
        x: { ticks: { color: colors.text }, grid: { color: colors.grid } },
        y: { ticks: { color: colors.text, callback: v => '¥' + v }, grid: { color: colors.grid } },
      },
    },
  });
}

// ===== 导出 / 导入 =====
function exportJson() {
  const blob = new Blob([JSON.stringify(appData, null, 2)], { type: 'application/json' });
  downloadBlob(blob, `简易记账_全部数据_${getLocalDate()}.json`);
  showToast('JSON 数据已导出');
}

function exportCsv() {
  const ledger = getActiveLedger();
  // BOM 确保 Excel 识别 UTF-8 中文
  const BOM = '﻿';
  const header = '类型,金额,分类,日期,备注';
  const rows = ledger.records.map(r => {
    const type = r.type === 'income' ? '收入' : '支出';
    const note = r.note ? `"${r.note.replace(/"/g, '""')}"` : '';
    return `${type},${r.amount},${r.category},${r.date},${note}`;
  });
  const csv = BOM + header + '\n' + rows.join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `简易记账_${ledger.name}_${getLocalDate()}.csv`);
  showToast('CSV 数据已导出');
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function importJson() {
  document.getElementById('importFileInput').click();
}

function handleImportFile(e) {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (!data.ledgers && !data.records) {
        alert('无效的数据格式：文件缺少 ledgers 或 records 字段');
        return;
      }
      // 迁移旧格式
      const imported = data.ledgers ? data : migrateData(data);

      // 先合并（默认的安全操作）
      imported.ledgers.forEach(impLedger => {
        const existing = appData.ledgers.find(l => l.id === impLedger.id);
        if (existing) {
          // 同名账本：合并记录（去重）
          const existingRecordIds = new Set(existing.records.map(r => r.id));
          impLedger.records.forEach(r => {
            if (!existingRecordIds.has(r.id)) {
              existing.records.push(r);
            }
          });
          // 合并分类
          ['expense', 'income'].forEach(type => {
            impLedger.categories[type].forEach(cat => {
              if (!existing.categories[type].includes(cat)) {
                existing.categories[type].push(cat);
              }
            });
          });
          // 合并图标
          if (impLedger.categoryIcons) {
            if (!existing.categoryIcons) existing.categoryIcons = {};
            Object.keys(impLedger.categoryIcons).forEach(key => {
              if (!existing.categoryIcons[key]) {
                existing.categoryIcons[key] = impLedger.categoryIcons[key];
              }
            });
          }
        } else {
          // 新账本：直接追加
          appData.ledgers.push(impLedger);
        }
      });
      // 如果 activeLedgerId 指向的账本不存在，切换到第一个
      if (!appData.ledgers.find(l => l.id === appData.activeLedgerId)) {
        appData.activeLedgerId = appData.ledgers[0]?.id || 'default';
      }

      // 导入后跳转到导入的账本
      const targetId = imported.activeLedgerId || imported.ledgers[0]?.id;
      if (targetId && appData.ledgers.find(l => l.id === targetId)) {
        appData.activeLedgerId = targetId;
      }

      const targetLedger = appData.ledgers.find(l => l.id === appData.activeLedgerId);
      document.getElementById('importFileInput').value = '';
      destroyCharts();
      renderAll();
      saveData(appData);
      showToast(`数据已导入，已切换到「${targetLedger?.name || '默认账本'}」`);
    } catch (err) {
      alert('文件解析失败：' + err.message);
    }
  };
  reader.readAsText(file);
}

// ===== 事件绑定 =====
document.getElementById('recordForm').addEventListener('submit', addRecord);

document.getElementById('prevMonth').addEventListener('click', () => {
  if (currentMonth === 1) { currentMonth = 12; currentYear--; }
  else { currentMonth--; }
  destroyCharts();
  renderAll();
});

document.getElementById('nextMonth').addEventListener('click', () => {
  if (currentMonth === 12) { currentMonth = 1; currentYear++; }
  else { currentMonth++; }
  destroyCharts();
  renderAll();
});

document.querySelectorAll('input[name="type"]').forEach(radio => {
  radio.addEventListener('change', updateCategorySelect);
});

// 暗色模式
document.getElementById('darkModeToggle').addEventListener('click', toggleDarkMode);

// 账本切换
document.getElementById('ledgerSelect').addEventListener('change', (e) => {
  switchLedger(e.target.value);
});

document.getElementById('addLedgerBtn').addEventListener('click', addLedger);

// 预算
document.getElementById('budgetEditBtn').addEventListener('click', showBudgetEditor);
document.getElementById('budgetSaveBtn').addEventListener('click', saveBudget);
document.getElementById('budgetCancelBtn').addEventListener('click', () => {
  document.getElementById('budgetEditor').style.display = 'none';
});

// 统计
document.getElementById('statsDetails').addEventListener('toggle', (e) => {
  if (e.target.open) {
    renderCharts();
  } else {
    destroyCharts();
  }
});

document.querySelectorAll('.stats-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.stats-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    statsMode = tab.dataset.mode;
    if (isStatsOpen()) renderCharts();
  });
});

// 导出
document.getElementById('exportJsonBtn').addEventListener('click', exportJson);
document.getElementById('exportCsvBtn').addEventListener('click', exportCsv);

// 导入
document.getElementById('importJsonBtn').addEventListener('click', importJson);
document.getElementById('importFileInput').addEventListener('change', handleImportFile);

// 账本管理（数据管理区）
document.getElementById('renameLedgerBtn').addEventListener('click', renameLedger);
document.getElementById('deleteLedgerBtn').addEventListener('click', deleteLedger);

// 分类输入回车
document.getElementById('newExpenseCategory').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); addCategory('expense'); }
});
document.getElementById('newIncomeCategory').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); addCategory('income'); }
});

// 预算编辑器回车
document.getElementById('budgetInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); saveBudget(); }
});

// ===== 全局错误处理 =====
window.addEventListener('error', (e) => {
  console.error('全局错误:', e.message, e.filename, e.lineno);
});

// ===== Service Worker 注册 =====
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {
      // 静默失败，离线功能不可用但不影响主功能
    });
  });
}

// ===== 初始化 =====
document.getElementById('date').value = getLocalDate();
renderEmojiPickers();
applyTheme();
updateLedgerManageUI();
renderAll();
