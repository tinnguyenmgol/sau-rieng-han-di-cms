// Khai báo toàn bộ loại nội dung. Admin dùng để vẽ biểu mẫu, backend dùng để kiểm tra dữ liệu.
export type FieldType =
  | 'text' | 'textarea' | 'richtext' | 'image' | 'gallery' | 'number' | 'bool'
  | 'select' | 'url' | 'phone' | 'email' | 'slug' | 'ref' | 'list' | 'gtm';

export interface Field {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  max?: number;
  help?: string;
  options?: { value: string; label: string }[];
  ref?: string;
  fields?: Field[];
  /** Giá trị dùng khi dữ liệu đã lưu chưa có trường này (database tạo trước khi thêm trường). */
  default?: boolean | number | string;
  /** Số nhỏ nhất cho kiểu number (mặc định 0). */
  min?: number;
}
export interface Group { id: string; label: string; help?: string; shared?: Field[]; i18n?: Field[] }
export interface Kind {
  kind: string;
  label: string;
  plural: string;
  singleton?: boolean;
  /** Phần đường dẫn công khai: /{lang}/{path}/{slug}/ */
  path?: string;
  titleField: string;
  imageField?: string;
  adminOnly?: boolean;
  mediaFolder: string;
  groups: Group[];
}

/** Vị trí cơ sở Hân Di (Đạ Huoai 2, Lâm Đồng). */
export const MAP_DEFAULT = { lat: 11.4156996, lng: 107.6726387 } as const;

const text = (name: string, label: string, o: Partial<Field> = {}): Field => ({ name, label, type: 'text', max: 300, ...o });
const area = (name: string, label: string, o: Partial<Field> = {}): Field => ({ name, label, type: 'textarea', max: 3000, ...o });
const show: Field = { name: 'show', label: 'Hiển thị khối này trên website', type: 'bool' };
const section = (id: string, label: string, shared: Field[], i18n: Field[], help?: string): Group => ({
  id, label, help,
  shared: [{ ...show, name: `${id}_show` }, ...shared.map((f) => ({ ...f, name: `${id}_${f.name}` }))],
  i18n: i18n.map((f) => ({ ...f, name: `${id}_${f.name}` })),
});
const head = [text('eyebrow', 'Dòng chữ nhỏ phía trên'), text('title', 'Tiêu đề', { required: true })];
const image: Field = { name: 'image', label: 'Hình ảnh', type: 'image' };

const seo: Group = {
  id: 'seo', label: 'SEO và chia sẻ',
  help: 'Để trống thì hệ thống tự lấy từ tiêu đề, mô tả và ảnh đại diện.',
  shared: [
    { name: 'ogImage', label: 'Ảnh khi chia sẻ (Facebook, Zalo)', type: 'image' },
    { name: 'noindex', label: 'Không cho Google lập chỉ mục trang này', type: 'bool' },
  ],
  i18n: [
    { name: 'slug', label: 'Đường dẫn (slug)', type: 'slug', max: 100, help: 'Đổi slug thì link cũ tự chuyển hướng sang link mới.' },
    text('metaTitle', 'Tiêu đề SEO', { max: 120 }),
    area('metaDescription', 'Mô tả SEO', { max: 320 }),
    { name: 'canonical', label: 'Canonical URL (chỉ điền khi cần)', type: 'url' },
  ],
};
const audience = (name: string, label: string): Field => ({ name, label, type: 'select', default: 'foreign', options: [{ value: 'foreign', label: 'Các ngôn ngữ nước ngoài' }, { value: 'all', label: 'Mọi ngôn ngữ, kể cả tiếng Việt' }] });
const homeSeo: Group = { ...seo, i18n: seo.i18n!.filter((f) => f.name !== 'slug') };

