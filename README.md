# Website và CMS Sầu Riêng Hân Di

Website nhiều ngôn ngữ (thêm bớt trong CMS, dịch bằng AI) và trang quản trị tại `/admin/`. Chạy trên Cloudflare Workers (D1 + R2) hoặc Node.js/Docker (SQLite + ổ đĩa hoặc S3).

| Việc cần làm | Tài liệu |
| --- | --- |
| Dùng trang quản trị hằng ngày | [docs/HUONG-DAN-NHAN-VIEN.md](docs/HUONG-DAN-NHAN-VIEN.md) |
| Deploy Cloudflare, khởi tạo Admin, rollback | [docs/CLOUDFLARE.md](docs/CLOUDFLARE.md) |
| Chạy trên VPS, Docker, chuyển hosting | [docs/VPS.md](docs/VPS.md) |
| Sao lưu, phục hồi, chuyển ảnh | [docs/BACKUP.md](docs/BACKUP.md) |

## Chạy trên máy

Cần Node.js 22.18 trở lên.

```bash
npm ci
cp .env.example .env     # điền CMS_TOKEN
npm run build:node
npm start                # http://localhost:8080 và http://localhost:8080/admin/
```

Khi lập trình: `npm run dev` rồi mở http://localhost:4321.

## Kiểm thử

```bash
npm run check       # kiểm tra kiểu dữ liệu
npm test            # unit và integration, chạy trên cả SQLite lẫn D1 + R2 giả lập bằng workerd
npm run build:node && npx playwright test
npm run build && E2E_TARGET=cloudflare npx playwright test
```

## Cấu trúc

| Thư mục | Vai trò |
| --- | --- |
| `src/core` | Kiểu dữ liệu, khai báo nội dung, kiểm tra dữ liệu, nội dung gốc |
| `src/repositories` | Câu lệnh SQL |
| `src/services` | Nghiệp vụ: nội dung, đăng nhập, ảnh, tin tức, sao lưu |
| `src/api` | API quản trị, mỗi route khai báo quyền tối thiểu |
| `src/adapters` | D1, SQLite, R2, S3, ổ đĩa |
| `src/platform` | Nối nghiệp vụ với từng hosting, đọc biến môi trường |
| `src/admin` | Giao diện quản trị |
| `src/pages`, `src/layouts`, `src/components` | Website công khai |
| `migrations` | Lược đồ database, dùng chung cho D1 và SQLite |

`core`, `repositories`, `services` và `api` không import gì của Cloudflare, Node hay Astro.

## Tin tức tự động

GitHub Actions cập nhật `src/news.json` mỗi ngày như trước. CMS tự nhập file này, đồng thời tự lấy thêm từ các nguồn khai báo ở mục Tin thị trường. Tin trùng tiêu đề hoặc link chỉ lưu một lần. Website chỉ đăng tiêu đề, tên báo và link gốc.
