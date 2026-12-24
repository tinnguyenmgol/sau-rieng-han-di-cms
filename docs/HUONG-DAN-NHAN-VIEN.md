# Hướng dẫn dùng trang quản trị

Hướng dẫn đầy đủ theo từng màn hình nằm ngay trong trang quản trị: menu **Hướng dẫn**, nút **? Hướng dẫn** ở mỗi màn hình và **Hướng dẫn phần này** trong từng nhóm. Nội dung sửa ở `src/admin/guide-data.ts`. Tài liệu này là bản tóm tắt.

Mở `https://saurienghandi.com/admin/`, đăng nhập bằng email và mật khẩu được cấp. Lần đầu sẽ được yêu cầu đổi mật khẩu.

## Sửa nội dung

1. Chọn mục bên trái: Trang chủ, Sản phẩm, Dịch vụ hoặc Bài viết.
2. Sửa chữ, chọn ảnh. Bấm English hoặc 简体中文 để sửa bản dịch. Chấm xanh là đủ, vàng là thiếu một phần, đỏ là chưa dịch.
3. **Lưu bản nháp**: khách chưa thấy. **Xem trước**: chỉ người đăng nhập thấy. **Xuất bản**: website đổi ngay.

Ô tiếng Anh hoặc tiếng Trung để trống thì website hiện tiếng Việt.

## Việc thường gặp

| Muốn | Làm |
| --- | --- |
| Đưa sản phẩm lên trang chủ | Đánh dấu "Sản phẩm nổi bật", rồi Xuất bản |
| Tạm ẩn sản phẩm | Danh sách > Ẩn |
| Đổi thứ tự | Kéo thả trong danh sách, hoặc bấm ↑ ↓ |
| Hẹn giờ đăng | Thêm > Hẹn giờ xuất bản |
| Quay lại nội dung cũ | Lịch sử > Khôi phục, rồi Xuất bản |
| Lấy lại mục đã xóa | Thùng rác > Khôi phục |
| Tải nhiều ảnh | Hình ảnh > kéo thả vào khung |
| Đổi hotline, Zalo, địa chỉ | Cài đặt doanh nghiệp (chỉ Admin) |
| Bật/tắt bản đồ Google Maps, sửa tọa độ cơ sở | Cài đặt doanh nghiệp → Bản đồ (chỉ Admin) |
| Đổi giao diện website (4 giao diện), màu nhấn, hiệu ứng | Giao diện (chỉ Admin): Xem trước rồi Áp dụng |
| Cài API key AI (Claude, ChatGPT, Gemini, OpenRouter, DeepSeek…) | Viết bài bằng AI (chỉ Admin): chọn nhà cung cấp, dán key, Lưu, Kiểm tra key, chọn model |
| Nhờ AI viết bài | Bài viết → ✦ Viết bằng AI: nhập chủ đề, thông tin thật của Hân Di → AI tạo **bản nháp** 3 thứ tiếng; đọc lại, điền chỗ [CẦN BỔ SUNG], chọn ảnh thật rồi mới Xuất bản |
| Số liệu nổi bật (nhà vườn, sản lượng, năm kinh nghiệm) | Cài đặt doanh nghiệp → Số liệu nổi bật (chỉ Admin) |

## Ảnh

Dùng ảnh thật của Hân Di. Ảnh tự thu nhỏ và chuyển WebP, không cần xử lý trước. Đặt tên file có nghĩa trước khi tải, ví dụ `sau-rieng-ri6-cap-dong.jpg`, tốt cho Google. Ảnh đang dùng trên website thì không xóa được.

## Tin tức

- **Bài viết**: bài do Hân Di tự viết. Nếu dựa trên báo khác, tóm tắt bằng lời của mình và điền nguồn.
- **Tin thị trường** (đang tắt): dẫn lại tin báo chí cần giấy phép riêng. Chỉ Admin bật được, ở Cài đặt doanh nghiệp → Cấu hình website. Khi bật: tin tự lấy về, chỉ hiện tiêu đề và link gốc. Bấm Ẩn với tin không phù hợp. Muốn duyệt trước khi đăng, nhờ Admin tắt "Tự đăng" ở nguồn tin.

## Thông tin pháp lý (chỉ Admin)

Cài đặt doanh nghiệp → **Thông tin pháp lý**: người đại diện, người chịu trách nhiệm nội dung, ngày và nơi cấp đăng ký doanh nghiệp, nơi nhận khiếu nại. Không nhập số CCCD, ngày sinh, địa chỉ nhà. Hai trang Chính sách có bản mẫu sẵn; thêm biểu mẫu, đặt hàng hoặc công cụ theo dõi mới thì phải sửa lại chính sách.

## Quyền

Admin làm được mọi việc. Editor sửa và xuất bản nội dung. Viewer chỉ xem.

Chỉ đăng giá, năng lực sản xuất và chứng nhận có thật. Không dùng chung tài khoản. Dùng máy lạ thì đăng xuất khi xong.

## Ngôn ngữ (chỉ Admin)

1. Vào **Ngôn ngữ**, chọn ngôn ngữ, bấm **Thêm và dịch bằng AI**. Cần cài key ở **Viết bài bằng AI** trước.
2. Giữ trang mở đến khi dịch xong. Bị ngắt thì bấm **Dịch phần còn thiếu**, phần đã dịch không mất.
3. Bấm **Xem trước**, nhờ người biết ngôn ngữ đó đọc lại, rồi bấm **Bật hiển thị**.

- Ngôn ngữ đang chuẩn bị thì khách và Google chưa thấy.
- Có bài mới: bấm **Dịch phần còn thiếu**, hoặc mở bài, chọn ngôn ngữ, bấm **Dịch ô còn trống**.
- Sửa bản tiếng Việt thì bản dịch cũ không tự đổi. Mở mục đó, chọn ngôn ngữ, bấm **Dịch lại cả mục**.
- **Chữ giao diện**: sửa các nút và nhãn cố định của từng ngôn ngữ.
- **Ẩn** hoặc **Bỏ** vẫn giữ bản dịch. Link cũ chuyển về trang tiếng Việt.

**Tự chọn ngôn ngữ** (bật/tắt ở Cài đặt doanh nghiệp → Cấu hình website):

- Mở `saurienghandi.com`: theo lựa chọn khách đã bấm, rồi ngôn ngữ máy. Website không có ngôn ngữ đó thì hiện tiếng Anh. Khách ở Việt Nam có máy khai báo cả tiếng Anh và tiếng Việt thì thấy tiếng Việt.
- Mở link cụ thể: không tự chuyển, chỉ có thanh gợi ý.

Muốn có ngôn ngữ chưa nằm trong danh sách: thêm một dòng vào `src/core/languages.ts`.
