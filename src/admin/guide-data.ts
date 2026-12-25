// Nội dung hướng dẫn trong trang quản trị. **chữ đậm** là tên nút hoặc mục trên màn hình: đổi tên nút thì sửa ở đây.
// Thêm nhóm trường mới trong schema.ts mà quên viết hướng dẫn thì tests/unit/guide.test.ts sẽ báo.
export interface GuidePart { title: string; steps?: string[]; notes?: string[] }
export interface GuideSection { id: string; title: string; href: string; admin?: boolean; intro: string; parts: GuidePart[] }

export const GUIDE: GuideSection[] = [
  {
    id: 'start', title: 'Bắt đầu', href: '#/', intro: 'Đọc phần này trước khi sửa website lần đầu.',
    parts: [
      { title: 'Sửa một nội dung', steps: ['Chọn mục ở menu bên trái, bấm vào tên nội dung cần sửa.', 'Sửa chữ hoặc đổi ảnh.', 'Bấm **Lưu bản nháp**. Khách chưa thấy gì.', 'Bấm **Xem trước** để xem thử. Chỉ người đã đăng nhập thấy.', 'Bấm **Xuất bản**. Website đổi ngay.'] },
      { title: 'Ý nghĩa các nhãn', notes: ['**Bản nháp**: chưa từng lên website.', '**Có thay đổi chưa xuất bản**: website vẫn hiện bản cũ, bản mới đang chờ bạn bấm Xuất bản.', '**Đã xuất bản**: website đang hiện đúng bản này.', '**Đang ẩn**: đã xuất bản nhưng khách không thấy.', 'Chấm ở tab ngôn ngữ: xanh là dịch đủ, vàng là thiếu một phần, đỏ là chưa dịch.'] },
      { title: 'Lỡ sửa sai thì sao', steps: ['Mở nội dung đó, bấm **Lịch sử**.', 'Chọn bản muốn quay lại, bấm **Khôi phục**.', 'Kiểm tra rồi bấm **Xuất bản**.'], notes: ['Nội dung đã xóa nằm trong **Thùng rác** của từng danh sách, khôi phục được.'] },
      { title: 'Ai làm được gì', notes: ['**Admin**: mọi việc.', '**Editor**: sửa và xuất bản trang chủ, sản phẩm, dịch vụ, bài viết, ảnh.', '**Viewer**: chỉ xem.'] },
      { title: 'Nguyên tắc nội dung', notes: ['Chỉ ghi giá, sản lượng, chứng nhận có giấy tờ chứng minh.', 'Không chép nguyên bài hoặc lấy ảnh của báo, website khác.', 'Không đăng nội dung còn chữ [CẦN BỔ SUNG].'] },
    ],
  },
  {
    id: 'dashboard', title: 'Tổng quan', href: '#/', intro: 'Màn hình đầu tiên sau khi đăng nhập, cho biết website đang có gì và còn thiếu gì.',
    parts: [
      { title: 'Các ô số', notes: ['Bấm vào một ô để mở danh sách tương ứng.', '**Chưa xuất bản**: số nội dung có bản nháp khách chưa thấy.'] },
      { title: 'Thiếu bản dịch', notes: ['Danh sách nội dung chưa dịch đủ. Bấm vào tên để mở và dịch.'] },
      { title: 'Trạng thái hệ thống', notes: ['Nếu thấy nút **Cập nhật cơ sở dữ liệu**, Admin bấm một lần sau khi website được nâng cấp.', '**Lấy tin tự động** chỉ có ý nghĩa khi Tin thị trường đang bật.'] },
    ],
  },
  {
    id: 'stats', title: 'Thống kê', href: '#/stats', intro: 'Website có bao nhiêu lượt xem, khách từ đâu đến và bấm nút liên hệ nào. Website tự đếm, không cần Google Analytics.',
    parts: [
      { title: 'Lần đầu sử dụng', steps: ['Admin mở **Thống kê**, bấm **Bật bộ đếm**.', 'Mở website bằng tab riêng tư hoặc điện thoại khác để thử.', 'Tải lại trang Thống kê sẽ thấy lượt xem.'] },
      { title: 'Đọc các con số', notes: ['**Lượt xem trang**: mỗi trang mở ra là một lượt. Tải lại cùng trang không đếm thêm.', '**Lượt vào website**: khách từ Google, Zalo, Facebook hoặc gõ địa chỉ để vào. Một người vào hai lần tính hai lượt.', '**Lượt bấm liên hệ**: bấm Gọi, Zalo, WhatsApp, WeChat, email, chỉ đường. Bấm chưa chắc đã gọi hoặc nhắn.', '**Gõ địa chỉ hoặc không rõ**: gồm cả link trong ứng dụng không cho biết nguồn.'] },
      { title: 'Vì sao số khác Google Analytics', notes: ['Google Analytics chỉ đếm khách đã bấm đồng ý cookie và thường không đếm được khách Trung Quốc. Bộ đếm này đếm cả hai nhóm.', 'Lượt xem của người đang đăng nhập Quản trị và của robot nhận ra được thì không đếm.', 'Khách tắt JavaScript hoặc dùng phần mềm chặn có thể không được đếm.'] },
      { title: 'Biết khách đến từ bài đăng nào', notes: ['Thêm đuôi vào link khi đăng, ví dụ saurienghandi.com/vi/?utm_source=nhom-zalo-tet. Mục **Khách vào từ đâu** sẽ hiện tên nhom-zalo-tet.', 'Đuôi chỉ dùng chữ không dấu, số và dấu gạch.'] },
    ],
  },
  {
    id: 'home', title: 'Trang chủ', href: '#/edit/home', intro: 'Trang chủ gồm nhiều khối, xếp từ trên xuống đúng như trên website. Bấm vào tên khối để mở.',
    parts: [
      { title: 'Sửa một khối', steps: ['Bấm tên khối để mở, ví dụ **Banner chính**.', 'Sửa chữ ở tab Tiếng Việt trước.', 'Chuyển tab ngôn ngữ để sửa bản dịch.', '**Xem trước**, rồi **Xuất bản**.'], notes: ['Mỗi khối có mục **Hướng dẫn phần này** ngay bên trong.', 'Bỏ dấu **Hiển thị khối này trên website** để ẩn cả khối mà không mất nội dung.', 'Ảnh dùng chung cho mọi ngôn ngữ, chữ thì riêng từng ngôn ngữ.'] },
      { title: 'Thứ sửa ở nơi khác', notes: ['Số điện thoại, Zalo, email, bản đồ, số liệu 99+ nhà vườn: **Cài đặt doanh nghiệp**.', 'Tên và ảnh từng dịch vụ: mục **Dịch vụ**.', 'Sản phẩm hiện ở trang chủ: đánh dấu **Sản phẩm nổi bật** trong mục **Sản phẩm**.', 'Màu sắc, kiểu chữ: **Giao diện**.'] },
    ],
  },
  {
    id: 'product', title: 'Sản phẩm', href: '#/list/product', intro: 'Mỗi sản phẩm có một trang riêng để khách xem và Google tìm thấy.',
    parts: [
      { title: 'Thêm sản phẩm', steps: ['Bấm **Thêm sản phẩm**.', 'Chọn **Ảnh đại diện**, nhập **Tên sản phẩm** và **Mô tả ngắn**.', 'Điền **Quy cách đóng gói** và **Thông tin bảo quản** nếu có.', 'Mở phần **Giá bán**: chọn **Liên hệ báo giá** hoặc **Hiện giá cụ thể**.', 'Muốn hiện ở trang chủ: đánh dấu **Sản phẩm nổi bật**.', '**Lưu bản nháp**, dịch sang ngôn ngữ khác, rồi **Xuất bản**.'] },
      { title: 'Quản lý danh sách', notes: ['Kéo thả hoặc bấm ↑ ↓ để đổi thứ tự. Chỉ dùng được khi không tìm kiếm và không lọc.', '**Ẩn**: tạm cất khỏi website, bấm **Hiện** để đưa lại.', '**Nhân bản**: tạo bản sao để sửa nhanh thành sản phẩm mới.', '**Xóa**: đưa vào **Thùng rác**, khôi phục được.'] },
      { title: 'Hẹn giờ và gỡ xuống', notes: ['Trong trang sửa, bấm **Thêm** cạnh nút Xuất bản để **Hẹn giờ xuất bản** hoặc **Gỡ xuất bản**.'] },
    ],
  },
  {
    id: 'product_category', title: 'Danh mục sản phẩm', href: '#/list/product_category', intro: 'Dùng để chia nhóm trên trang Sản phẩm, ví dụ Trái tươi, Cấp đông.',
    parts: [{ title: 'Cách dùng', steps: ['Bấm **Thêm danh mục sản phẩm**, nhập tên, **Xuất bản**.', 'Mở từng sản phẩm, chọn **Danh mục**, **Xuất bản** lại.'], notes: ['Danh mục chưa có sản phẩm thì không hiện trên website.', 'Có ít sản phẩm thì không cần tạo danh mục.'] }],
  },
  {
    id: 'service', title: 'Dịch vụ', href: '#/list/service', intro: 'Các dịch vụ hiện ở trang chủ và có trang riêng.',
    parts: [
      { title: 'Sửa dịch vụ', steps: ['Bấm tên dịch vụ.', 'Sửa **Mô tả ngắn**: câu này hiện ở trang chủ.', 'Viết **Nội dung chi tiết**: hiện khi khách bấm vào dịch vụ.', '**Xuất bản**.'], notes: ['Nên có nội dung chi tiết cho mỗi dịch vụ: nhận khối lượng bao nhiêu, quy cách, thời gian, khách cần chuẩn bị gì.'] },
      { title: 'Thứ tự', notes: ['Bước 1 của Quy trình sản xuất và nhóm 1 của Hợp tác trên trang chủ dẫn đến dịch vụ thứ nhất, cứ thế tiếp theo. Đổi thứ tự dịch vụ thì kiểm tra lại hai khối đó.'] },
    ],
  },
  {
    id: 'post', title: 'Bài viết', href: '#/list/post', intro: 'Bài do Hân Di tự viết. Ba bài mới nhất tự hiện ở trang chủ, khối Kiến thức sầu riêng.',
    parts: [
      { title: 'Tự viết bài', steps: ['Bấm **Thêm bài viết**.', 'Nhập **Tiêu đề** và **Tóm tắt** 1 đến 2 câu.', 'Viết **Nội dung**. Dùng nút **H2** cho mỗi ý lớn để dễ đọc.', 'Chọn **Ảnh đại diện** là ảnh thật của Hân Di.', '**Xem trước**, rồi **Xuất bản**.'] },
      { title: 'Nhờ AI viết', steps: ['Bấm **✦ Viết bằng AI**.', 'Nhập chủ đề và từ khóa.', 'Ghi thông tin thật của Hân Di vào ô cuối. AI chỉ dùng thông tin bạn ghi.', 'Bấm **Viết bài nháp**, đợi 20 đến 90 giây.', 'Đọc lại cả bài. Tìm chữ **[CẦN BỔ SUNG]** để điền hoặc xóa câu đó.', 'Chọn ảnh đại diện, rồi **Xuất bản**.'], notes: ['AI có thể viết sai kỹ thuật hoặc sai địa danh. Người đăng bài chịu trách nhiệm nội dung.', 'Admin phải cài API key trước, xem mục Viết bài bằng AI.'] },
      { title: 'Đặt lịch đăng', steps: ['Trong trang sửa, bấm **Thêm** cạnh nút Xuất bản.', 'Chọn ngày giờ, bấm **Hẹn giờ**.'], notes: ['Nhãn **Hẹn** hiện cạnh tên bài. Đổi ý thì bấm **Hủy hẹn giờ**.'] },
    ],
  },
  {
    id: 'post_category', title: 'Danh mục tin tức', href: '#/list/post_category', intro: 'Tên nhóm cho bài viết, ví dụ Kiến thức, Kỹ thuật vườn.',
    parts: [{ title: 'Cách dùng', steps: ['Bấm **Thêm danh mục tin tức**, nhập tên, **Xuất bản**.', 'Mở bài viết, chọn **Danh mục**, **Xuất bản** lại.'], notes: ['Tên danh mục hiện phía trên tiêu đề trong trang bài viết.'] }],
  },
  {
    id: 'news', title: 'Tin thị trường', href: '#/news', intro: 'Tiêu đề và link bài của các báo. Khác với Bài viết do Hân Di tự viết.',
    parts: [
      { title: 'Đang tắt vì lý do pháp lý', notes: ['Website dẫn lại tin báo chí có thể cần Giấy phép trang thông tin điện tử tổng hợp (Nghị định 147/2024/NĐ-CP).', 'Admin chỉ bật khi đã có giấy phép hoặc luật sư xác nhận không cần: **Cài đặt doanh nghiệp**, phần **Cấu hình website**.', 'Khi đang tắt, tin trong màn hình này không hiện cho khách.'] },
      { title: 'Khi đã bật', notes: ['**Lấy tin ngay**: cập nhật tin mới. Bình thường hệ thống tự lấy 2 lần mỗi ngày.', '**Đăng** hoặc **Ẩn** từng tin, hoặc đánh dấu nhiều tin để làm cùng lúc.', 'Muốn duyệt trước khi hiện: Admin bấm **Sửa** ở nguồn tin, bỏ dấu **Tự đăng, không cần duyệt**.'] },
    ],
  },
  {
    id: 'media', title: 'Hình ảnh', href: '#/media', intro: 'Kho ảnh dùng chung cho cả website.',
    parts: [
      { title: 'Tải ảnh lên', steps: ['Đặt tên file có nghĩa trước, ví dụ sau-rieng-ri6-cap-dong.jpg.', 'Chọn thư mục ở ô lọc, ví dụ Kho hàng.', 'Kéo thả nhiều ảnh vào khung, hoặc bấm **Chọn ảnh từ máy**.'], notes: ['Ảnh tự thu nhỏ và đổi sang WebP, không cần xử lý trước.', 'Có thể tải ảnh ngay trong lúc sửa nội dung, không cần vào đây.'] },
      { title: 'Mô tả ảnh (alt)', notes: ['Bấm vào ảnh, viết một câu tả đúng những gì trong ảnh, **Lưu mô tả**.', 'Google và người khiếm thị đọc câu này.', 'Riêng ảnh trong Kho hàng và Thư viện hình ảnh của trang chủ: mô tả sửa ngay trong khối đó.'] },
      { title: 'Xóa ảnh', notes: ['Ảnh đang dùng thì không xóa được. Xem **Đang dùng ở** để biết nơi dùng.', 'Ảnh đã xóa nằm trong **Thùng rác**.'] },
      { title: 'Quyền sử dụng ảnh', notes: ['Chỉ dùng ảnh do Hân Di chụp hoặc được phép dùng.', 'Ảnh thấy rõ mặt người: cần người đó đồng ý.'] },
    ],
  },
  {
    id: 'settings', title: 'Cài đặt doanh nghiệp', href: '#/edit/settings', admin: true, intro: 'Thông tin dùng chung cho toàn website: tên công ty, liên hệ, pháp lý, menu.',
    parts: [
      { title: 'Đổi số điện thoại hoặc Zalo', steps: ['Mở phần **Liên hệ**, sửa **Hotline** hoặc **Số Zalo**.', '**Xuất bản**. Mọi nút gọi và Zalo trên website đổi theo.', 'Mở phần **Menu và footer** kiểm tra **Nội dung thêm ở footer**: số ghi tay ở đó không tự đổi.', 'Tìm trong bài viết xem có ghi số cũ không.'] },
      { title: 'Thêm WhatsApp và WeChat', steps: ['Mở phần **Liên hệ**, nhập **Số WhatsApp**.', 'Trong WeChat, mở mã QR của bạn và lưu ảnh. Cắt chỉ còn phần mã vuông.', 'Bấm **Chọn ảnh** ở **Mã QR WeChat** để tải lên. Nhập thêm **WeChat ID**.', '**Xuất bản**, mở website bản tiếng Anh và tiếng Trung, dùng điện thoại quét thử.'], notes: ['Mặc định hai kênh này chỉ hiện ở các ngôn ngữ nước ngoài. Muốn hiện cả bản tiếng Việt thì chọn **Mọi ngôn ngữ, kể cả tiếng Việt**.', 'Nút nổi góc dưới: tiếng Trung hiện WeChat, ngôn ngữ nước ngoài khác hiện WhatsApp, tiếng Việt hiện Zalo. Phần Liên hệ hiện đủ.', 'Đặt lại mã QR trong WeChat thì mã cũ hết dùng được, phải tải mã mới lên.'] },
      { title: 'Lưu ý', notes: ['Mỗi phần có mục **Hướng dẫn phần này** bên trong.', 'Nhớ **Xuất bản** sau khi lưu, nếu không khách vẫn thấy thông tin cũ.'] },
    ],
  },
  {
    id: 'languages', title: 'Ngôn ngữ', href: '#/languages', admin: true, intro: 'Thêm, ẩn, sắp xếp ngôn ngữ và dịch cả website bằng AI. Tiếng Việt là bản gốc.',
    parts: [
      { title: 'Thêm ngôn ngữ mới', steps: ['Chọn ngôn ngữ, bấm **Thêm và dịch bằng AI**.', 'Xem số mục sẽ dịch, bấm **Bắt đầu dịch**.', 'Giữ trang mở đến khi xong. Bị ngắt thì bấm **✦ Dịch phần còn thiếu**.', 'Bấm **Xem trước**, nhờ người biết tiếng đó đọc lại.', 'Bấm **Bật hiển thị**. Từ lúc này khách và Google mới thấy.'], notes: ['Nhà cung cấp AI tính phí vào tài khoản của bạn.'] },
      { title: 'Sau khi sửa bản tiếng Việt', steps: ['Mở nội dung vừa sửa, chọn tab ngôn ngữ cần dịch.', 'Có ô mới chưa dịch: bấm **✦ Dịch ô còn trống**.', 'Câu tiếng Việt đã đổi: bấm **Dịch lại cả mục**, bản dịch sửa tay ở mục đó sẽ bị thay.', 'Đọc lại, **Xuất bản**.'], notes: ['Bản dịch không tự đổi theo bản tiếng Việt.'] },
      { title: 'Ẩn, bỏ và chữ giao diện', notes: ['**Ẩn** và **Bỏ** đều giữ lại bản dịch. Link cũ chuyển về trang tiếng Việt.', '**Chữ giao diện**: sửa các nút và nhãn cố định như "Xem tất cả sản phẩm".'] },
      { title: 'Khách thấy ngôn ngữ nào', notes: ['Mở saurienghandi.com: theo ngôn ngữ khách đã chọn, rồi đến ngôn ngữ máy. Website không có thì hiện tiếng Anh.', 'Mở link cụ thể: giữ nguyên trang đó, chỉ có thanh gợi ý.', 'Bật hoặc tắt ở **Cài đặt doanh nghiệp**, phần **Cấu hình website**.'] },
    ],
  },
  {
    id: 'theme', title: 'Giao diện', href: '#/theme', admin: true, intro: 'Đổi màu sắc và cách trình bày. Nội dung giữ nguyên.',
    parts: [{ title: 'Đổi giao diện', steps: ['Bấm **Xem trước** ở giao diện muốn thử.', 'Xem trên cả máy tính và điện thoại.', 'Bấm **Áp dụng**. Khách thấy ngay.'], notes: ['Đổi lại giao diện cũ bất cứ lúc nào.', '**Màu nhấn**: màu của nút và chi tiết nổi bật. Chọn màu khó đọc thì bấm **Dùng màu mặc định**.', 'Giao diện Cổ điển không có màu nhấn, hiệu ứng và dải số liệu.'] }],
  },
  {
    id: 'ai', title: 'Viết bài bằng AI', href: '#/ai', admin: true, intro: 'Cài khóa của nhà cung cấp AI. Dùng cho cả viết bài và dịch ngôn ngữ.',
    parts: [
      { title: 'Cài lần đầu', steps: ['Chọn **Nhà cung cấp**.', 'Tạo API key trên trang của nhà cung cấp (link nằm dưới ô API key) và nạp tiền nếu họ yêu cầu.', 'Dán key, bấm **Lưu cài đặt**.', 'Bấm **Kiểm tra key**.', 'Chọn **Model**, bấm **Lưu cài đặt** lần nữa.'], notes: ['Key được mã hóa và không hiện lại. Không gửi key qua Zalo hay email.', 'Nghi lộ key: xóa key ở trang nhà cung cấp, rồi tạo key mới.'] },
      { title: 'Kiểm soát chi phí', notes: ['**Giới hạn số bài mỗi ngày** chỉ tính bài viết, không tính dịch.', 'Nên đặt thêm hạn mức tiền trên trang của nhà cung cấp.'] },
    ],
  },
  {
    id: 'users', title: 'Nhân viên', href: '#/users', admin: true, intro: 'Mỗi người một tài khoản riêng để biết ai đã sửa gì.',
    parts: [
      { title: 'Thêm nhân viên', steps: ['Bấm **Thêm nhân viên**, nhập họ tên, email.', 'Đặt mật khẩu tạm ít nhất 12 ký tự.', 'Chọn vai trò, thường là **Editor**.', 'Gửi mật khẩu tạm cho nhân viên. Lần đầu đăng nhập họ phải đổi.'] },
      { title: 'Nghỉ việc hoặc quên mật khẩu', notes: ['Nghỉ việc: bấm **Khóa**. Tài khoản bị đăng xuất ngay ở mọi thiết bị.', 'Quên mật khẩu: bấm **Đặt lại mật khẩu**.', 'Nên có ít nhất 2 Admin, phòng khi một người mất mật khẩu.'] },
    ],
  },
  {
    id: 'audit', title: 'Nhật ký', href: '#/audit', admin: true, intro: 'Ai đã làm gì, lúc nào.',
    parts: [{ title: 'Khi nào cần xem', notes: ['Nội dung thay đổi mà không rõ ai sửa.', 'Thấy nhiều dòng **đăng nhập sai**: đổi mật khẩu và khóa tài khoản lạ.', 'Nhật ký giữ khoảng 2 năm.'] }],
  },
  {
    id: 'backup', title: 'Sao lưu', href: '#/backup', admin: true, intro: 'Tải nội dung về máy để phòng sự cố.',
    parts: [
      { title: 'Sao lưu', steps: ['Bấm **Tải JSON**.', 'Cất file ở nơi an toàn, ngoài máy đang dùng.'], notes: ['Nên làm mỗi tháng một lần và trước khi sửa nhiều.', 'File không gồm ảnh. Ảnh nằm trong kho ảnh riêng.', 'Bản có kèm tài khoản nhân viên thì không gửi cho người khác.'] },
      { title: 'Phục hồi', steps: ['Chọn file JSON đã tải.', 'Bấm **Phục hồi từ file** và xác nhận.'], notes: ['Phục hồi thay toàn bộ nội dung hiện tại. Chỉ sai một mục thì dùng **Lịch sử** của mục đó.'] },
    ],
  },
  {
    id: 'account', title: 'Tài khoản của tôi', href: '#/account', intro: 'Đổi mật khẩu và xem thiết bị đang đăng nhập. Mở bằng cách bấm tên bạn ở cuối menu.',
    parts: [{ title: 'Giữ an toàn', notes: ['Mật khẩu ít nhất 12 ký tự, không dùng lại từ nơi khác.', 'Thấy thiết bị lạ: đổi mật khẩu, rồi bấm **Đăng xuất các thiết bị khác**.', 'Không thao tác 12 giờ thì phải đăng nhập lại.'] }],
  },
];

