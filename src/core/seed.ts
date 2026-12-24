// Nội dung gốc của website Astro V4, giữ nguyên câu chữ và ảnh.
// Dùng cho hai việc: nạp vào CMS lần đầu, và làm nội dung dự phòng khi database chưa sẵn sàng.
import { LANGS, type EntryData, type Lang } from './types.ts';
import { MAP_DEFAULT } from './schema.ts';

type T3 = [string, string, string];
const tr = (o: Record<string, T3 | [T3, ...unknown[]]>, extra: (i: number) => Record<string, unknown> = () => ({})): EntryData['i18n'] =>
  Object.fromEntries(LANGS.map((l, i) => [l, { ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (v as T3)[i]])), ...extra(i) }])) as EntryData['i18n'];
const alt = (a: T3) => Object.fromEntries(LANGS.map((l, i) => [l, a[i]])) as Record<Lang, string>;

const T = {
  heroTitle: ['Giải pháp toàn diện về sầu riêng', 'Integrated durian solutions', '榴莲综合服务'],
  journey: ['Từ nhà vườn đến thị trường', 'From orchard to market', '从果园到市场'],
  intro: ['Hân Di kết nối nguồn nguyên liệu với dịch vụ gia công, cấp đông và phân phối trái tươi.', 'Hân Di connects sourcing with pulp processing, freezing and fresh fruit distribution.', 'Hân Di 连接原料采购、果肉加工、冷冻与鲜果销售。'],
  explore: ['Khám phá dịch vụ', 'Explore services', '探索服务'],
  cooperate: ['Liên hệ hợp tác', 'Business inquiries', '商务合作'],
  discuss: ['Liên hệ để trao đổi nhu cầu', 'Discuss your requirements', '联系我们沟通需求'],
  products: ['Sản phẩm', 'Products', '产品'],
  frozen: ['Sầu riêng cấp đông', 'Frozen durian', '冷冻榴莲'],
  pulp: ['Múi sầu riêng', 'Durian pulp', '榴莲果肉'],
  fresh: ['Trái tươi', 'Fresh fruit', '新鲜榴莲'],
  gallery: ['Thư viện thực tế', 'Photo gallery', '实景图库'],
  warehouse: ['Kho hàng sầu riêng', 'Durian warehouse', '榴莲仓库'],
  freshPulp: ['Múi sầu riêng tươi', 'Fresh durian pulp', '新鲜榴莲果肉'],
} satisfies Record<string, T3>;

const SERVICES: { id: string; name: T3; summary: T3; partner: T3; image: string }[] = [
  { id: 'service-sourcing', image: '/assets/harvest.webp', name: ['Thu mua tại vườn', 'Orchard sourcing', '果园直采'], partner: ['Nhà vườn', 'Growers', '果农'],
    summary: ['Trao đổi địa điểm vườn, giống, sản lượng và thời điểm thu hoạch.', 'Discuss orchard location, variety, volume and harvest timing.', '沟通果园位置、品种、预计产量和采收时间。'] },
  { id: 'service-processing', image: 'processing/durian-pulp-separation.webp', name: ['Gia công tách múi', 'Durian pulp processing', '榴莲果肉加工'], partner: ['Đối tác gia công', 'Processing partners', '加工合作伙伴'],
    summary: ['Tiếp nhận yêu cầu tách múi, phân loại và quy cách bàn giao.', 'Discuss pulp extraction, sorting and delivery specifications.', '沟通果肉分离、分级及交付规格。'] },
  { id: 'service-freezing', image: 'frozen/durian-frozen-01.webp', name: ['Cấp đông tiêu chuẩn', 'Freezing services', '标准化冷冻服务'], partner: ['Đối tác cấp đông', 'Freezing partners', '冷冻合作伙伴'],
    summary: ['Trao đổi yêu cầu cấp đông, đóng gói và bảo quản theo từng lô.', 'Discuss freezing, packaging and storage requirements for each lot.', '根据批次沟通冷冻、包装及储存要求。'] },
  { id: 'service-retail', image: 'products/fresh-durian-retail.webp', name: ['Bán lẻ trái tươi', 'Fresh durian retail', '新鲜榴莲零售'], partner: ['Khách mua trái tươi', 'Fresh fruit customers', '鲜果消费者'],
    summary: ['Tìm hiểu sầu riêng tươi và liên hệ cửa hàng.', 'Explore fresh durian and contact our store.', '了解新鲜榴莲并联系门店。'] },
];
const PRODUCTS: { id: string; name: T3; image: string }[] = [
  { id: 'product-fresh', name: T.fresh, image: 'products/fresh-durian-whole.webp' },
  { id: 'product-pulp', name: T.pulp, image: 'products/fresh-durian-pulp-01.webp' },
  { id: 'product-frozen', name: T.frozen, image: 'frozen/durian-frozen-box.webp' },
];

