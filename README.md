# Sổ Thu Chi — Quản Lý Thu Chi Cá Nhân (Google Sheets + Apps Script)

Ứng dụng web quản lý thu chi cá nhân hiện đại, không cần build (Zero-build), tối ưu cho **điện thoại & máy tính**, đồng bộ 2 chiều với **Google Sheets** qua **Google Apps Script**, sẵn sàng bọc và triển khai trên **GitHub Pages** & **Cloudflare Pages**.

## Tính năng nổi bật

- **Tổng quan trực quan**: Số dư tích lũy, Thu / Chi / Dòng tiền ròng theo tháng kèm % so sánh với tháng trước, tỷ lệ tiết kiệm.
- **Biểu đồ tương tác**: Biểu đồ cột Thu - Chi 6 tháng gần nhất và biểu đồ tròn cơ cấu chi tiêu theo danh mục (Chart.js).
- **Sổ giao dịch đầy đủ (CRUD)**: Thêm / sửa / xóa nhanh với nút cộng nhanh mệnh giá (+50k, +100k, +200k, +500k, +1tr), tìm kiếm, lọc theo loại/danh mục/ví/thời gian.
- **Quản lý ngân sách tháng**: Đặt hạn mức chi cho từng danh mục, cảnh báo tự động khi chạm 75% (vàng) và vượt 100% (đỏ).
- **Báo cáo & Xuất file**: Chi trung bình/ngày, xếp hạng danh mục chi, số dư theo từng ví, xuất **CSV chuẩn tiếng Việt (UTF-8 BOM)** mở đẹp trên Excel, in/lưu PDF, sao lưu/khôi phục JSON.
- **Local-first + PWA**: Dùng thử ngay không cần cài đặt, tự chuyển giao diện Sáng / Tối, hỗ trợ cài đặt lên màn hình chính điện thoại.

## 1. Kết nối Google Sheets & Apps Script (2 phút)

1. Tạo một **Google Sheet** mới trên Google Drive.
2. Vào **Tiện ích mở rộng → Apps Script**.
3. Xóa code mặc định, dán toàn bộ nội dung file [`apps-script/Code.gs`](./apps-script/Code.gs) vào và bấm **Lưu**.
4. *(Khuyên dùng)* Điền mật khẩu riêng vào biến `API_KEY` trong `Code.gs`.
5. Bấm **Triển khai (Deploy) → Tùy chọn triển khai mới → Ứng dụng web**:
   - **Thực thi dưới danh nghĩa**: *Tôi (Me)*
   - **Ai có quyền truy cập**: *Bất kỳ ai (Anyone)*
6. Sao chép **URL Web App** (kết thúc bằng `/exec`).
7. Mở web app → mục **Kết nối Sheet** → dán URL (và API Key nếu có) → bấm **Lưu & kiểm tra kết nối**. Script sẽ **tự động tạo** 2 tab `Transactions` và `Budgets` trên Sheet!

## 2. Bọc & Deploy qua Cloudflare Pages (miễn phí, tốc độ cao)

### Cách 1: Nối trực tiếp GitHub (khuyên dùng)
1. Đăng nhập [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages → Create → Pages → Connect to Git**.
2. Chọn repository GitHub này.
3. Cấu hình build:
   - **Framework preset**: `None`
   - **Build command**: *(để trống)*
   - **Build output directory**: `/`
4. Nhấn **Save and Deploy**. Mỗi lần cập nhật GitHub, Cloudflare sẽ tự động cập nhật!

### Cách 2: Deploy nhanh bằng Wrangler CLI
```bash
npx wrangler pages deploy . --project-name=so-thu-chi-ca-nhan
```

*(Các file `_headers`, `_redirects`, và `wrangler.toml` đã được cấu hình sẵn.)*

## 3. Cấu trúc thư mục

```text
├── index.html                  # Giao diện chính (HTML5 + semantic + responsive)
├── styles.css                  # Hệ thống thiết kế Sáng/Tối (Be Vietnam Pro)
├── app.js                      # Logic CRUD, biểu đồ, lọc, xuất CSV & đồng bộ Sheet
├── manifest.webmanifest        # Cấu hình PWA cài đặt lên điện thoại
├── sw.js                       # Service Worker hỗ trợ cache cơ bản
├── _headers                    # Security & cache headers cho Cloudflare Pages
├── _redirects                  # SPA fallback cho Cloudflare Pages
├── wrangler.toml               # Cấu hình deploy Wrangler CLI
├── apps-script/
│   └── Code.gs                 # Backend Google Apps Script (tự tạo Sheet + API)
└── .github/workflows/pages.yml # Tự động deploy GitHub Pages
```
