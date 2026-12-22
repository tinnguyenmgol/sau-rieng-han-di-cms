# Cloudflare

`wrangler.jsonc` khai báo sẵn D1 `handi-cms` (`DB`), R2 `handi-media` (`MEDIA`), tên miền ảnh và lịch lấy tin. `CMS_TOKEN` là secret trên Cloudflare, không nằm trong mã nguồn.

## Cấu hình build (Workers & Pages > saurienghandi > Settings > Build)

| Mục | Giá trị |
| --- | --- |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Non-production branch deploy command | `npx wrangler preview` |

Build command phải có trước khi merge vào `main`. Thiếu nó, lần deploy đầu sẽ báo lỗi và website cũ vẫn giữ nguyên.

## Đưa lên lần đầu

1. Merge Pull Request vào `main`, chờ build xong. Website chạy bằng nội dung gốc, giống trước.
2. Mở `https://saurienghandi.com/admin/`.
3. Nhập `CMS_TOKEN`, họ tên, email và mật khẩu Admin (từ 12 ký tự). Bước này tự tạo bảng, nạp nội dung hiện tại vào CMS và đồng bộ danh sách ảnh trong R2. Bảng `content` cũ và ảnh cũ không bị sửa.
4. Vào Nhân viên để tạo tài khoản. Người mới phải đổi mật khẩu ở lần đăng nhập đầu.

Màn hình khởi tạo tự đóng khi đã có một tài khoản. Sau đó `CMS_TOKEN` không đăng nhập được, có thể xóa secret này.

## Bản preview

Mỗi nhánh có một địa chỉ preview dùng database `handi-cms-preview` và kho ảnh `handi-media-preview`, tách khỏi dữ liệu thật. Google không lập chỉ mục bản này.

## Rollback

- Website: Workers & Pages > saurienghandi > Deployments, chọn bản trước đó, bấm Rollback. Hoặc `npx wrangler rollback`.
- Nội dung một mục: mở mục đó, bấm Lịch sử, khôi phục rồi Xuất bản.
- Toàn bộ dữ liệu: Sao lưu > Phục hồi từ file, hoặc `npx wrangler d1 time-travel restore handi-cms --timestamp <thời điểm>`.

Bản website cũ không đọc các bảng mới, nên rollback mã nguồn không làm mất dữ liệu CMS.

## Mật khẩu

Mật khẩu băm bằng PBKDF2-SHA256, 100.000 vòng trên Workers. Gói Workers Paid có thể đặt biến `PASSWORD_ROUNDS` là 6 (600.000 vòng). Mật khẩu cũ tự nâng cấp ở lần đăng nhập sau.

Admin quên mật khẩu mà không còn Admin nào khác: tải bản sao lưu D1, sau đó chạy `DELETE FROM users;` trong D1 Console rồi khởi tạo lại bằng `CMS_TOKEN`. Nội dung vẫn giữ nguyên, tài khoản nhân viên cần tạo lại.