const home: EntryData = {
  shared: {
    hero_show: true, hero_image: '/assets/hero.webp', about_show: true, about_image: '/assets/orchard.webp',
    services_show: true, process_show: true, products_show: true,
    quality_show: true, quality_image: 'processing/durian-frozen-packing.webp', partners_show: true,
    warehouse_show: true, warehouse_images: [
      { src: 'warehouse/durian-warehouse-01.webp', alt: alt(T.warehouse) }, { src: 'warehouse/durian-warehouse-02.webp', alt: alt(T.warehouse) },
      { src: 'warehouse/tien-diem-facility.webp', alt: alt(['Cơ sở Tiến Diễm', 'Tien Diem facility', 'Tiến Diễm 基地']) },
    ],
    gallery_show: true, gallery_images: [
      { src: '/assets/orchard.webp', alt: alt(T.gallery) }, { src: '/assets/harvest.webp', alt: alt(T.gallery) },
      { src: 'products/fresh-durian-retail.webp', alt: alt(T.gallery) },
      { src: 'processing/durian-workers.webp', alt: alt(['Công nhân sơ chế', 'Processing workers', '加工工人']) },
      { src: 'frozen/durian-frozen-02.webp', alt: alt(T.frozen) }, { src: 'frozen/durian-frozen-03.webp', alt: alt(T.frozen) },
      { src: 'products/fresh-durian-pulp-02.webp', alt: alt(T.freshPulp) }, { src: 'products/fresh-durian-pulp-03.webp', alt: alt(T.freshPulp) },
    ],
    insights_show: true, insights_image: 'products/fresh-durian-whole.webp', news_show: true, contact_show: true,
    ogImage: '/assets/hero.webp', noindex: false,
  },
  i18n: tr({
    hero_eyebrow: T.journey.map((t) => `HÂN DI AGRICULTURE / ${t}`) as T3, hero_title: T.heroTitle, hero_text: T.intro, hero_button1: T.explore, hero_button2: T.cooperate,
    about_eyebrow: ['OUR STORY', 'OUR STORY', 'OUR STORY'], about_title: T.journey, about_text: T.intro, about_text2: T.discuss,
    services_eyebrow: ['OUR EXPERTISE', 'OUR EXPERTISE', 'OUR EXPERTISE'], services_title: ['Bốn dịch vụ. Một chuỗi giá trị.', 'Four services. One value chain.', '四项服务，一条价值链。'],
    process_eyebrow: ['VALUE CHAIN', 'VALUE CHAIN', 'VALUE CHAIN'], process_title: ['Từ nguồn nguyên liệu đến thành phẩm', 'From sourcing to finished products', '从原料到成品'],
    products_eyebrow: ['PRODUCTS', 'PRODUCTS', 'PRODUCTS'], products_title: T.products,
    quality_eyebrow: ['QUALITY', 'QUALITY', 'QUALITY'], quality_title: ['Chất lượng bắt đầu từ từng công đoạn', 'Quality begins at every step', '品质源于每一道工序'],
    quality_text: ['Thông tin kỹ thuật và quy cách được thống nhất theo từng nhu cầu hợp tác.', 'Technical specifications are agreed for each partnership.', '技术要求及规格根据合作需求协商确定。'],
    partners_eyebrow: ['PARTNERSHIP', 'PARTNERSHIP', 'PARTNERSHIP'], partners_title: ['Hợp tác theo nhu cầu', 'Find your solution', '按需求选择服务'],
    warehouse_eyebrow: ['WAREHOUSE', 'WAREHOUSE', 'WAREHOUSE'], warehouse_title: ['Kho hàng', 'Warehouse', '仓库'], warehouse_text: ['', '', ''],
    gallery_eyebrow: ['GALLERY', 'GALLERY', 'GALLERY'], gallery_title: T.gallery,
    insights_eyebrow: ['INSIGHTS', 'INSIGHTS', 'INSIGHTS'], insights_title: ['Kiến thức sầu riêng', 'Durian insights', '榴莲知识'],
    insights_subtitle: ['Tìm hiểu giống sầu riêng', 'Understanding durian varieties', '了解榴莲品种'],
    insights_text: ['Lựa chọn giống theo nhu cầu sử dụng và đặc điểm sản phẩm.', 'Choose varieties according to intended use and product characteristics.', '根据用途和产品特点选择合适的品种。'],
    news_title: ['Tin tức & Thị trường', 'News & Markets', '新闻与市场'],
    news_text: ['Tin tổng hợp từ nguồn bên ngoài; không phải báo giá Hân Di.', 'External headlines; not Hân Di price quotations.', '外部新闻资讯，并非 Hân Di 报价。'],
    contact_eyebrow: ['CONTACT', 'CONTACT', 'CONTACT'], contact_title: T.cooperate, contact_text: T.discuss,
    metaTitle: ['', '', ''], metaDescription: ['', '', ''], canonical: ['', '', ''],
  }, (i) => ({
    process_steps: SERVICES.map((s) => ({ title: s.name[i], text: '' })),
    partners_items: SERVICES.map((s) => ({ title: s.partner[i], text: s.summary[i] })),
  })),
};

