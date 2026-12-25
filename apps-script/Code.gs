/**
 * Sổ Thu Chi — Google Apps Script Backend
 * ========================================
 * Hướng dẫn cài đặt:
 * 1. Tạo một Google Sheet mới.
 * 2. Vào Tiện ích mở rộng (Extensions) -> Apps Script.
 * 3. Xóa code mặc định, dán toàn bộ file Code.gs này vào và Lưu (Ctrl+S).
 * 4. (Tùy chọn) Đổi API_KEY bên dưới thành mật khẩu riêng của bạn.
 * 5. Nhấn Triển khai (Deploy) -> Tùy chọn triển khai mới (New deployment).
 *    - Loại: Ứng dụng web (Web app)
 *    - Thực thi dưới danh nghĩa (Execute as): Tôi (Me)
 *    - Ai có quyền truy cập (Who has access): Bất kỳ ai (Anyone)
 * 6. Copy URL kết thúc bằng /exec dán vào mục "Kết nối Sheet" trên web app.
 *
 * Lần gọi đầu tiên, script sẽ TỰ ĐỘNG tạo 2 tab: "Transactions" và "Budgets".
 */

// Đặt mật khẩu bảo vệ API (để trống '' nếu không cần)
const API_KEY = '';

const SHEET_TX = 'Transactions';
const SHEET_BUDGETS = 'Budgets';
const TX_HEADERS = ['id', 'date', 'type', 'category', 'wallet', 'amount', 'note', 'updatedAt'];
const BUDGET_HEADERS = ['category', 'limit'];

function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  if (API_KEY && params.apiKey !== API_KEY) {
    return jsonResponse({ ok: false, error: 'Sai API Key bảo mật.' });
  }
  return handleList();
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);

    if (API_KEY && body.apiKey !== API_KEY) {
      return jsonResponse({ ok: false, error: 'Sai API Key bảo mật.' });
    }

    switch (body.action) {
      case 'ping':
        ensureSheets();
        return jsonResponse({ ok: true, message: 'Kết nối Google Sheet thành công!' });
      case 'list':
        return handleList();
      case 'create':
        return handleCreate(body.transaction);
      case 'update':
        return handleUpdate(body.transaction);
      case 'delete':
        return handleDelete(body.id);
      case 'saveBudgets':
        return handleSaveBudgets(body.budgets);
      default:
        return jsonResponse({ ok: false, error: 'Hành động không hợp lệ: ' + body.action });
    }
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message || String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function ensureSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let txSheet = ss.getSheetByName(SHEET_TX);
  if (!txSheet) {
    txSheet = ss.insertSheet(SHEET_TX);
    txSheet.appendRow(TX_HEADERS);
    txSheet.setFrozenRows(1);
    txSheet.getRange(1, 1, 1, TX_HEADERS.length).setFontWeight('bold').setBackground('#e6f4f1');
  } else if (txSheet.getLastRow() === 0) {
    txSheet.appendRow(TX_HEADERS);
    txSheet.setFrozenRows(1);
  }

  let bgtSheet = ss.getSheetByName(SHEET_BUDGETS);
  if (!bgtSheet) {
    bgtSheet = ss.insertSheet(SHEET_BUDGETS);
    bgtSheet.appendRow(BUDGET_HEADERS);
    bgtSheet.setFrozenRows(1);
    bgtSheet.getRange(1, 1, 1, BUDGET_HEADERS.length).setFontWeight('bold').setBackground('#e6f4f1');
  } else if (bgtSheet.getLastRow() === 0) {
    bgtSheet.appendRow(BUDGET_HEADERS);
    bgtSheet.setFrozenRows(1);
  }

  return { txSheet, bgtSheet };
}

function handleList() {
  const { txSheet, bgtSheet } = ensureSheets();

  const txRows = txSheet.getDataRange().getValues();
  const transactions = [];
  for (let i = 1; i < txRows.length; i++) {
    const r = txRows[i];
    if (!r[0]) continue;
    transactions.push({
      id: String(r[0]),
      date: formatSheetDate(r[1]),
      type: String(r[2] || 'expense'),
      category: String(r[3] || 'Khác'),
      wallet: String(r[4] || 'Tiền mặt'),
      amount: Number(r[5]) || 0,
      note: String(r[6] || ''),
      updatedAt: String(r[7] || ''),
    });
  }

  const bgtRows = bgtSheet.getDataRange().getValues();
  const budgets = {};
  for (let i = 1; i < bgtRows.length; i++) {
    const r = bgtRows[i];
    if (!r[0]) continue;
    budgets[String(r[0])] = Number(r[1]) || 0;
  }

  return jsonResponse({ ok: true, transactions, budgets });
}

function handleCreate(tx) {
  if (!tx || !tx.id) return jsonResponse({ ok: false, error: 'Thiếu dữ liệu giao dịch.' });
  const { txSheet } = ensureSheets();
  txSheet.appendRow([
    String(tx.id),
    String(tx.date || ''),
    String(tx.type || 'expense'),
    String(tx.category || 'Khác'),
    String(tx.wallet || 'Tiền mặt'),
    Number(tx.amount) || 0,
    String(tx.note || ''),
    new Date().toISOString(),
  ]);
  return jsonResponse({ ok: true, id: tx.id });
}

function handleUpdate(tx) {
  if (!tx || !tx.id) return jsonResponse({ ok: false, error: 'Thiếu mã giao dịch.' });
  const { txSheet } = ensureSheets();
  const data = txSheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(tx.id)) {
      txSheet.getRange(i + 1, 1, 1, TX_HEADERS.length).setValues([[
        String(tx.id),
        String(tx.date || ''),
        String(tx.type || 'expense'),
        String(tx.category || 'Khác'),
        String(tx.wallet || 'Tiền mặt'),
        Number(tx.amount) || 0,
        String(tx.note || ''),
        new Date().toISOString(),
      ]]);
      return jsonResponse({ ok: true, id: tx.id });
    }
  }
  return handleCreate(tx);
}

function handleDelete(id) {
  if (!id) return jsonResponse({ ok: false, error: 'Thiếu mã giao dịch cần xóa.' });
  const { txSheet } = ensureSheets();
  const data = txSheet.getDataRange().getValues();
  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][0]) === String(id)) {
      txSheet.deleteRow(i + 1);
      return jsonResponse({ ok: true, deleted: id });
    }
  }
  return jsonResponse({ ok: true, deleted: null });
}

function handleSaveBudgets(budgets) {
  if (!budgets || typeof budgets !== 'object') {
    return jsonResponse({ ok: false, error: 'Dữ liệu ngân sách không hợp lệ.' });
  }
  const { bgtSheet } = ensureSheets();
  bgtSheet.clearContents();
  bgtSheet.appendRow(BUDGET_HEADERS);
  bgtSheet.getRange(1, 1, 1, BUDGET_HEADERS.length).setFontWeight('bold').setBackground('#e6f4f1');

  const rows = Object.entries(budgets).map(([category, limit]) => [String(category), Number(limit) || 0]);
  if (rows.length > 0) {
    bgtSheet.getRange(2, 1, rows.length, 2).setValues(rows);
  }
  return jsonResponse({ ok: true, count: rows.length });
}

function formatSheetDate(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
  }
  return String(value || '').slice(0, 10);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
