# VPS, Docker và chuyển hosting

Mọi lệnh chạy được trong cửa sổ terminal trên web của nhà cung cấp VPS, không cần SSH hay chép file từ máy cá nhân.

## Docker (khuyên dùng)

```bash
git clone https://github.com/tinnguyenmgol/sau-rieng-han-di-cms.git
cd sau-rieng-han-di-cms
cp .env.example .env
echo "CMS_TOKEN=$(openssl rand -base64 32)" >> .env
nano .env      # SITE_URL=https://ten-mien, DOMAIN=ten-mien, TRUST_PROXY=1
docker compose --profile https up -d --build
grep CMS_TOKEN .env    # mã để khởi tạo tại /admin/
```

Trong `.env`, xóa dòng `CMS_TOKEN=` trống phía trên. Database và ảnh nằm trong volume `handi-data`, cập nhật phiên bản không làm mất. Đã có Nginx thì bỏ `--profile https` và trỏ Nginx về `127.0.0.1:8080`, nhớ chuyển tiếp header `X-Forwarded-For`.

Cập nhật: `git pull && docker compose up -d --build`

## Node.js không dùng Docker

```bash
npm ci && npm run build:node
npm start
```

Dùng systemd hoặc PM2 để tự khởi động lại. Ví dụ `/etc/systemd/system/handi.service`:

```ini
[Service]
WorkingDirectory=/opt/sau-rieng-han-di-cms
ExecStart=/usr/bin/node --env-file=.env server/node.ts
Restart=always
User=handi
[Install]
WantedBy=multi-user.target
```

## Lưu ý

- `SITE_URL` bắt đầu bằng `https://` thì phải mở trang quản trị bằng đúng địa chỉ đó, vì cookie đăng nhập chỉ gửi qua HTTPS.
- Chỉ chạy một bản website trên một file SQLite.

## Chuyển từ Cloudflare sang VPS

1. Trong CMS cũ, vào Sao lưu, chọn "Kèm tài khoản nhân viên", tải file SQL và file JSON.
2. Đưa hai file lên VPS. Nếu chỉ có terminal trên web: tải lên một kho riêng tư của bạn rồi `curl` về, không dùng chỗ công khai vì file có mật khẩu đã băm.
3. Dựng website trên VPS như trên, chưa mở `/admin/`.
4. Nhập dữ liệu và ảnh, `web` là tên container:

```bash
docker compose cp handi.sql web:/tmp/handi.sql
docker compose cp handi.json web:/tmp/handi.json
docker compose exec web node scripts/db.ts import /tmp/handi.sql
docker compose exec web node scripts/media.ts pull --backup /tmp/handi.json
docker compose restart web
```

5. Mở website VPS bằng địa chỉ tạm, kiểm tra trang, ảnh và đăng nhập.
6. Đổi DNS `saurienghandi.com` sang VPS. Giữ Cloudflare thêm vài ngày để quay lại được.
7. Kiểm tra xong mới tắt bản cũ, rồi xóa hai file sao lưu trên VPS.

Muốn tiếp tục để ảnh trên R2: đặt `MEDIA_DRIVER=s3`, các biến `S3_*` của R2 và `MEDIA_PUBLIC_URL=https://img.saurienghandi.com`. Khi đó bỏ qua lệnh `media.ts pull`.
