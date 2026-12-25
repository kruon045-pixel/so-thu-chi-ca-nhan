/* ==========================================================================
   Sổ Thu Chi — Personal Finance Web App Logic
   Local-first storage + 2-way Google Sheets / Apps Script sync
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEYS = {
    tx: 'stc_transactions_v1',
    budgets: 'stc_budgets_v1',
    config: 'stc_config_v1',
    theme: 'stc_theme_v1',
  };

  const CATEGORIES = {
    expense: [
      'Ăn uống',
      'Đi lại',
      'Nhà cửa & Điện nước',
      'Mua sắm',
      'Sức khỏe',
      'Giải trí',
      'Giáo dục',
      'Gia đình',
      'Khác',
    ],
    income: [
      'Lương chính',
      'Thưởng',
      'Thu nhập phụ',
      'Đầu tư',
      'Quà tặng',
      'Khác',
    ],
  };

  const WALLETS = ['Tiền mặt', 'Ngân hàng', 'Ví điện tử', 'Thẻ tín dụng'];

  const CATEGORY_COLORS = [
    '#0f766e', '#d9483b', '#2563eb', '#d97706', '#059669',
    '#64748b', '#0891b2', '#be123c', '#4f46e5',
  ];

  const VIEW_TITLES = {
    overview: 'Tổng quan',
    transactions: 'Sổ giao dịch',
    budgets: 'Ngân sách tháng',
    reports: 'Báo cáo tài chính',
    settings: 'Kết nối Sheet & Cài đặt',
  };

  const state = {
    transactions: [],
    budgets: {},
    config: { apiUrl: '', apiKey: '' },
    selectedMonth: getCurrentMonth(),
    currentView: 'overview',
    modalType: 'expense',
    charts: { cashflow: null, category: null },
    gasCode: '',
  };

  // ---------- Helpers ----------
  function getCurrentMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  function shiftMonth(ym, delta) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function formatMonthLabel(ym) {
    const [y, m] = ym.split('-').map(Number);
    return `T${m}/${y}`;
  }

  function formatVND(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('vi-VN').format(Math.round(num)) + ' ₫';
  }

  function formatShortVND(amount) {
    const num = Number(amount) || 0;
    const abs = Math.abs(num);
    if (abs >= 1e9) return `${(num / 1e9).toFixed(1)}tỷ`;
    if (abs >= 1e6) return `${(num / 1e6).toFixed(1)}tr`;
    if (abs >= 1e3) return `${Math.round(num / 1e3)}k`;
    return `${num}`;
  }

  function formatDateVN(isoDate) {
    if (!isoDate) return '';
    const parts = String(isoDate).slice(0, 10).split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function uid() {
    return 'tx_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function toast(message, type = 'default') {
    const wrap = document.getElementById('toast-container');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  // ---------- Sample Seed Data ----------
  function buildSeedData() {
    const m0 = getCurrentMonth();
    const m1 = shiftMonth(m0, -1);
    const m2 = shiftMonth(m0, -2);
    const m3 = shiftMonth(m0, -3);
    const m4 = shiftMonth(m0, -4);
    const m5 = shiftMonth(m0, -5);

    const makeDate = (ym, day) => `${ym}-${String(day).padStart(2, '0')}`;
    const transactions = [
      // Current month
      { id: 'seed_1', date: makeDate(m0, 1), type: 'income', category: 'Lương chính', wallet: 'Ngân hàng', amount: 18500000, note: 'Lương tháng này' },
      { id: 'seed_2', date: makeDate(m0, 2), type: 'expense', category: 'Nhà cửa & Điện nước', wallet: 'Ngân hàng', amount: 4200000, note: 'Tiền thuê nhà & điện nước' },
      { id: 'seed_3', date: makeDate(m0, 4), type: 'expense', category: 'Ăn uống', wallet: 'Ví điện tử', amount: 1450000, note: 'Đi chợ & nấu ăn tuần 1' },
      { id: 'seed_4', date: makeDate(m0, 6), type: 'expense', category: 'Đi lại', wallet: 'Tiền mặt', amount: 450000, note: 'Đổ xăng & gửi xe' },
      { id: 'seed_5', date: makeDate(m0, 9), type: 'income', category: 'Thu nhập phụ', wallet: 'Ngân hàng', amount: 3200000, note: 'Dự án freelance' },
      { id: 'seed_6', date: makeDate(m0, 11), type: 'expense', category: 'Mua sắm', wallet: 'Thẻ tín dụng', amount: 1850000, note: 'Đồ gia dụng & quần áo' },
      { id: 'seed_7', date: makeDate(m0, 13), type: 'expense', category: 'Giải trí', wallet: 'Ví điện tử', amount: 620000, note: 'Cà phê & xem phim cuối tuần' },
      { id: 'seed_8', date: makeDate(m0, 15), type: 'expense', category: 'Sức khỏe', wallet: 'Ngân hàng', amount: 780000, note: 'Phòng tập & vitamin' },
      { id: 'seed_9', date: makeDate(m0, 18), type: 'expense', category: 'Ăn uống', wallet: 'Ví điện tử', amount: 1620000, note: 'Ăn trưa văn phòng & siêu thị' },
      { id: 'seed_10', date: makeDate(m0, 20), type: 'expense', category: 'Giáo dục', wallet: 'Ngân hàng', amount: 950000, note: 'Khóa học trực tuyến' },
      // Previous months for meaningful 6-month chart
      { id: 'seed_11', date: makeDate(m1, 1), type: 'income', category: 'Lương chính', wallet: 'Ngân hàng', amount: 18500000, note: 'Lương tháng trước' },
      { id: 'seed_12', date: makeDate(m1, 5), type: 'expense', category: 'Nhà cửa & Điện nước', wallet: 'Ngân hàng', amount: 4300000, note: 'Tiền nhà & internet' },
      { id: 'seed_13', date: makeDate(m1, 12), type: 'expense', category: 'Ăn uống', wallet: 'Ví điện tử', amount: 3450000, note: 'Chi phí ăn uống cả tháng' },
      { id: 'seed_14', date: makeDate(m1, 19), type: 'expense', category: 'Mua sắm', wallet: 'Thẻ tín dụng', amount: 2800000, note: 'Mua sắm cá nhân' },
      { id: 'seed_15', date: makeDate(m2, 1), type: 'income', category: 'Lương chính', wallet: 'Ngân hàng', amount: 18000000, note: 'Lương' },
      { id: 'seed_16', date: makeDate(m2, 10), type: 'expense', category: 'Nhà cửa & Điện nước', wallet: 'Ngân hàng', amount: 4100000, note: 'Tiền nhà' },
      { id: 'seed_17', date: makeDate(m2, 16), type: 'expense', category: 'Ăn uống', wallet: 'Tiền mặt', amount: 3900000, note: 'Ăn uống & tiệc nhóm' },
      { id: 'seed_18', date: makeDate(m3, 1), type: 'income', category: 'Lương chính', wallet: 'Ngân hàng', amount: 18000000, note: 'Lương' },
      { id: 'seed_19', date: makeDate(m3, 14), type: 'expense', category: 'Gia đình', wallet: 'Ngân hàng', amount: 8600000, note: 'Chi phí sinh hoạt & biếu gia đình' },
      { id: 'seed_20', date: makeDate(m4, 1), type: 'income', category: 'Lương chính', wallet: 'Ngân hàng', amount: 17500000, note: 'Lương' },
      { id: 'seed_21', date: makeDate(m4, 18), type: 'expense', category: 'Ăn uống', wallet: 'Ví điện tử', amount: 7400000, note: 'Tổng chi sinh hoạt' },
      { id: 'seed_22', date: makeDate(m5, 1), type: 'income', category: 'Lương chính', wallet: 'Ngân hàng', amount: 17500000, note: 'Lương' },
      { id: 'seed_23', date: makeDate(m5, 22), type: 'expense', category: 'Nhà cửa & Điện nước', wallet: 'Ngân hàng', amount: 9100000, note: 'Tổng chi tháng' },
    ];

    const budgets = {
      'Ăn uống': 4000000,
      'Đi lại': 1000000,
      'Nhà cửa & Điện nước': 4500000,
      'Mua sắm': 2500000,
      'Sức khỏe': 1000000,
      'Giải trí': 1200000,
      'Giáo dục': 1500000,
      'Gia đình': 2000000,
      'Khác': 800000,
    };

    return { transactions, budgets };
  }

  // ---------- Storage ----------
  function loadState() {
    try {
      const savedTx = JSON.parse(localStorage.getItem(STORAGE_KEYS.tx) || 'null');
      const savedBudgets = JSON.parse(localStorage.getItem(STORAGE_KEYS.budgets) || 'null');
      const savedConfig = JSON.parse(localStorage.getItem(STORAGE_KEYS.config) || 'null');

      if (Array.isArray(savedTx) && savedTx.length >= 0) {
        state.transactions = savedTx;
      } else {
        const seed = buildSeedData();
        state.transactions = seed.transactions;
        state.budgets = seed.budgets;
        saveLocal();
      }

      if (savedBudgets && typeof savedBudgets === 'object') {
        state.budgets = savedBudgets;
      } else if (!Object.keys(state.budgets).length) {
        state.budgets = buildSeedData().budgets;
      }

      if (savedConfig && typeof savedConfig === 'object') {
        state.config = { apiUrl: savedConfig.apiUrl || '', apiKey: savedConfig.apiKey || '' };
      }
    } catch {
      const seed = buildSeedData();
      state.transactions = seed.transactions;
      state.budgets = seed.budgets;
    }

    const theme = localStorage.getItem(STORAGE_KEYS.theme) || 'light';
    applyTheme(theme);
  }

  function saveLocal() {
    localStorage.setItem(STORAGE_KEYS.tx, JSON.stringify(state.transactions));
    localStorage.setItem(STORAGE_KEYS.budgets, JSON.stringify(state.budgets));
    localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(state.config));
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEYS.theme, theme);
    const moon = document.getElementById('theme-icon-moon');
    const sun = document.getElementById('theme-icon-sun');
    if (moon && sun) {
      moon.style.display = theme === 'dark' ? 'none' : 'block';
      sun.style.display = theme === 'dark' ? 'block' : 'none';
    }
    if (state.currentView === 'overview') {
      renderCharts();
    }
  }

  // ---------- Google Apps Script Sync ----------
  function setSyncUI(status, text) {
    const pill = document.getElementById('sync-status-pill');
    const label = document.getElementById('sync-status-text');
    if (!pill || !label) return;
    pill.classList.remove('connected', 'syncing', 'error');
    if (status === 'connected') pill.classList.add('connected');
    if (status === 'syncing') pill.classList.add('syncing');
    if (status === 'error') pill.classList.add('error');
    label.textContent = text;
  }

  function isRemoteEnabled() {
    return Boolean(state.config.apiUrl && state.config.apiUrl.trim().startsWith('https://'));
  }

  async function apiCall(action, payload = {}) {
    if (!isRemoteEnabled()) return null;
    const body = JSON.stringify({
      action,
      apiKey: state.config.apiKey || '',
      ...payload,
    });
    const res = await fetch(state.config.apiUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body,
      redirect: 'follow',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && data.ok === false) {
      throw new Error(data.error || 'Lỗi từ Apps Script');
    }
    return data;
  }

  async function syncFromRemote(showToast = true) {
    if (!isRemoteEnabled()) {
      setSyncUI('local', 'Chế độ lưu trữ máy');
      if (showToast) toast('Chưa cấu hình URL Apps Script. Đang dùng dữ liệu trên máy.');
      return false;
    }
    setSyncUI('syncing', 'Đang đồng bộ...');
    try {
      const data = await apiCall('list');
      if (Array.isArray(data.transactions)) {
        state.transactions = data.transactions.map((t) => ({
          ...t,
          amount: Number(t.amount) || 0,
          date: String(t.date || '').slice(0, 10),
        }));
      }
      if (data.budgets && typeof data.budgets === 'object' && Object.keys(data.budgets).length) {
        state.budgets = data.budgets;
      }
      saveLocal();
      setSyncUI('connected', 'Đã kết nối Google Sheet');
      renderAll();
      if (showToast) toast('Đồng bộ thành công với Google Sheet!', 'success');
      return true;
    } catch (err) {
      setSyncUI('error', 'Lỗi kết nối Sheet');
      if (showToast) toast(`Không thể đồng bộ: ${err.message}`, 'error');
      return false;
    }
  }

  // ---------- Computed Stats ----------
  function getSortedTx() {
    return [...state.transactions].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return String(b.id).localeCompare(String(a.id));
    });
  }

  function getMonthTx(ym) {
    return getSortedTx().filter((t) => String(t.date).startsWith(ym));
  }

  function sumByType(list, type) {
    return list.filter((t) => t.type === type).reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  }

  function getExpenseByCategory(list) {
    const map = {};
    list.filter((t) => t.type === 'expense').forEach((t) => {
      map[t.category] = (map[t.category] || 0) + (Number(t.amount) || 0);
    });
    return map;
  }

  // ---------- Renderers ----------
  function renderAll() {
    const monthInput = document.getElementById('month-filter');
    if (monthInput) monthInput.value = state.selectedMonth;

    renderOverview();
    renderTransactions();
    renderBudgets();
    renderReports();
  }

  function renderTxIcon(type) {
    if (type === 'income') {
      return `<div class="tx-icon income" aria-hidden="true"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg></div>`;
    }
    return `<div class="tx-icon expense" aria-hidden="true"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/></svg></div>`;
  }

  function renderTxRow(tx, showActions = true) {
    const sign = tx.type === 'income' ? '+' : '-';
    const actionsHtml = showActions
      ? `<div class="tx-actions">
          <button class="tx-action-btn" type="button" data-edit-id="${escapeHtml(tx.id)}" aria-label="Sửa giao dịch" title="Sửa">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
          </button>
          <button class="tx-action-btn delete" type="button" data-delete-id="${escapeHtml(tx.id)}" aria-label="Xóa giao dịch" title="Xóa">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
          </button>
        </div>`
      : '';

    return `
      <div class="tx-row">
        ${renderTxIcon(tx.type)}
        <div class="tx-main">
          <div class="tx-title">${escapeHtml(tx.note || tx.category)}</div>
          <div class="tx-meta">
            <span>${formatDateVN(tx.date)}</span>
            <span class="badge ${tx.type}">${escapeHtml(tx.category)}</span>
            <span>${escapeHtml(tx.wallet)}</span>
          </div>
        </div>
        <div class="tx-amount tabular ${tx.type}">${sign}${formatVND(tx.amount)}</div>
        ${actionsHtml}
      </div>
    `;
  }

  function renderEmptyState(message) {
    return `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        <div>${escapeHtml(message)}</div>
      </div>
    `;
  }

  function renderDelta(curr, prev, inverse = false) {
    if (!prev) return `Chưa có dữ liệu ${formatMonthLabel(shiftMonth(state.selectedMonth, -1))}`;
    const pct = Math.round(((curr - prev) / prev) * 100);
    if (pct === 0) return `Bằng tháng trước`;
    const isGood = inverse ? pct < 0 : pct > 0;
    const cls = isGood ? 'delta-up' : 'delta-down';
    const sign = pct > 0 ? '+' : '';
    return `<span class="${cls}">${sign}${pct}%</span> so với tháng trước`;
  }

  function renderOverview() {
    const monthTx = getMonthTx(state.selectedMonth);
    const prevTx = getMonthTx(shiftMonth(state.selectedMonth, -1));

    const totalIncomeAll = sumByType(state.transactions, 'income');
    const totalExpenseAll = sumByType(state.transactions, 'expense');
    const totalBalance = totalIncomeAll - totalExpenseAll;

    const income = sumByType(monthTx, 'income');
    const expense = sumByType(monthTx, 'expense');
    const net = income - expense;
    const savingsRate = income > 0 ? Math.round((net / income) * 100) : 0;

    document.getElementById('stat-balance').textContent = formatVND(totalBalance);
    document.getElementById('stat-balance-meta').textContent = `${state.transactions.length} giao dịch đã ghi nhận`;
    document.getElementById('stat-income').textContent = formatVND(income);
    document.getElementById('stat-income-delta').innerHTML = renderDelta(income, sumByType(prevTx, 'income'), false);
    document.getElementById('stat-expense').textContent = formatVND(expense);
    document.getElementById('stat-expense-delta').innerHTML = renderDelta(expense, sumByType(prevTx, 'expense'), true);
    document.getElementById('stat-net').textContent = formatVND(net);
    document.getElementById('stat-savings-rate').textContent = `Tỷ lệ tiết kiệm: ${savingsRate}%`;

    const recentWrap = document.getElementById('recent-tx-list');
    recentWrap.innerHTML = monthTx.length
      ? monthTx.slice(0, 6).map((t) => renderTxRow(t, false)).join('')
      : renderEmptyState('Chưa có giao dịch trong tháng này. Nhấn "Ghi giao dịch" để bắt đầu.');

    const catMap = getExpenseByCategory(monthTx);
    const topCats = Object.entries(state.budgets)
      .filter(([, limit]) => Number(limit) > 0)
      .map(([cat, limit]) => ({ cat, limit: Number(limit), spent: catMap[cat] || 0 }))
      .sort((a, b) => (b.spent / b.limit) - (a.spent / a.limit))
      .slice(0, 4);

    const budgetWrap = document.getElementById('overview-budget-list');
    budgetWrap.innerHTML = topCats.length
      ? topCats.map(({ cat, limit, spent }) => {
          const pct = Math.min(100, Math.round((spent / limit) * 100));
          const stateCls = pct >= 100 ? 'over' : pct >= 75 ? 'warn' : '';
          return `
            <div class="budget-item">
              <div class="budget-top">
                <span class="budget-name">${escapeHtml(cat)}</span>
                <span class="badge ${pct >= 100 ? 'expense' : pct >= 75 ? 'warning' : ''}">${pct}%</span>
              </div>
              <div class="budget-track"><div class="budget-fill ${stateCls}" style="width:${pct}%"></div></div>
              <div class="budget-nums tabular">
                <span>${formatVND(spent)}</span>
                <span>Hạn mức ${formatVND(limit)}</span>
              </div>
            </div>
          `;
        }).join('')
      : renderEmptyState('Chưa thiết lập ngân sách.');

    document.getElementById('chart-category-sub').textContent = `Phân bổ theo danh mục ${formatMonthLabel(state.selectedMonth)}`;
    renderCharts();
  }

  function renderCharts() {
    if (typeof Chart === 'undefined') return;
    const styles = getComputedStyle(document.documentElement);
    const textMuted = styles.getPropertyValue('--text-secondary').trim() || '#53625b';
    const gridColor = styles.getPropertyValue('--border').trim() || '#dfe4de';
    const incomeColor = styles.getPropertyValue('--income').trim() || '#059669';
    const expenseColor = styles.getPropertyValue('--expense').trim() || '#d9483b';

    // 1. 6-month cashflow bar chart
    const labels = [];
    const incomeSeries = [];
    const expenseSeries = [];
    for (let i = 5; i >= 0; i--) {
      const ym = shiftMonth(state.selectedMonth, -i);
      const list = getMonthTx(ym);
      labels.push(formatMonthLabel(ym));
      incomeSeries.push(sumByType(list, 'income'));
      expenseSeries.push(sumByType(list, 'expense'));
    }

    const cfCanvas = document.getElementById('chart-cashflow');
    if (cfCanvas) {
      if (state.charts.cashflow) state.charts.cashflow.destroy();
      state.charts.cashflow = new Chart(cfCanvas, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            { label: 'Thu nhập', data: incomeSeries, backgroundColor: incomeColor, borderRadius: 6, maxBarThickness: 28 },
            { label: 'Chi tiêu', data: expenseSeries, backgroundColor: expenseColor, borderRadius: 6, maxBarThickness: 28 },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'top', align: 'end', labels: { color: textMuted, boxWidth: 10, usePointStyle: true } },
            tooltip: {
              callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatVND(ctx.raw)}` },
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: textMuted } },
            y: {
              beginAtZero: true,
              grid: { color: gridColor },
              ticks: { color: textMuted, callback: (v) => formatShortVND(v) },
            },
          },
        },
      });
    }

    // 2. Category doughnut chart
    const catMap = getExpenseByCategory(getMonthTx(state.selectedMonth));
    const entries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    const catCanvas = document.getElementById('chart-category');
    if (catCanvas) {
      if (state.charts.category) state.charts.category.destroy();
      state.charts.category = new Chart(catCanvas, {
        type: 'doughnut',
        data: {
          labels: entries.length ? entries.map((e) => e[0]) : ['Chưa có chi tiêu'],
          datasets: [{
            data: entries.length ? entries.map((e) => e[1]) : [1],
            backgroundColor: entries.length ? CATEGORY_COLORS.slice(0, entries.length) : [gridColor],
            borderWidth: 0,
            hoverOffset: 6,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: {
            legend: { position: 'bottom', labels: { color: textMuted, boxWidth: 10, usePointStyle: true, padding: 12 } },
            tooltip: {
              callbacks: {
                label: (ctx) => entries.length ? `${ctx.label}: ${formatVND(ctx.raw)}` : 'Chưa có dữ liệu',
              },
            },
          },
        },
      });
    }
  }

  function getFilteredTransactions() {
    const search = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();
    const type = document.getElementById('filter-type')?.value || 'all';
    const cat = document.getElementById('filter-category')?.value || 'all';
    const wallet = document.getElementById('filter-wallet')?.value || 'all';
    const scope = document.getElementById('filter-scope')?.value || 'month';

    return getSortedTx().filter((t) => {
      if (scope === 'month' && !String(t.date).startsWith(state.selectedMonth)) return false;
      if (type !== 'all' && t.type !== type) return false;
      if (cat !== 'all' && t.category !== cat) return false;
      if (wallet !== 'all' && t.wallet !== wallet) return false;
      if (search) {
        const hay = `${t.note || ''} ${t.category || ''} ${t.wallet || ''} ${t.date || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
  }

  function renderTransactions() {
    const list = getFilteredTransactions();
    document.getElementById('tx-count-label').textContent = `${list.length} giao dịch`;
    const wrap = document.getElementById('all-tx-list');
    wrap.innerHTML = list.length
      ? list.map((t) => renderTxRow(t, true)).join('')
      : renderEmptyState('Không tìm thấy giao dịch phù hợp bộ lọc.');
  }

  function renderBudgets() {
    const monthTx = getMonthTx(state.selectedMonth);
    const catMap = getExpenseByCategory(monthTx);

    let totalLimit = 0;
    let totalSpent = 0;

    const cardsHtml = CATEGORIES.expense.map((cat) => {
      const limit = Number(state.budgets[cat] || 0);
      const spent = Number(catMap[cat] || 0);
      totalLimit += limit;
      totalSpent += spent;
      const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
      const barPct = Math.min(100, pct);
      const stateCls = pct >= 100 ? 'over' : pct >= 75 ? 'warn' : '';
      const badgeCls = pct >= 100 ? 'expense' : pct >= 75 ? 'warning' : '';
      const statusText = pct >= 100 ? 'Vượt hạn mức' : pct >= 75 ? 'Sắp chạm mức' : 'An toàn';

      return `
        <article class="card budget-item">
          <div class="budget-top">
            <span class="budget-name">${escapeHtml(cat)}</span>
            <span class="badge ${badgeCls}">${limit > 0 ? `${pct}% • ${statusText}` : 'Chưa đặt'}</span>
          </div>
          <div class="budget-track"><div class="budget-fill ${stateCls}" style="width:${barPct}%"></div></div>
          <div class="budget-nums tabular">
            <span>Đã chi: <strong>${formatVND(spent)}</strong></span>
            <span>Hạn mức: ${formatVND(limit)}</span>
          </div>
        </article>
      `;
    }).join('');

    document.getElementById('budget-total-limit').textContent = formatVND(totalLimit);
    document.getElementById('budget-total-spent').textContent = formatVND(totalSpent);
    document.getElementById('budget-total-left').textContent = formatVND(totalLimit - totalSpent);
    document.getElementById('budget-cards-grid').innerHTML = cardsHtml;
  }

  function renderReports() {
    const monthTx = getMonthTx(state.selectedMonth);
    const [y, m] = state.selectedMonth.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const income = sumByType(monthTx, 'income');
    const expense = sumByType(monthTx, 'expense');
    const net = income - expense;
    const savingsPct = income > 0 ? Math.round((net / income) * 100) : 0;

    document.getElementById('report-daily-avg').textContent = formatVND(expense / daysInMonth);
    document.getElementById('report-days-note').textContent = `Chia đều cho ${daysInMonth} ngày của ${formatMonthLabel(state.selectedMonth)}`;
    document.getElementById('report-savings-pct').textContent = `${savingsPct}%`;

    const catMap = getExpenseByCategory(monthTx);
    const ranking = Object.entries(catMap).sort((a, b) => b[1] - a[1]);

    if (ranking.length) {
      document.getElementById('report-top-cat').textContent = ranking[0][0];
      document.getElementById('report-top-cat-val').textContent = formatVND(ranking[0][1]);
    } else {
      document.getElementById('report-top-cat').textContent = '—';
      document.getElementById('report-top-cat-val').textContent = '0 ₫';
    }

    const rankWrap = document.getElementById('report-cat-ranking');
    rankWrap.innerHTML = ranking.length
      ? ranking.map(([cat, amt]) => {
          const pct = expense > 0 ? Math.round((amt / expense) * 100) : 0;
          return `
            <div class="budget-item">
              <div class="budget-top">
                <span class="budget-name">${escapeHtml(cat)}</span>
                <span class="tabular"><strong>${formatVND(amt)}</strong> <span class="badge">${pct}%</span></span>
              </div>
              <div class="budget-track"><div class="budget-fill" style="width:${pct}%"></div></div>
            </div>
          `;
        }).join('')
      : renderEmptyState('Chưa có khoản chi nào trong tháng này.');

    const walletMap = {};
    WALLETS.forEach((w) => { walletMap[w] = 0; });
    state.transactions.forEach((t) => {
      const sign = t.type === 'income' ? 1 : -1;
      walletMap[t.wallet] = (walletMap[t.wallet] || 0) + sign * (Number(t.amount) || 0);
    });

    document.getElementById('report-wallets-grid').innerHTML = Object.entries(walletMap)
      .map(([w, bal]) => `
        <div class="wallet-card">
          <span class="wallet-name">${escapeHtml(w)}</span>
          <span class="wallet-bal tabular ${bal >= 0 ? 'delta-up' : 'delta-down'}">${formatVND(bal)}</span>
        </div>
      `).join('');
  }

  // ---------- Populate Filter & Form Selects ----------
  function populateStaticSelects() {
    const filterCat = document.getElementById('filter-category');
    const allCats = [...new Set([...CATEGORIES.expense, ...CATEGORIES.income])];
    filterCat.innerHTML = `<option value="all">Tất cả danh mục</option>` +
      allCats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');

    const filterWallet = document.getElementById('filter-wallet');
    filterWallet.innerHTML = `<option value="all">Tất cả ví</option>` +
      WALLETS.map((w) => `<option value="${escapeHtml(w)}">${escapeHtml(w)}</option>`).join('');

    const txWallet = document.getElementById('tx-wallet');
    txWallet.innerHTML = WALLETS.map((w) => `<option value="${escapeHtml(w)}">${escapeHtml(w)}</option>`).join('');

    refreshTxCategoryOptions('expense');
  }

  function refreshTxCategoryOptions(type, selectedValue = '') {
    const sel = document.getElementById('tx-category');
    const list = CATEGORIES[type] || CATEGORIES.expense;
    sel.innerHTML = list.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (selectedValue && list.includes(selectedValue)) sel.value = selectedValue;
  }

  // ---------- Navigation ----------
  function switchView(viewName) {
    state.currentView = viewName;
    document.querySelectorAll('.view-panel').forEach((el) => el.classList.remove('active'));
    document.getElementById(`view-${viewName}`)?.classList.add('active');

    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });

    document.getElementById('page-title').textContent = VIEW_TITLES[viewName] || 'Sổ Thu Chi';
    if (viewName === 'overview') renderCharts();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- Transaction Modal ----------
  function openTxModal(tx = null) {
    const modal = document.getElementById('tx-modal');
    const title = document.getElementById('tx-modal-title');
    const form = document.getElementById('tx-form');
    form.reset();

    if (tx) {
      title.textContent = 'Cập nhật giao dịch';
      document.getElementById('tx-id').value = tx.id;
      setModalType(tx.type);
      refreshTxCategoryOptions(tx.type, tx.category);
      document.getElementById('tx-amount').value = tx.amount;
      document.getElementById('tx-wallet').value = tx.wallet;
      document.getElementById('tx-date').value = tx.date;
      document.getElementById('tx-note').value = tx.note || '';
    } else {
      title.textContent = 'Ghi giao dịch mới';
      document.getElementById('tx-id').value = '';
      setModalType('expense');
      refreshTxCategoryOptions('expense');
      document.getElementById('tx-date').value = new Date().toISOString().slice(0, 10);
    }

    modal.classList.add('open');
    setTimeout(() => document.getElementById('tx-amount').focus(), 80);
  }

  function closeTxModal() {
    document.getElementById('tx-modal').classList.remove('open');
  }

  function setModalType(type) {
    state.modalType = type;
    document.getElementById('type-expense-btn').classList.toggle('active', type === 'expense');
    document.getElementById('type-income-btn').classList.toggle('active', type === 'income');
    refreshTxCategoryOptions(type);
  }

  async function handleSaveTx(e) {
    e.preventDefault();
    const id = document.getElementById('tx-id').value;
    const amount = Number(document.getElementById('tx-amount').value);
    if (!amount || amount <= 0) {
      toast('Vui lòng nhập số tiền hợp lệ lớn hơn 0.', 'error');
      return;
    }

    const tx = {
      id: id || uid(),
      type: state.modalType,
      amount,
      category: document.getElementById('tx-category').value,
      wallet: document.getElementById('tx-wallet').value,
      date: document.getElementById('tx-date').value,
      note: document.getElementById('tx-note').value.trim(),
    };

    const isEdit = Boolean(id);
    if (isEdit) {
      const idx = state.transactions.findIndex((t) => t.id === id);
      if (idx !== -1) state.transactions[idx] = tx;
    } else {
      state.transactions.push(tx);
    }

    state.selectedMonth = tx.date.slice(0, 7);
    saveLocal();
    renderAll();
    closeTxModal();
    toast(isEdit ? 'Đã cập nhật giao dịch.' : 'Đã thêm giao dịch mới.', 'success');

    if (isRemoteEnabled()) {
      setSyncUI('syncing', 'Đang lưu lên Sheet...');
      try {
        await apiCall(isEdit ? 'update' : 'create', { transaction: tx });
        setSyncUI('connected', 'Đã kết nối Google Sheet');
      } catch (err) {
        setSyncUI('error', 'Lưu máy (lỗi Sheet)');
        toast(`Đã lưu trên máy, chưa đẩy được lên Sheet: ${err.message}`, 'error');
      }
    }
  }

  async function handleDeleteTx(id) {
    const tx = state.transactions.find((t) => t.id === id);
    if (!tx) return;
    if (!confirm(`Xóa giao dịch "${tx.note || tx.category}" (${formatVND(tx.amount)})?`)) return;

    state.transactions = state.transactions.filter((t) => t.id !== id);
    saveLocal();
    renderAll();
    toast('Đã xóa giao dịch.');

    if (isRemoteEnabled()) {
      setSyncUI('syncing', 'Đang xóa trên Sheet...');
      try {
        await apiCall('delete', { id });
        setSyncUI('connected', 'Đã kết nối Google Sheet');
      } catch (err) {
        setSyncUI('error', 'Lỗi xóa trên Sheet');
        toast(`Đã xóa trên máy, chưa xóa được trên Sheet: ${err.message}`, 'error');
      }
    }
  }

  // ---------- Budgets Modal ----------
  function openBudgetModal() {
    const wrap = document.getElementById('budget-inputs-wrap');
    wrap.innerHTML = CATEGORIES.expense.map((cat) => `
      <div class="field">
        <label for="bgt-${escapeHtml(cat)}">${escapeHtml(cat)}</label>
        <input class="input tabular" type="number" min="0" step="50000" data-budget-cat="${escapeHtml(cat)}" id="bgt-${escapeHtml(cat)}" value="${Number(state.budgets[cat] || 0)}" />
      </div>
    `).join('');
    document.getElementById('budget-modal').classList.add('open');
  }

  function closeBudgetModal() {
    document.getElementById('budget-modal').classList.remove('open');
  }

  async function handleSaveBudgets(e) {
    e.preventDefault();
    const updated = {};
    document.querySelectorAll('[data-budget-cat]').forEach((input) => {
      updated[input.dataset.budgetCat] = Number(input.value) || 0;
    });
    state.budgets = updated;
    saveLocal();
    renderAll();
    closeBudgetModal();
    toast('Đã cập nhật ngân sách tháng.', 'success');

    if (isRemoteEnabled()) {
      try {
        await apiCall('saveBudgets', { budgets: updated });
      } catch (err) {
        toast(`Chưa đồng bộ được ngân sách lên Sheet: ${err.message}`, 'error');
      }
    }
  }

  // ---------- Export / Import ----------
  function exportCSV() {
    const list = getFilteredTransactions();
    const header = ['ID', 'Ngày', 'Loại', 'Danh mục', 'Ví', 'Số tiền (VNĐ)', 'Ghi chú'];
    const rows = list.map((t) => [
      t.id,
      t.date,
      t.type === 'income' ? 'Thu' : 'Chi',
      t.category,
      t.wallet,
      t.amount,
      (t.note || '').replaceAll('"', '""'),
    ].map((v) => `"${v}"`).join(','));

    const csv = '\uFEFF' + [header.join(','), ...rows].join('\n');
    downloadBlob(csv, `so-thu-chi-${state.selectedMonth}.csv`, 'text/csv;charset=utf-8;');
    toast('Đã xuất file CSV (hỗ trợ tiếng Việt trong Excel).', 'success');
  }

  function exportJSON() {
    const payload = JSON.stringify({
      exportedAt: new Date().toISOString(),
      transactions: state.transactions,
      budgets: state.budgets,
    }, null, 2);
    downloadBlob(payload, `so-thu-chi-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
  }

  function downloadBlob(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function loadGasCodePreview() {
    const preview = document.getElementById('gas-preview');
    try {
      const res = await fetch('./apps-script/Code.gs');
      if (!res.ok) throw new Error('not found');
      state.gasCode = await res.text();
      preview.textContent = state.gasCode;
    } catch {
      preview.textContent = '// Mở file apps-script/Code.gs trên repo GitHub để copy mã nguồn.';
    }
  }

  // ---------- Event Bindings ----------
  function bindEvents() {
    // Navigation
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    document.querySelectorAll('[data-goto]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.goto));
    });

    // Month picker
    document.getElementById('month-filter').addEventListener('change', (e) => {
      if (e.target.value) {
        state.selectedMonth = e.target.value;
        renderAll();
      }
    });
    document.getElementById('btn-prev-month').addEventListener('click', () => {
      state.selectedMonth = shiftMonth(state.selectedMonth, -1);
      renderAll();
    });
    document.getElementById('btn-next-month').addEventListener('click', () => {
      state.selectedMonth = shiftMonth(state.selectedMonth, 1);
      renderAll();
    });

    // Theme toggle
    document.getElementById('btn-theme-toggle').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
    });

    // Add transaction triggers
    ['btn-add-tx', 'btn-add-tx-secondary', 'fab-add-tx'].forEach((id) => {
      document.getElementById(id)?.addEventListener('click', () => openTxModal(null));
    });
    document.getElementById('btn-close-tx-modal').addEventListener('click', closeTxModal);
    document.getElementById('btn-cancel-tx').addEventListener('click', closeTxModal);
    document.getElementById('tx-modal').addEventListener('click', (e) => {
      if (e.target.id === 'tx-modal') closeTxModal();
    });

    // Type switcher
    document.getElementById('type-expense-btn').addEventListener('click', () => setModalType('expense'));
    document.getElementById('type-income-btn').addEventListener('click', () => setModalType('income'));

    // Quick amount chips
    document.querySelectorAll('[data-add-amt]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const input = document.getElementById('tx-amount');
        const current = Number(input.value) || 0;
        input.value = current + Number(chip.dataset.addAmt);
      });
    });

    // Form submit
    document.getElementById('tx-form').addEventListener('submit', handleSaveTx);

    // Delegated edit/delete buttons
    document.getElementById('all-tx-list').addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-edit-id]');
      if (editBtn) {
        const tx = state.transactions.find((t) => t.id === editBtn.dataset.editId);
        if (tx) openTxModal(tx);
        return;
      }
      const delBtn = e.target.closest('[data-delete-id]');
      if (delBtn) handleDeleteTx(delBtn.dataset.deleteId);
    });

    // Filters
    ['filter-search', 'filter-type', 'filter-category', 'filter-wallet', 'filter-scope'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(id === 'filter-search' ? 'input' : 'change', renderTransactions);
    });

    // Export / Print
    document.getElementById('btn-export-csv').addEventListener('click', exportCSV);
    document.getElementById('btn-print-report').addEventListener('click', () => window.print());

    // Budgets
    document.getElementById('btn-edit-budgets').addEventListener('click', openBudgetModal);
    document.getElementById('btn-close-budget-modal').addEventListener('click', closeBudgetModal);
    document.getElementById('btn-cancel-budget').addEventListener('click', closeBudgetModal);
    document.getElementById('budget-modal').addEventListener('click', (e) => {
      if (e.target.id === 'budget-modal') closeBudgetModal();
    });
    document.getElementById('budget-form').addEventListener('submit', handleSaveBudgets);

    // Settings
    document.getElementById('cfg-api-url').value = state.config.apiUrl || '';
    document.getElementById('cfg-api-key').value = state.config.apiKey || '';

    document.getElementById('btn-save-config').addEventListener('click', async () => {
      state.config.apiUrl = document.getElementById('cfg-api-url').value.trim();
      state.config.apiKey = document.getElementById('cfg-api-key').value.trim();
      saveLocal();
      if (!state.config.apiUrl) {
        setSyncUI('local', 'Chế độ lưu trữ máy');
        toast('Đã chuyển về chế độ lưu trữ cục bộ.');
        return;
      }
      await syncFromRemote(true);
    });

    ['btn-sync-now', 'btn-sync-sidebar'].forEach((id) => {
      document.getElementById(id)?.addEventListener('click', () => syncFromRemote(true));
    });

    document.getElementById('btn-disconnect-sheet').addEventListener('click', () => {
      state.config = { apiUrl: '', apiKey: '' };
      document.getElementById('cfg-api-url').value = '';
      document.getElementById('cfg-api-key').value = '';
      saveLocal();
      setSyncUI('local', 'Chế độ lưu trữ máy');
      toast('Đã ngắt kết nối Google Sheet. Dữ liệu vẫn được giữ trên máy.');
    });

    document.getElementById('btn-export-json').addEventListener('click', exportJSON);
    document.getElementById('input-import-json').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (Array.isArray(parsed.transactions)) state.transactions = parsed.transactions;
        if (parsed.budgets && typeof parsed.budgets === 'object') state.budgets = parsed.budgets;
        saveLocal();
        renderAll();
        toast('Khôi phục dữ liệu thành công!', 'success');
      } catch {
        toast('File JSON không hợp lệ.', 'error');
      } finally {
        e.target.value = '';
      }
    });

    document.getElementById('btn-reset-demo').addEventListener('click', () => {
      if (!confirm('Khôi phục dữ liệu mẫu ban đầu? Dữ liệu cục bộ hiện tại sẽ bị ghi đè.')) return;
      const seed = buildSeedData();
      state.transactions = seed.transactions;
      state.budgets = seed.budgets;
      saveLocal();
      renderAll();
      toast('Đã khôi phục dữ liệu mẫu.', 'success');
    });

    document.getElementById('btn-copy-gas').addEventListener('click', async () => {
      if (!state.gasCode) return;
      try {
        await navigator.clipboard.writeText(state.gasCode);
        toast('Đã copy toàn bộ mã Code.gs vào bộ nhớ tạm!', 'success');
      } catch {
        toast('Không thể tự copy, hãy chọn mã trong khung để copy thủ công.', 'error');
      }
    });

    // Keyboard Escape to close modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeTxModal();
        closeBudgetModal();
      }
    });
  }

  // ---------- Init ----------
  function init() {
    loadState();
    populateStaticSelects();
    bindEvents();
    renderAll();
    loadGasCodePreview();

    if (isRemoteEnabled()) {
      syncFromRemote(false);
    } else {
      setSyncUI('local', 'Chế độ lưu trữ máy');
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