const SEO = ['Để trống cũng được: hệ thống tự lấy từ tiêu đề, mô tả và ảnh.', '**Tiêu đề SEO**: dòng chữ xanh trên Google, nên dưới 60 ký tự. **Mô tả SEO**: dòng bên dưới, nên dưới 160 ký tự.', '**Ảnh khi chia sẻ**: ảnh hiện khi gửi link qua Zalo, Facebook.', 'Không đánh dấu **Không cho Google lập chỉ mục** nếu muốn khách tìm thấy trang.'];
const SLUG = '**Đường dẫn**: phần cuối của địa chỉ trang. Đổi được, link cũ tự chuyển sang link mới, nhưng không nên đổi thường xuyên.';

/** Hướng dẫn ngắn cho từng nhóm trường, khóa là "loại nội dung/nhóm". */
export const GROUP_GUIDE: Record<string, string[]> = {
  'home/hero': ['Khối đầu tiên khách nhìn thấy.', '**Tiêu đề lớn**: nói Hân Di làm gì, dưới 10 từ.', 'Nên dùng ảnh ngang, rõ nét, chủ thể nằm bên phải vì chữ nằm bên trái.', 'Giao diện A, B, C đổi qua lại 3 ảnh: ảnh này và 2 ảnh đầu trong Thư viện hình ảnh.'],
  'home/about': ['Kể Hân Di là ai, làm từ bao giờ, ở đâu.', '**Đoạn 2** là chỗ phù hợp để nói về tiền thân cơ sở Tiến Diểm.', 'Ghi mốc năm có giấy tờ chứng minh.'],
  'home/services': ['Ở đây chỉ sửa tiêu đề khối.', 'Tên, ảnh, mô tả từng dịch vụ sửa ở mục **Dịch vụ** trong menu.'],
  'home/process': ['Bấm **Thêm dòng** để thêm bước, ↑ ↓ để đổi thứ tự, ✕ để xóa. Tối đa 8 bước.', 'Các bước nhập riêng cho từng ngôn ngữ. Thêm bước ở tiếng Việt thì phải dịch lại các tab khác.', 'Nhiệt độ, thời gian phải đúng thực tế sản xuất.'],
  'home/products': ['Ở đây chỉ sửa tiêu đề khối.', 'Chọn sản phẩm hiện ra: mục **Sản phẩm**, đánh dấu **Sản phẩm nổi bật**.'],
  'home/quality': ['Chỉ nêu tiêu chuẩn, chứng nhận đang còn hiệu lực. Ghi rõ tên và số chứng nhận.', 'Tránh từ "tốt nhất", "số một" nếu không có tài liệu chứng minh.'],
  'home/partners': ['Mỗi dòng là một nhóm khách, ví dụ Nhà vườn, Đối tác gia công.', 'Bấm vào nhóm sẽ đến dịch vụ có cùng số thứ tự.'],
  'home/warehouse': ['Bấm **Thêm ảnh** để chọn nhiều ảnh cùng lúc. Tối đa 12 ảnh.', 'Viết mô tả cho từng ảnh ở ô bên cạnh, mỗi ngôn ngữ một ô.', 'Ảnh của cơ sở khác thì ghi rõ quan hệ với Hân Di.'],
  'home/gallery': ['Tối đa 40 ảnh, nên giữ 8 đến 12 ảnh đẹp nhất để trang mở nhanh.', 'Hai ảnh đầu tiên cũng xuất hiện ở banner của giao diện A, B, C.'],
  'home/insights': ['Ba bài viết mới nhất tự hiện bên dưới. Muốn đổi bài thì đăng bài mới hoặc ẩn bài trong mục **Bài viết**.'],
  'home/news': ['Khối này đang phụ thuộc nút **Hiện tin dẫn từ báo chí** trong **Cài đặt doanh nghiệp**. Xem hướng dẫn Tin thị trường trước khi bật.'],
  'home/contact': ['Ở đây chỉ sửa tiêu đề và lời mời liên hệ.', 'Số điện thoại, Zalo, email, bản đồ sửa ở **Cài đặt doanh nghiệp**.'],
  'home/seo': SEO,
  'settings/company': ['**Tên pháp lý** ghi đúng như giấy đăng ký doanh nghiệp.', '**Tên thương hiệu** và **Chữ nhỏ** là chữ cạnh logo ở đầu trang.', 'Đổi địa chỉ thì sửa cả tọa độ ở phần **Bản đồ**.'],
  'settings/legal': ['Luật yêu cầu hiện người đại diện, người chịu trách nhiệm nội dung, số và ngày cấp đăng ký doanh nghiệp.', 'Thay giám đốc hoặc đổi đăng ký thì sửa ở đây ngay.', 'Số và email nhận khiếu nại hiện công khai: nên dùng của công ty, không dùng của cá nhân.', 'Hai ô chính sách để trống thì dùng bản mẫu. Đã tự viết thì phải viết cho mọi ngôn ngữ.'],
  'settings/contact': ['Nhập số liền nhau, ví dụ 0828691313.', 'Sửa xong thì mở website bằng điện thoại, bấm thử nút Gọi, Zalo, WhatsApp và quét thử mã WeChat.'],
  'settings/map': ['Mở Google Maps, nhấn giữ vào vị trí cơ sở, chép hai số hiện ra.', 'Số thứ nhất là **Vĩ độ** (khoảng 11), số thứ hai là **Kinh độ** (khoảng 107). Nhập ngược thì bản đồ sai chỗ.'],
  'settings/stats': ['Chỉ nhập số có giấy tờ chứng minh: hợp đồng, phiếu thu mua, đăng ký kinh doanh.', 'Chưa chắc thì để trống, ô đó tự ẩn.'],
  'settings/social': ['Dán đầy đủ địa chỉ, ví dụ https://facebook.com/tentrang.', 'Để trống thì không hiện.'],
  'settings/menu': ['Tên menu nên ngắn, 1 đến 3 từ, để không bị xuống dòng.', 'Số điện thoại viết trong **Nội dung thêm ở footer** không tự đổi theo Hotline.'],
  'settings/site': ['**Google Tag Manager**: chỉ sửa khi đổi mã. Google chỉ chạy sau khi khách bấm đồng ý cookie.', '**Ảnh chia sẻ mặc định**: dùng khi trang không có ảnh riêng.', '**Hiện tin dẫn từ báo chí**: đọc kỹ ghi chú pháp lý trước khi bật.'],
  'product/main': ['**Mô tả ngắn** hiện trong danh sách, 1 đến 2 câu.', '**Mô tả chi tiết**: giống sầu riêng, cách dùng, điểm khác biệt.', '**Thư viện ảnh**: 3 đến 6 ảnh chụp từ nhiều góc.', '**Danh mục** có thể để trống.'],
  'product/price': ['Giá thay đổi theo ngày thì chọn **Liên hệ báo giá**.', 'Chọn **Hiện giá cụ thể** thì nhập giá, tiền tệ và đơn vị, và cập nhật ngay khi giá đổi.'],
  'product/seo': [...SEO, SLUG],
  'service/main': ['**Mô tả ngắn** hiện ở trang chủ, 1 câu.', '**Nội dung chi tiết** nên có: quy trình, quy cách, khối lượng nhận, cách liên hệ.'],
  'service/seo': [...SEO, SLUG],
  'post/main': ['**Tiêu đề** nên có từ khách hay tìm, ví dụ "Cách bảo quản sầu riêng cấp đông".', '**Tóm tắt** hiện trong danh sách và trên Google.', 'Dán chữ từ Word được, ảnh thì chèn bằng nút **Ảnh**.', '**Tác giả** có thể để trống.'],
  'post/source': ['Bài tự viết thì để trống.', 'Có tham khảo báo khác thì ghi tên và link nguồn, chỉ tóm tắt bằng lời của mình.'],
  'post/seo': [...SEO, SLUG],
  'product_category/main': ['Tên ngắn, 1 đến 3 từ. Nhớ nhập cho mọi ngôn ngữ.'],
  'post_category/main': ['Tên ngắn, 1 đến 3 từ. Nhớ nhập cho mọi ngôn ngữ.'],
};