const settings: EntryData = {
  shared: {
    logo: '/assets/logo.webp', brandName: 'HÂN DI', brandTagline: 'AGRICULTURE', taxId: '5801569566',
    hotline: '0828691313', zalo: '', email: '', whatsapp: '', whatsappFor: 'foreign', wechatQr: '', wechatId: '', wechatLink: '', wechatFor: 'foreign', facebook: '', youtube: '', tiktok: '', instagram: '',
    gtmId: '', ogImage: '/assets/hero.webp', autoLang: true, marketNews: false, newsLimit: 6,
    mapEnabled: true, mapLatitude: MAP_DEFAULT.lat, mapLongitude: MAP_DEFAULT.lng,
    statFarms: null, statTons: null, statYears: null,
    legalRep: '', contentManager: '', licenseDate: '', complaintPhone: '', complaintEmail: '',
  },
  i18n: tr({
    companyName: ['HÂN DI AGRICULTURE', 'HÂN DI AGRICULTURE', 'HÂN DI AGRICULTURE'],
    legalName: Array(3).fill('CÔNG TY TNHH SX-TM-DV HÂN DI') as T3,
    address: Array(3).fill('Đường Nguyễn Văn Cừ, thôn 10, xã Đạ Huoai 2, Lâm Đồng, Việt Nam') as T3,
    hours: ['', '', ''], legalInfo: ['', '', ''], licenseBy: ['', '', ''], privacyText: ['', '', ''], complaintText: ['', '', ''],
    callLabel: ['Gọi tư vấn', 'Call us', '电话咨询'], zaloLabel: ['Chat Zalo', 'Zalo chat', 'Zalo 咨询'],
    navAbout: ['Về Hân Di', 'About Hân Di', '关于 Hân Di'], navServices: T.explore, navProducts: T.products,
    navContact: ['Liên hệ', 'Contact', '联系我们'], navNews: ['Tin tức', 'News', '新闻'], footerText: ['', '', ''],
  }),
};

const seoBlank = { metaTitle: ['', '', ''], metaDescription: ['', '', ''], canonical: ['', '', ''] } satisfies Record<string, T3>;
const slugs: Record<string, T3> = {
  'service-sourcing': ['thu-mua-tai-vuon', 'orchard-sourcing', 'orchard-sourcing'],
  'service-processing': ['gia-cong-tach-mui', 'durian-pulp-processing', 'durian-pulp-processing'],
  'service-freezing': ['cap-dong', 'freezing-services', 'freezing-services'],
  'service-retail': ['ban-le-trai-tuoi', 'fresh-durian-retail', 'fresh-durian-retail'],
  'product-fresh': ['sau-rieng-trai-tuoi', 'fresh-durian', 'fresh-durian'],
  'product-pulp': ['mui-sau-rieng', 'durian-pulp', 'durian-pulp'],
  'product-frozen': ['sau-rieng-cap-dong', 'frozen-durian', 'frozen-durian'],
};

export interface SeedEntry { id: string; kind: string; position: number; data: EntryData }
export const SEED: SeedEntry[] = [
  { id: 'home', kind: 'home', position: 0, data: home },
  { id: 'settings', kind: 'settings', position: 0, data: settings },
  ...SERVICES.map((s, i) => ({
    id: s.id, kind: 'service', position: i,
    data: { shared: { image: s.image, images: [], ogImage: '', noindex: false }, i18n: tr({ name: s.name, summary: s.summary, body: ['', '', ''], slug: slugs[s.id]!, ...seoBlank }) } as EntryData,
  })),
  ...PRODUCTS.map((p, i) => ({
    id: p.id, kind: 'product', position: i,
    data: {
      shared: { image: p.image, images: [], category: '', featured: true, priceMode: 'contact', price: null, currency: 'VND', ogImage: '', noindex: false },
      i18n: tr({ name: p.name, summary: ['', '', ''], body: ['', '', ''], packaging: ['', '', ''], storage: ['', '', ''], priceUnit: ['', '', ''], slug: slugs[p.id]!, ...seoBlank }),
    } as EntryData,
  })),
];

/** Nguồn tin đang chạy trong scripts/refresh-news.py, chuyển thành cấu hình quản lý được. */
export const SEED_SOURCES: { id: string; name: string; lang: Lang; category: number; query: string }[] = [
  { id: 'google-vi-durian', name: 'Google News: sầu riêng', lang: 'vi', category: 0, query: 'sầu riêng thị trường xuất khẩu' },
  { id: 'google-vi-agri', name: 'Google News: nông sản', lang: 'vi', category: 1, query: 'thị trường nông sản Việt Nam' },
  { id: 'google-en-durian', name: 'Google News: durian', lang: 'en', category: 0, query: 'Vietnam durian market exports' },
  { id: 'google-en-agri', name: 'Google News: agriculture', lang: 'en', category: 1, query: 'Vietnam agricultural commodity market' },
  { id: 'google-zh-durian', name: 'Google News: 榴莲', lang: 'zh-cn', category: 0, query: '越南 榴莲 市场 出口' },
  { id: 'google-zh-agri', name: 'Google News: 农产品', lang: 'zh-cn', category: 1, query: '越南 农产品 市场' },
];
