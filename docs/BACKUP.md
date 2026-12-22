# Sao lưu và phục hồi

Có hai phần cần sao lưu: **database** (nội dung, lịch sử, tài khoản) và **ảnh**.

## Database

| Cách | Khi nào |
| --- | --- |
| CMS > Sao lưu > Tải JSON | Hằng tuần và trước thay đổi lớn. Phục hồi ngay trong CMS |
| CMS > Sao lưu > Tải SQL | Chuyển hosting |
| `npm run backup` | VPS, đặt lịch bằng cron |
| `npx wrangler d1 export handi-cms --remote --output handi.sql` | Có Wrangler trên máy |

Bản tải về mặc định không có tài khoản nhân viên. Phiên đăng nhập không bao giờ nằm trong bản sao lưu. File có "Kèm tài khoản" chứa mật khẩu đã băm: cất nơi riêng tư, không gửi qua chat, không đưa lên GitHub.

Tự sao lưu mỗi đêm trên VPS (`crontab -e`):

```
0 2 * * * cd /opt/sau-rieng-han-di-cms && docker compose exec -T web node scripts/db.ts backup /data/backups/$(date +\%F).json
```

## Phục hồi

- Trong CMS: Sao lưu > chọn file JSON > Phục hồi. Hệ thống tải về bản hiện tại trước khi thay. Nếu lỗi giữa chừng, dữ liệu cũ còn nguyên.
- VPS: `npm run restore -- file.json` hoặc `npm run db:import -- file.sql` cho database mới.
- D1 trống: `npx wrangler d1 execute handi-cms --remote --file handi.sql`

## Ảnh

```bash
# Tải mọi ảnh trong danh sách sao lưu về ổ đĩa, không cần khóa R2
npm run media:pull -- --backup handi.json --from https://img.saurienghandi.com

# Chuyển R2 sang S3-compatible khác. Chạy lại được, ảnh đã có thì bỏ qua, không xóa ảnh nguồn
SRC_MEDIA_DRIVER=s3 SRC_S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com SRC_S3_BUCKET=handi-media \
SRC_S3_ACCESS_KEY_ID=... SRC_S3_SECRET_ACCESS_KEY=... \
DST_MEDIA_DRIVER=s3 DST_S3_ENDPOINT=https://s3.nha-cung-cap.vn DST_S3_REGION=... DST_S3_BUCKET=handi-media \
DST_S3_ACCESS_KEY_ID=... DST_S3_SECRET_ACCESS_KEY=... npm run media:copy
```

Đích là ổ đĩa thì dùng `DST_MEDIA_DRIVER=local DST_MEDIA_DIR=./data/media`.

## Kiểm tra định kỳ

Mỗi quý, phục hồi thử bản sao lưu mới nhất vào một bản chạy local và mở vài trang. Bản sao lưu chưa từng phục hồi thử thì chưa đáng tin.
