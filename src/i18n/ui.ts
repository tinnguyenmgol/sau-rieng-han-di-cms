import type { FieldValue, Lang } from '../core/types.ts';

export const HREFLANG: Record<Lang, string> = { vi: 'vi', en: 'en', 'zh-cn': 'zh-CN' };
export const LANG_LABEL: Record<Lang, string> = { vi: 'VI', en: 'EN', 'zh-cn': '中文' };
const S = {
  menu: ['Menu', 'Menu', '菜单'], home: ['Trang chủ', 'Home', '首页'], details: ['Xem chi tiết', 'View details', '查看详情'],
  allProducts: ['Xem tất cả sản phẩm', 'All products', '查看全部产品'], allServices: ['Xem tất cả dịch vụ', 'All services', '查看全部服务'],
  packaging: ['Quy cách đóng gói', 'Packaging', '包装规格'], storage: ['Bảo quản', 'Storage', '储存'], price: ['Giá', 'Price', '价格'],
  contactPrice: ['Liên hệ báo giá', 'Contact us for pricing', '请联系我们报价'], related: ['Sản phẩm khác', 'Other products', '其他产品'], otherServices: ['Dịch vụ khác', 'Other services', '其他服务'],
  fallback: ['', 'This content is not yet available in English and is shown in Vietnamese.', '此内容暂无中文版本，现显示越南文。'],
  ourPosts: ['Bài viết từ Hân Di', 'From Hân Di', 'Hân Di 文章'], read: ['Đọc bài', 'Read more', '阅读全文'], source: ['Nguồn', 'Source', '来源'],
  prev: ['Trang trước', 'Previous', '上一页'], next: ['Trang sau', 'Next', '下一页'], email: ['Email', 'Email', '邮箱'], address: ['Địa chỉ', 'Address', '地址'],
  hours: ['Giờ làm việc', 'Business hours', '营业时间'], taxId: ['MST', 'Tax ID', '税号'], breadcrumb: ['Đường dẫn trang', 'Breadcrumb', '导航路径'],
  notFound: ['Không tìm thấy trang', 'Page not found', '页面不存在'], notFoundText: ['Trang này không tồn tại hoặc đã được chuyển đi.', 'This page does not exist or has moved.', '该页面不存在或已移动。'],
  statFarms: ['Nhà vườn liên kết', 'Partner orchards', '合作果园'], statTons: ['Sản lượng mỗi mùa', 'Volume per season', '每季产量'],
  statYears: ['Năm kinh nghiệm', 'Years of experience', '年经验'], statServices: ['Dịch vụ trong một chuỗi', 'Services in one chain', '一站式服务'],
  tons: ['tấn', 'tons', '吨'], years: ['năm', 'yrs', '年'], zoom: ['Xem ảnh lớn', 'View larger', '查看大图'], close: ['Đóng', 'Close', '关闭'],
  mapTitle: ['Bản đồ vị trí cơ sở Hân Di', 'Map of the Hân Di facility', 'Hân Di 工厂位置地图'],
  openMap: ['Mở Google Maps', 'Open in Google Maps', '在 Google 地图中打开'],
  directions: ['Chỉ đường đến cơ sở', 'Get directions', '导航到工厂'],
  empty: ['Nội dung đang được cập nhật.', 'Content is being updated.', '内容正在更新。'], preview: ['Bạn đang xem bản nháp. Khách truy cập chưa thấy nội dung này.', 'Draft preview. Visitors cannot see this yet.', '草稿预览，访客尚不可见。'],
} as const;
export type UiKey = keyof typeof S;
export const ui = (lang: Lang) => (k: UiKey) => S[k][lang === 'vi' ? 0 : lang === 'en' ? 1 : 2];

export const phoneHref = (p: unknown) => { const s = String(p ?? ''); return `tel:${s.startsWith('0') ? `+84${s.slice(1)}` : s}`; };
export const phoneText = (p: unknown) => String(p ?? '').replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');
export const zaloHref = (p: unknown) => `https://zalo.me/${String(p ?? '').replace(/^\+?84/, '0').replace(/\D/g, '')}`;
export const str = (v: FieldValue | undefined) => (typeof v === 'string' ? v : '');
export type Img = { src: string; alt: Partial<Record<Lang, string>> };
export const images = (v: FieldValue | undefined) => (Array.isArray(v) ? (v as unknown as Img[]) : []);
export const altOf = (i: Img, lang: Lang, fallback = '') => i.alt?.[lang] || i.alt?.vi || fallback;
export const items = (v: FieldValue | undefined) => (Array.isArray(v) ? (v as unknown as Record<string, string>[]) : []);
export const dateText = (s: string | null, lang: Lang) => (s ? new Date(s).toLocaleDateString(HREFLANG[lang], { timeZone: 'Asia/Ho_Chi_Minh' }) : '');
export function priceText(v: Record<string, FieldValue>, lang: Lang, contact: string) {
  if (v.priceMode !== 'fixed' || typeof v.price !== 'number') return contact;
  return `${new Intl.NumberFormat(HREFLANG[lang], { style: 'currency', currency: str(v.currency) || 'VND' }).format(v.price)}${v.priceUnit ? ` / ${v.priceUnit}` : ''}`;
}

/** Google Maps nhúng miễn phí, không cần API key. Trả về null nếu tọa độ không hợp lệ hoặc đã tắt bản đồ. */
export function mapLinks(v: Record<string, FieldValue>, lang: Lang) {
  if (v.mapEnabled === false) return null;
  const lat = Number(v.mapLatitude), lng = Number(v.mapLongitude);
  if (v.mapLatitude === null || v.mapLatitude === '' || v.mapLongitude === null || v.mapLongitude === '') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const at = `${lat},${lng}`, hl = HREFLANG[lang];
  return {
    embed: `https://maps.google.com/maps?q=${encodeURIComponent(at)}&hl=${hl}&z=16&output=embed`,
    open: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(at)}&hl=${hl}`,
    directions: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(at)}&hl=${hl}`,
  };
}
