// Bản mẫu hai trang chính sách, dùng khi ô tương ứng trong Cài đặt doanh nghiệp để trống.
// Chỉ mô tả đúng những gì website đang làm. Khi thêm biểu mẫu, đặt hàng hay công cụ theo dõi mới thì phải sửa lại.
import type { FieldValue, Lang } from '../core/types.ts';

export type Policy = 'privacy' | 'complaints';
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const p = (s: string) => `<p>${s}</p>`, h = (s: string) => `<h2>${s}</h2>`, ul = (l: string[]) => `<ul>${l.map((x) => `<li>${x}</li>`).join('')}</ul>`;

export function policyHtml(kind: Policy, lang: Lang, s: Record<string, FieldValue>): string {
  const name = esc(s.legalName || s.companyName), address = esc(s.address), tax = esc(s.taxId);
  const phone = esc(s.complaintPhone || s.hotline), mail = esc(s.complaintEmail || s.email);
  const contact = [phone, mail].filter(Boolean).join(' · ');
  if (lang === 'vi') return kind === 'privacy' ? [
    h('1. Bên chịu trách nhiệm'), p(`${name}, mã số doanh nghiệp ${tax}. Địa chỉ: ${address}. Liên hệ về thông tin cá nhân: ${contact}.`),
    h('2. Thông tin được thu thập'), ul([
      'Khi bạn gọi điện, nhắn tin (Zalo, WhatsApp, WeChat) hoặc gửi email cho chúng tôi: tên, số điện thoại, email và nội dung bạn tự cung cấp. Website không có biểu mẫu đăng ký, đặt hàng hay thanh toán.',
      'Khi bạn xem website: địa chỉ IP, loại thiết bị và trình duyệt, để hiển thị và bảo vệ website.',
      'Ngôn ngữ trình duyệt và quốc gia suy ra từ địa chỉ IP, để chọn ngôn ngữ hiển thị. Lựa chọn ngôn ngữ của bạn được lưu trên thiết bị trong 12 tháng.',
      'Website tự đếm tổng số lượt xem trang và lượt bấm nút liên hệ theo ngày, quốc gia, loại thiết bị và nơi dẫn đến. Bộ đếm không dùng cookie, không lưu địa chỉ IP và không nhận ra từng người.',
      'Chỉ khi bạn bấm Đồng ý ở bảng hỏi cookie: trang đã xem và thao tác trên trang, ghi nhận qua cookie của Google Analytics.',
    ]),
    h('3. Mục đích sử dụng'), ul(['Trả lời, tư vấn và trao đổi hợp tác theo yêu cầu của bạn.', 'Thống kê lượt truy cập để cải thiện website.', 'Giữ an toàn cho website và thực hiện nghĩa vụ theo quy định pháp luật.']),
    h('4. Bên thứ ba và việc chuyển dữ liệu ra nước ngoài'), p('Chúng tôi không bán thông tin cá nhân. Website dùng các dịch vụ dưới đây; dữ liệu nêu ở mục 2 có thể được xử lý trên máy chủ ngoài Việt Nam:'),
    ul(['Cloudflare: lưu trữ và bảo vệ website.', 'Google Tag Manager, Google Analytics: thống kê truy cập, có dùng cookie, chỉ chạy sau khi bạn đồng ý.', 'Google Maps, Google Fonts: hiển thị bản đồ và phông chữ.', 'Zalo, WhatsApp, WeChat: khi bạn chọn nhắn tin qua các ứng dụng này.']),
    h('5. Thời gian lưu trữ'), p('Thông tin bạn gửi được lưu đến khi hoàn thành mục đích nêu ở mục 3 hoặc khi bạn yêu cầu xóa, trừ trường hợp pháp luật yêu cầu lưu lâu hơn. Dữ liệu thống kê được lưu theo thời hạn cài đặt trên Google Analytics.'),
    h('6. Biện pháp bảo vệ'), p('Website dùng kết nối mã hóa HTTPS. Chỉ người được phân công mới được xem thông tin khách hàng.'),
    h('7. Quyền của bạn'), p(`Bạn có quyền được biết, đồng ý hoặc rút lại đồng ý, xem, chỉnh sửa, yêu cầu cung cấp, xóa hoặc hạn chế xử lý thông tin của mình, phản đối việc xử lý, khiếu nại và yêu cầu bồi thường theo quy định pháp luật. Hãy gửi yêu cầu đến ${contact}. Muốn đổi ý về cookie thống kê, bấm “Lựa chọn cookie” ở chân trang; website vẫn xem được bình thường.`),
    h('8. Thay đổi chính sách'), p('Khi chính sách thay đổi, bản mới được đăng tại trang này.'),
  ].join('') : [
    h('1. Nơi tiếp nhận'), p(`${name}. Địa chỉ: ${address}. Điện thoại, email: ${contact}.`),
    h('2. Thông tin cần cung cấp'), ul(['Họ tên và cách liên hệ với bạn.', 'Sản phẩm hoặc dịch vụ, ngày giao dịch và nội dung khiếu nại.', 'Hình ảnh, hóa đơn hoặc chứng từ liên quan, nếu có.']),
    h('3. Cách giải quyết'), ul(['Chúng tôi ghi nhận khiếu nại, liên hệ lại với bạn để xác minh và thông báo thời gian giải quyết.', 'Hai bên cùng trao đổi phương án phù hợp với thỏa thuận đã có và quy định pháp luật.', 'Kết quả được thông báo qua cách liên hệ bạn đã cung cấp.']),
    h('4. Khi hai bên chưa thống nhất'), p('Bạn có thể đề nghị hòa giải, phản ánh đến cơ quan bảo vệ quyền lợi người tiêu dùng, hoặc đưa vụ việc ra trọng tài hay tòa án theo quy định pháp luật Việt Nam.'),
  ].join('');
  if (lang === 'zh-cn') return kind === 'privacy' ? [
    h('1. 负责方'), p(`${name}，企业代码 ${tax}。地址：${address}。个人信息事宜联系方式：${contact}。`),
    h('2. 收集的信息'), ul(['您通过电话、Zalo、WhatsApp、微信或电子邮件联系我们时主动提供的姓名、电话、邮箱及沟通内容。本网站没有注册、下单或付款表单。', '您浏览网站时的 IP 地址、设备类型和浏览器，用于显示和保护网站。', '浏览器语言以及根据 IP 地址推断的国家，用于选择显示语言。您选择的语言会在您的设备上保存 12 个月。', '本网站按日期、国家、设备类型和来源统计页面浏览和联系按钮点击的总次数。该统计不使用 Cookie，不保存 IP 地址，也不识别个人。', '仅当您在 Cookie 提示中点击“同意”后：通过 Google Analytics 的 Cookie 记录的访问页面和页面操作。']),
    h('3. 使用目的'), ul(['根据您的要求答复、提供咨询和洽谈合作。', '统计访问量以改进网站。', '保障网站安全并履行法定义务。']),
    h('4. 第三方与跨境传输'), p('我们不出售个人信息。本网站使用以下服务，第 2 条所述数据可能在越南境外的服务器上处理：'), ul(['Cloudflare：网站托管与防护。', 'Google Tag Manager、Google Analytics：访问统计，使用 Cookie，仅在您同意后运行。', 'Google Maps、Google Fonts：显示地图和字体。', 'Zalo、WhatsApp、微信：当您选择通过这些应用联系时。']),
    h('5. 保存期限'), p('您提供的信息保存至第 3 条所述目的完成或您要求删除为止，法律要求更长期限的除外。统计数据按 Google Analytics 设置的期限保存。'),
    h('6. 保护措施'), p('网站使用 HTTPS 加密连接。只有指定人员可以查看客户信息。'),
    h('7. 您的权利'), p(`您可依法知悉、同意或撤回同意、查阅、更正、索取、删除或限制处理您的信息，并可反对处理、投诉和要求赔偿。请将请求发送至 ${contact}。如需更改统计 Cookie 的选择，请点击页脚的“Cookie 选择”，网站仍可正常浏览。`),
    h('8. 政策变更'), p('政策如有变更，新版本将发布在本页面。如译文与越南文版本不一致，以越南文版本为准。'),
  ].join('') : [
    h('1. 受理方'), p(`${name}。地址：${address}。电话、邮箱：${contact}。`),
    h('2. 需要提供的信息'), ul(['您的姓名和联系方式。', '相关产品或服务、交易日期和投诉内容。', '相关图片、发票或凭证（如有）。']),
    h('3. 处理方式'), ul(['我们登记投诉，与您联系核实，并告知处理时间。', '双方依据已有约定和法律规定协商解决方案。', '处理结果通过您提供的联系方式告知。']),
    h('4. 未能达成一致时'), p('您可依据越南法律申请调解、向消费者权益保护机关反映，或提交仲裁或法院处理。'),
  ].join('');
  // Tiếng Anh, cũng dùng cho ngôn ngữ mới khi chưa có bản dịch riêng.
  return kind === 'privacy' ? [
    h('1. Who is responsible'), p(`${name}, business code ${tax}. Address: ${address}. Contact for personal data matters: ${contact}.`),
    h('2. Information collected'), ul(['When you call, message us (Zalo, WhatsApp, WeChat) or send an email: the name, phone number, email address and content you choose to provide. This website has no sign-up, order or payment form.', 'When you browse the website: IP address, device type and browser, to display and protect the website.', 'Browser language and the country inferred from the IP address, to choose the display language. Your language choice is stored on your device for 12 months.', 'The website counts total page views and contact button clicks by day, country, device type and referring site. This counter uses no cookies, stores no IP address and does not identify anyone.', 'Only after you accept in the cookie prompt: pages viewed and on-page actions, recorded through Google Analytics cookies.']),
    h('3. Purposes'), ul(['To reply, advise and discuss cooperation at your request.', 'To measure visits and improve the website.', 'To keep the website secure and meet legal obligations.']),
    h('4. Third parties and transfers abroad'), p('We do not sell personal information. The website uses the services below; the data in section 2 may be processed on servers outside Vietnam:'), ul(['Cloudflare: website hosting and protection.', 'Google Tag Manager, Google Analytics: visit statistics, using cookies, only after you accept.', 'Google Maps, Google Fonts: map and font display.', 'Zalo, WhatsApp, WeChat: when you choose to message us on these apps.']),
    h('5. Retention'), p('Information you send is kept until the purposes in section 3 are fulfilled or you ask us to delete it, unless the law requires a longer period. Statistics are kept for the period set in Google Analytics.'),
    h('6. Protection'), p('The website uses encrypted HTTPS connections. Only assigned staff may view customer information.'),
    h('7. Your rights'), p(`As provided by law, you may be informed, give or withdraw consent, access, correct, obtain, delete or restrict the processing of your information, object to processing, complain and claim compensation. Send requests to ${contact}. To change your choice on statistics cookies, use “Cookie choices” at the bottom of the page; the website will still work.`),
    h('8. Changes'), p('Any new version is posted on this page. If a translation differs from the Vietnamese version, the Vietnamese version prevails.'),
  ].join('') : [
    h('1. Where to send a complaint'), p(`${name}. Address: ${address}. Phone, email: ${contact}.`),
    h('2. What to include'), ul(['Your name and how to reach you.', 'The product or service, transaction date and details of the complaint.', 'Related photos, invoices or documents, if any.']),
    h('3. How we handle it'), ul(['We record the complaint, contact you to verify it and tell you how long it will take.', 'Both sides discuss a solution based on the existing agreement and the law.', 'We send the outcome through the contact details you gave us.']),
    h('4. If we cannot agree'), p('You may request mediation, contact the consumer protection authority, or bring the matter to arbitration or court under Vietnamese law.'),
  ].join('');
}