export const KINDS: Kind[] = [
  {
    kind: 'home', label: 'Trang chủ', plural: 'Trang chủ', singleton: true, titleField: 'hero_title', imageField: 'hero_image', mediaFolder: 'banners',
    groups: [
      section('hero', 'Banner chính', [image], [
        text('eyebrow', 'Dòng chữ nhỏ phía trên'), text('title', 'Tiêu đề lớn', { required: true }), area('text', 'Mô tả'),
        text('button1', 'Chữ trên nút 1 (đến phần Dịch vụ)', { max: 60 }), text('button2', 'Chữ trên nút 2 (đến phần Liên hệ)', { max: 60 }),
      ]),
      section('about', 'Giới thiệu doanh nghiệp', [image], [...head, area('text', 'Đoạn 1'), area('text2', 'Đoạn 2')]),
      section('services', 'Dịch vụ', [], head, 'Danh sách dịch vụ lấy từ mục Dịch vụ.'),
      section('process', 'Quy trình sản xuất', [], [...head, {
        name: 'steps', label: 'Các bước', type: 'list', max: 8, fields: [text('title', 'Tên bước', { required: true }), area('text', 'Mô tả ngắn')],
      }]),
      section('products', 'Sản phẩm nổi bật', [], head, 'Hiển thị sản phẩm có đánh dấu "Nổi bật" trong mục Sản phẩm.'),
      section('quality', 'Chất lượng', [image], [...head, area('text', 'Nội dung')], 'Chỉ ghi thông tin và chứng nhận có thật.'),
      section('partners', 'Hợp tác', [], [...head, {
        name: 'items', label: 'Nhóm đối tác', type: 'list', max: 8, fields: [text('title', 'Tên nhóm', { required: true }), area('text', 'Mô tả')],
      }]),
      section('warehouse', 'Kho hàng', [{ name: 'images', label: 'Ảnh kho hàng', type: 'gallery', max: 12 }], [...head, area('text', 'Nội dung')]),
      section('gallery', 'Thư viện hình ảnh', [{ name: 'images', label: 'Ảnh', type: 'gallery', max: 40 }], head),
      section('insights', 'Kiến thức sầu riêng', [image], [...head, text('subtitle', 'Tiêu đề phụ'), area('text', 'Nội dung')], 'Bài viết đã xuất bản tự hiện bên dưới khối này.'),
      section('news', 'Tin thị trường', [], [text('title', 'Tiêu đề', { required: true }), area('text', 'Ghi chú')], 'Khối này chỉ hiện khi đã bật "Hiện tin dẫn từ báo chí" trong Cài đặt doanh nghiệp > Cấu hình website.'),
      section('contact', 'Liên hệ', [], [...head, area('text', 'Nội dung')], 'Số điện thoại, Zalo, email sửa ở Cài đặt doanh nghiệp.'),
      homeSeo,
    ],
  },
  {
    kind: 'settings', label: 'Cài đặt doanh nghiệp', plural: 'Cài đặt doanh nghiệp', singleton: true, titleField: 'companyName', imageField: 'logo', adminOnly: true, mediaFolder: 'banners',
    groups: [
      {
        id: 'company', label: 'Doanh nghiệp',
        shared: [
          { name: 'logo', label: 'Logo', type: 'image' },
          text('brandName', 'Tên thương hiệu trên đầu trang', { required: true, max: 60 }), text('brandTagline', 'Chữ nhỏ dưới thương hiệu', { max: 60 }),
          text('taxId', 'Mã số thuế', { max: 30 }),
        ],
        i18n: [
          text('companyName', 'Tên doanh nghiệp', { required: true }), text('legalName', 'Tên pháp lý'),
          area('address', 'Địa chỉ', { max: 500 }), text('hours', 'Giờ làm việc'), area('legalInfo', 'Thông tin pháp lý khác', { max: 1000 }),
        ],
      },
      {
        id: 'legal', label: 'Thông tin pháp lý',
        help: 'Hiện ở chân trang và trong 2 trang Chính sách. Ô để trống thì không hiện. Ghi đúng như giấy đăng ký doanh nghiệp; không nhập số CCCD, ngày sinh hay địa chỉ nhà.',
        shared: [
          text('legalRep', 'Người đại diện theo pháp luật', { max: 100 }),
          text('contentManager', 'Người chịu trách nhiệm quản lý nội dung', { max: 100 }),
          text('licenseDate', 'Ngày cấp đăng ký doanh nghiệp lần đầu', { max: 30, help: 'Ví dụ 01/01/2026' }),
          { name: 'complaintPhone', label: 'Số điện thoại nhận khiếu nại', type: 'phone', help: 'Để trống thì dùng Hotline.' },
          { name: 'complaintEmail', label: 'Email nhận khiếu nại', type: 'email', help: 'Để trống thì dùng Email liên hệ.' },
        ],
        i18n: [
          text('licenseBy', 'Nơi cấp đăng ký doanh nghiệp', { max: 200 }),
          { name: 'privacyText', label: 'Chính sách bảo vệ thông tin cá nhân', type: 'richtext', max: 30000, help: 'Để trống thì website dùng bản mẫu có sẵn.' },
          { name: 'complaintText', label: 'Tiếp nhận và giải quyết khiếu nại', type: 'richtext', max: 30000, help: 'Để trống thì website dùng bản mẫu có sẵn.' },
        ],
      },
      {
        id: 'contact', label: 'Liên hệ',
        shared: [
          { name: 'hotline', label: 'Hotline', type: 'phone', required: true },
          { name: 'zalo', label: 'Số Zalo', type: 'phone', help: 'Để trống thì website không hiện nút Zalo.' },
          { name: 'email', label: 'Email', type: 'email' },
          { name: 'whatsapp', label: 'Số WhatsApp', type: 'phone', help: 'Số Việt Nam nhập như bình thường, ví dụ 0828691313. Số nước ngoài thêm dấu + và mã nước. Để trống thì không hiện nút.' },
          audience('whatsappFor', 'Hiện WhatsApp ở'),
          { name: 'wechatQr', label: 'Mã QR WeChat', type: 'image', help: 'Chỉ cắt phần mã QR vuông, không để lộ ảnh đại diện. Để trống cả mã QR và WeChat ID thì không hiện nút.' },
          text('wechatId', 'WeChat ID', { max: 60, help: 'Trong WeChat: Tôi > bấm vào tên. Khách dùng để tìm khi không quét được mã.' }),
          { name: 'wechatLink', label: 'Link WeChat', type: 'url', help: 'Không bắt buộc. Dạng https://u.wechat.com/... Có link thì khách xem bằng điện thoại bấm là mở WeChat.' },
          audience('wechatFor', 'Hiện WeChat ở'),
        ],
        i18n: [text('callLabel', 'Chữ trên nút gọi điện', { required: true, max: 60 }), text('zaloLabel', 'Chữ trên nút Zalo', { max: 60 })],
      },
      {
        id: 'map', label: 'Bản đồ',
        help: 'Bản đồ Google Maps ở phần Liên hệ (miễn phí, không cần API key). Lấy tọa độ: mở Google Maps, nhấn giữ vào vị trí cơ sở, chép 2 số hiện ra.',
        shared: [
          { name: 'mapEnabled', label: 'Hiện bản đồ ở phần Liên hệ', type: 'bool', default: true },
          { name: 'mapLatitude', label: 'Vĩ độ (latitude)', type: 'number', min: -90, max: 90, default: MAP_DEFAULT.lat, help: 'Ví dụ 11.4156996' },
          { name: 'mapLongitude', label: 'Kinh độ (longitude)', type: 'number', min: -180, max: 180, default: MAP_DEFAULT.lng, help: 'Ví dụ 107.6726387' },
        ],
      },
      {
        id: 'stats', label: 'Số liệu nổi bật',
        help: 'Dải số liệu dưới banner ở giao diện A, B, C (chọn ở mục Giao diện). Chỉ nhập số thật; ô để trống thì không hiện, để trống cả 3 thì ẩn dải số liệu.',
        shared: [
          { name: 'statFarms', label: 'Số nhà vườn liên kết', type: 'number', max: 1000000 },
          { name: 'statTons', label: 'Sản lượng mỗi mùa (tấn)', type: 'number', max: 10000000 },
          { name: 'statYears', label: 'Số năm kinh nghiệm', type: 'number', max: 200 },
        ],
      },
      {
        id: 'social', label: 'Mạng xã hội',
        shared: [
          { name: 'facebook', label: 'Facebook', type: 'url' }, { name: 'youtube', label: 'YouTube', type: 'url' },
          { name: 'tiktok', label: 'TikTok', type: 'url' }, { name: 'instagram', label: 'Instagram', type: 'url' },
        ],
      },
      {
        id: 'menu', label: 'Menu và footer',
        i18n: [
          text('navAbout', 'Menu: Giới thiệu', { max: 40 }), text('navServices', 'Menu: Dịch vụ', { max: 40 }),
          text('navProducts', 'Menu: Sản phẩm', { max: 40 }), text('navContact', 'Menu: Liên hệ', { max: 40 }), text('navNews', 'Menu: Tin tức', { max: 40 }),
          area('footerText', 'Nội dung thêm ở footer', { max: 1000 }),
        ],
      },
      {
        id: 'site', label: 'Cấu hình website',
        shared: [
          { name: 'gtmId', label: 'Google Tag Manager', type: 'gtm', help: 'Dạng GTM-XXXXXXX. Để trống thì dùng mã mặc định của hệ thống.' },
          { name: 'ogImage', label: 'Ảnh chia sẻ mặc định', type: 'image' },
          { name: 'autoLang', label: 'Tự chọn ngôn ngữ theo máy của khách', type: 'bool', default: true, help: 'Khách mở trang gốc được đưa đến ngôn ngữ phù hợp. Khách mở link cụ thể chỉ thấy thanh gợi ý. Tắt thì trang gốc luôn là tiếng Việt.' },
          { name: 'marketNews', label: 'Hiện tin dẫn từ báo chí (Tin thị trường)', type: 'bool', default: false, help: 'Chỉ bật khi đã có Giấy phép thiết lập trang thông tin điện tử tổng hợp (Nghị định 147/2024/NĐ-CP) hoặc đã được luật sư xác nhận là không cần. Bài viết của Hân Di không bị ảnh hưởng.' },
          { name: 'newsLimit', label: 'Số tin thị trường trên trang chủ', type: 'number', max: 24 },
        ],
      },
    ],
  },
  {
    kind: 'product', label: 'Sản phẩm', plural: 'Sản phẩm', path: 'products', titleField: 'name', imageField: 'image', mediaFolder: 'products',
    groups: [
      {
        id: 'main', label: 'Thông tin chính',
        shared: [
          { name: 'image', label: 'Ảnh đại diện', type: 'image' },
          { name: 'images', label: 'Thư viện ảnh', type: 'gallery', max: 20 },
          { name: 'category', label: 'Danh mục', type: 'ref', ref: 'product_category' },
          { name: 'featured', label: 'Sản phẩm nổi bật (hiện ở trang chủ)', type: 'bool' },
        ],
        i18n: [
          text('name', 'Tên sản phẩm', { required: true, max: 160 }), area('summary', 'Mô tả ngắn', { max: 500 }),
          { name: 'body', label: 'Mô tả chi tiết', type: 'richtext', max: 60000 },
          area('packaging', 'Quy cách đóng gói'), area('storage', 'Thông tin bảo quản'),
        ],
      },
      {
        id: 'price', label: 'Giá bán',
        shared: [
          { name: 'priceMode', label: 'Cách hiển thị giá', type: 'select', options: [{ value: 'contact', label: 'Liên hệ báo giá' }, { value: 'fixed', label: 'Hiện giá cụ thể' }] },
          { name: 'price', label: 'Giá', type: 'number' },
          { name: 'currency', label: 'Tiền tệ', type: 'select', options: [{ value: 'VND', label: 'VND' }, { value: 'USD', label: 'USD' }, { value: 'CNY', label: 'CNY' }] },
        ],
        i18n: [text('priceUnit', 'Đơn vị tính (ví dụ: kg)', { max: 40 })],
      },
      seo,
    ],
  },
  {
    kind: 'service', label: 'Dịch vụ', plural: 'Dịch vụ', path: 'services', titleField: 'name', imageField: 'image', mediaFolder: 'processing',
    groups: [
      {
        id: 'main', label: 'Thông tin chính',
        shared: [{ name: 'image', label: 'Ảnh đại diện', type: 'image' }, { name: 'images', label: 'Thư viện ảnh', type: 'gallery', max: 20 }],
        i18n: [
          text('name', 'Tên dịch vụ', { required: true, max: 160 }), area('summary', 'Mô tả ngắn', { max: 500 }),
          { name: 'body', label: 'Nội dung chi tiết', type: 'richtext', max: 60000 },
        ],
      },
      seo,
    ],
  },
  {
    kind: 'post', label: 'Bài viết', plural: 'Bài viết', path: 'news', titleField: 'name', imageField: 'image', mediaFolder: 'news',
    groups: [
      {
        id: 'main', label: 'Bài viết',
        shared: [
          { name: 'image', label: 'Ảnh đại diện', type: 'image' },
          { name: 'category', label: 'Danh mục', type: 'ref', ref: 'post_category' },
        ],
        i18n: [
          text('name', 'Tiêu đề', { required: true, max: 200 }), area('summary', 'Tóm tắt', { max: 600 }),
          { name: 'body', label: 'Nội dung', type: 'richtext', max: 100000 },
          text('author', 'Tác giả', { max: 100 }),
        ],
      },
      {
        id: 'source', label: 'Nguồn tham khảo', help: 'Nếu dựa trên tin của báo khác: chỉ tóm tắt bằng lời của mình và ghi rõ nguồn, không chép nguyên bài.',
        shared: [text('sourceName', 'Tên nguồn', { max: 200 }), { name: 'sourceUrl', label: 'Link nguồn', type: 'url' }],
      },
      seo,
    ],
  },
  {
    kind: 'product_category', label: 'Danh mục sản phẩm', plural: 'Danh mục sản phẩm', titleField: 'name', mediaFolder: 'products',
    groups: [{ id: 'main', label: 'Danh mục', i18n: [text('name', 'Tên danh mục', { required: true, max: 100 })] }],
  },
  {
    kind: 'post_category', label: 'Danh mục tin tức', plural: 'Danh mục tin tức', titleField: 'name', mediaFolder: 'news',
    groups: [{ id: 'main', label: 'Danh mục', i18n: [text('name', 'Tên danh mục', { required: true, max: 100 })] }],
  },
];

export const kindOf = (k: string): Kind | undefined => KINDS.find((x) => x.kind === k);
export const sharedFields = (k: Kind) => k.groups.flatMap((g) => g.shared ?? []);
/** Điền giá trị mặc định cho trường dùng chung còn thiếu (dữ liệu cũ chưa có trường mới). Không sửa object gốc. */
export function withDefaults<T extends { shared: Record<string, unknown> }>(k: Kind | undefined, data: T): T {
  if (!k) return data;
  let shared: Record<string, unknown> | null = null;
  for (const f of sharedFields(k)) if (f.default !== undefined && data.shared?.[f.name] === undefined) (shared ??= { ...data.shared })[f.name] = f.default;
  return shared ? { ...data, shared } : data;
}
export const i18nFields = (k: Kind) => k.groups.flatMap((g) => g.i18n ?? []);
export const MEDIA_FOLDERS = ['products', 'frozen', 'processing', 'warehouse', 'orchard', 'news', 'banners'] as const;
