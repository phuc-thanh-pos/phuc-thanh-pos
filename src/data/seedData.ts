// Dữ liệu thực đơn mẫu nạp sẵn cho quán Lẩu Gà Lá É Phúc Thanh
import type { Category, MenuItem, RestaurantSettings, StaffUser, TableInfo } from '../types/pos';
import { encodeRecoverySecret, hashSecret } from '../utils/format';

export const DEFAULT_SETTINGS: RestaurantSettings = {
  name: 'Lẩu Gà Lá É Phúc Thanh',
  slogan: 'Đậm vị núi rừng — Tươi ngon mỗi ngày',
  address: '209 Nguyễn Thị Búp, Trung Mỹ Tây, TP. Hồ Chí Minh',
  phone: '0778831991',
  logoUrl: '',
  qrCodeUrl: '',
  thankYouNote: 'Cảm ơn Quý khách đã ủng hộ Lẩu Gà Lá É Phúc Thanh! Hẹn gặp lại!',
  paperWidth: '80',
  printerIp: '192.168.1.11',
  printerPort: 9100,
  printerMac: '00-47-50-2E-08-D3',
  printerMode: 'airprint',
  printerAutoCut: true,
  surchargePercent: 0,
  currency: 'đ',
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'lau-ga-la-e', name: 'Lẩu gà lá é', order: 1 },
  { id: 'bo-nuong', name: 'Bò nướng', order: 2 },
  { id: 'heo-nuong', name: 'Heo nướng', order: 3 },
  { id: 'combo-hau', name: 'Combo hàu', order: 4 },
  { id: 'menu-hau', name: 'Menu hàu', order: 5 },
  { id: 'lai-rai', name: 'Lai rai', order: 6 },
  { id: 'mon-chien', name: 'Món chiên', order: 7 },
  { id: 'mi-xao', name: 'Mì xào', order: 8 },
  { id: 'com-chien', name: 'Cơm chiên', order: 9 },
  { id: 'hap-xao', name: 'Hấp xào', order: 10 },
  { id: 'mon-goi', name: 'Món gỏi', order: 11 },
  { id: 'mon-muc', name: 'Món mực', order: 12 },
  { id: 'mon-ech', name: 'Món ếch', order: 13 },
  { id: 'oc-huong', name: 'Ốc hương', order: 14 },
  { id: 'mon-kho', name: 'Món khô', order: 15 },
  { id: 'tom', name: 'Tôm', order: 16 },
  { id: 'bia-ruou', name: 'Bia & Rượu', order: 17 },
  { id: 'nuoc-ngot', name: 'Nước Ngọt', order: 18 },
  { id: 'thuoc-la', name: 'Thuốc Lá', order: 19 },
];

export const DRINKS_TOBACCO_CATEGORY_IDS = ['bia-ruou', 'nuoc-ngot', 'thuoc-la'] as const;

const HOTPOT_VARIANTS = [
  { label: '150K', price: 150000 },
  { label: '200K', price: 200000 },
  { label: '250K', price: 250000 },
  { label: '300K', price: 300000 },
];

export const DEFAULT_MENU_ITEMS: MenuItem[] = [
  // LẨU GÀ LÁ É
  { id: 'm_lau_1', name: 'Lẩu gà lá é', categoryId: 'lau-ga-la-e', price: 150000, variants: HOTPOT_VARIANTS, outOfStock: false, order: 1 },
  { id: 'm_lau_2', name: 'Lẩu gà ớt hiểm', categoryId: 'lau-ga-la-e', price: 150000, variants: HOTPOT_VARIANTS, outOfStock: false, order: 2 },
  { id: 'm_lau_3', name: 'Lẩu gà chanh ớt', categoryId: 'lau-ga-la-e', price: 150000, variants: HOTPOT_VARIANTS, outOfStock: false, order: 3 },
  { id: 'm_lau_4', name: 'Lẩu ếch', categoryId: 'lau-ga-la-e', price: 150000, variants: HOTPOT_VARIANTS, outOfStock: false, order: 4 },
  { id: 'm_lau_5', name: 'Lẩu bò nhúng lá é', categoryId: 'lau-ga-la-e', price: 150000, variants: HOTPOT_VARIANTS, outOfStock: false, order: 5 },
  { id: 'm_lau_6', name: 'Ngọc kê thả lẩu', categoryId: 'lau-ga-la-e', price: 60000, outOfStock: false, order: 6 },
  { id: 'm_lau_7', name: 'Trứng non thả lẩu', categoryId: 'lau-ga-la-e', price: 50000, outOfStock: false, order: 7 },
  { id: 'm_lau_8', name: 'Gà thêm', categoryId: 'lau-ga-la-e', price: 100000, outOfStock: false, order: 8 },
  { id: 'm_lau_9', name: 'Lòng thêm', categoryId: 'lau-ga-la-e', price: 50000, outOfStock: false, order: 9 },

  // BÒ NƯỚNG
  { id: 'm_bo_1', name: 'Bò tảng tiêu đen', categoryId: 'bo-nuong', price: 109000, outOfStock: false, order: 1 },
  { id: 'm_bo_2', name: 'Bò tảng muối ớt', categoryId: 'bo-nuong', price: 109000, outOfStock: false, order: 2 },
  { id: 'm_bo_3', name: 'Bò tảng trứng muối', categoryId: 'bo-nuong', price: 119000, outOfStock: false, order: 3 },
  { id: 'm_bo_4', name: 'Bò tảng phô mai', categoryId: 'bo-nuong', price: 119000, outOfStock: false, order: 4 },
  { id: 'm_bo_5', name: 'Bò cuộn nấm', categoryId: 'bo-nuong', price: 79000, outOfStock: false, order: 5 },
  { id: 'm_bo_6', name: 'Bò nướng sa tế', categoryId: 'bo-nuong', price: 69000, outOfStock: false, order: 6 },
  { id: 'm_bo_7', name: 'Bò nướng mật ong', categoryId: 'bo-nuong', price: 69000, outOfStock: false, order: 7 },

  // HEO NƯỚNG
  { id: 'm_heo_1', name: 'Ba rọi sa tế', categoryId: 'heo-nuong', price: 69000, outOfStock: false, order: 1 },
  { id: 'm_heo_2', name: 'Ba rọi cuộn nấm', categoryId: 'heo-nuong', price: 79000, outOfStock: false, order: 2 },
  { id: 'm_heo_3', name: 'Vú heo sa tế', categoryId: 'heo-nuong', price: 79000, outOfStock: false, order: 3 },
  { id: 'm_heo_4', name: 'Vú heo nướng chao', categoryId: 'heo-nuong', price: 79000, outOfStock: false, order: 4 },
  { id: 'm_heo_5', name: 'Vú heo chiên mắm', categoryId: 'heo-nuong', price: 99000, outOfStock: false, order: 5 },
  { id: 'm_heo_6', name: 'Dòi sụn nướng', categoryId: 'heo-nuong', price: 69000, outOfStock: false, order: 6 },
  { id: 'm_heo_7', name: 'Bao tử cá basa nướng', categoryId: 'heo-nuong', price: 79000, outOfStock: false, order: 7 },
  { id: 'm_heo_8', name: 'Chân gà rút xương', categoryId: 'heo-nuong', price: 69000, outOfStock: false, order: 8 },

  // COMBO HÀU
  {
    id: 'm_combo_hau_1',
    name: 'Combo hàu (12 con / 6 vị)',
    categoryId: 'combo-hau',
    price: 79000,
    comboDetails: [
      'Hàu nướng mọi (2 con)',
      'Hàu mỡ hành (2 con)',
      'Hàu tiêu đen (2 con)',
      'Hàu xí muội (2 con)',
      'Hàu phô mai (2 con)',
      'Hàu trứng muối (2 con)',
    ],
    outOfStock: false,
    order: 1,
  },

  // MENU HÀU
  { id: 'm_hau_1', name: 'Hàu hấp 1kg', categoryId: 'menu-hau', price: 50000, unitLabel: '1kg', outOfStock: false, order: 1 },
  { id: 'm_hau_2', name: 'Hàu nướng mọi', categoryId: 'menu-hau', price: 5000, perPiece: true, unitLabel: 'con', outOfStock: false, order: 2 },
  { id: 'm_hau_3', name: 'Hàu mỡ hành', categoryId: 'menu-hau', price: 6000, perPiece: true, unitLabel: 'con', outOfStock: false, order: 3 },
  { id: 'm_hau_4', name: 'Hàu washabi', categoryId: 'menu-hau', price: 7000, perPiece: true, unitLabel: 'con', outOfStock: false, order: 4 },
  { id: 'm_hau_5', name: 'Hàu sốt thái', categoryId: 'menu-hau', price: 7000, perPiece: true, unitLabel: 'con', outOfStock: false, order: 5 },
  { id: 'm_hau_6', name: 'Hàu xí muội', categoryId: 'menu-hau', price: 7000, perPiece: true, unitLabel: 'con', outOfStock: false, order: 6 },
  { id: 'm_hau_7', name: 'Hàu phô mai', categoryId: 'menu-hau', price: 8000, perPiece: true, unitLabel: 'con', outOfStock: false, order: 7 },
  { id: 'm_hau_8', name: 'Hàu trứng muối', categoryId: 'menu-hau', price: 8000, perPiece: true, unitLabel: 'con', outOfStock: false, order: 8 },
  { id: 'm_hau_9', name: 'Bò hầu sốt phô mai', categoryId: 'menu-hau', price: 159000, outOfStock: false, order: 9 },
  { id: 'm_hau_10', name: 'Cháo hàu', categoryId: 'menu-hau', price: 79000, outOfStock: false, order: 10 },

  // LAI RAI
  { id: 'm_lr_1', name: 'Chân gà sả tắc', categoryId: 'lai-rai', price: 49000, outOfStock: false, order: 1 },
  { id: 'm_lr_2', name: 'Chân gà sốt thái', categoryId: 'lai-rai', price: 49000, outOfStock: false, order: 2 },
  { id: 'm_lr_3', name: 'Khoai tây chiên', categoryId: 'lai-rai', price: 29000, outOfStock: false, order: 3 },
  { id: 'm_lr_4', name: 'Bánh đa Bình Định', categoryId: 'lai-rai', price: 15000, outOfStock: false, order: 4 },

  // MÓN CHIÊN
  { id: 'm_ch_1', name: 'Đậu hủ mắm hành', categoryId: 'mon-chien', price: 49000, outOfStock: false, order: 1 },
  { id: 'm_ch_2', name: 'Đậu hủ sả ớt', categoryId: 'mon-chien', price: 49000, outOfStock: false, order: 2 },
  { id: 'm_ch_3', name: 'Đậu hủ chiên giòn', categoryId: 'mon-chien', price: 39000, outOfStock: false, order: 3 },
  { id: 'm_ch_4', name: 'Dồi sụn chiên', categoryId: 'mon-chien', price: 49000, outOfStock: false, order: 4 },
  { id: 'm_ch_5', name: 'Chả ram tôm đất', categoryId: 'mon-chien', price: 69000, outOfStock: false, order: 5 },
  { id: 'm_ch_6', name: 'Sụn gà chiên mắm', categoryId: 'mon-chien', price: 89000, outOfStock: false, order: 6 },
  { id: 'm_ch_7', name: 'Sụn gà cháy tỏi', categoryId: 'mon-chien', price: 89000, outOfStock: false, order: 7 },
  { id: 'm_ch_8', name: 'Sụn gà bơ cay', categoryId: 'mon-chien', price: 99000, outOfStock: false, order: 8 },
  { id: 'm_ch_9', name: 'Chân gà chiên mắm', categoryId: 'mon-chien', price: 89000, outOfStock: false, order: 9 },
  { id: 'm_ch_10', name: 'Trứng non cháy tỏi', categoryId: 'mon-chien', price: 89000, outOfStock: false, order: 10 },
  { id: 'm_ch_11', name: 'Vú heo chiên mắm (Món chiên)', categoryId: 'mon-chien', price: 89000, outOfStock: false, order: 11 },

  // MÌ XÀO
  { id: 'm_mi_1', name: 'Mì xào bò', categoryId: 'mi-xao', price: 89000, outOfStock: false, order: 1 },
  { id: 'm_mi_2', name: 'Mì xào tôm', categoryId: 'mi-xao', price: 89000, outOfStock: false, order: 2 },
  { id: 'm_mi_3', name: 'Mì xào hải sản', categoryId: 'mi-xao', price: 89000, outOfStock: false, order: 3 },
  { id: 'm_mi_4', name: 'Mì xào rau củ', categoryId: 'mi-xao', price: 69000, outOfStock: false, order: 4 },

  // CƠM CHIÊN
  { id: 'm_com_1', name: 'Cơm chiên muối é', categoryId: 'com-chien', price: 79000, outOfStock: false, order: 1 },
  { id: 'm_com_2', name: 'Cơm chiên tỏi trứng', categoryId: 'com-chien', price: 79000, outOfStock: false, order: 2 },
  { id: 'm_com_3', name: 'Cơm chiên hải sản', categoryId: 'com-chien', price: 89000, outOfStock: false, order: 3 },

  // HẤP XÀO
  { id: 'm_hx_1', name: 'Bắp bò hấp tía tô', categoryId: 'hap-xao', price: 129000, outOfStock: false, order: 1 },
  { id: 'm_hx_2', name: 'Rau củ kho quẹt', categoryId: 'hap-xao', price: 79000, outOfStock: false, order: 2 },
  { id: 'm_hx_3', name: 'Bao tử xào cải chua', categoryId: 'hap-xao', price: 89000, outOfStock: false, order: 3 },
  { id: 'm_hx_4', name: 'Đậu bắp xào tỏi', categoryId: 'hap-xao', price: 49000, outOfStock: false, order: 4 },
  { id: 'm_hx_5', name: 'Bò né khổ qua', categoryId: 'hap-xao', price: 129000, outOfStock: false, order: 5 },
  { id: 'm_hx_6', name: 'Khổ qua xào trứng', categoryId: 'hap-xao', price: 69000, outOfStock: false, order: 6 },
  { id: 'm_hx_7', name: 'Khổ qua chà bông', categoryId: 'hap-xao', price: 79000, outOfStock: false, order: 7 },

  // MÓN GỎI
  { id: 'm_goi_1', name: 'Gỏi sứa', categoryId: 'mon-goi', price: 89000, outOfStock: false, order: 1 },
  { id: 'm_goi_2', name: 'Gỏi bò tái chanh', categoryId: 'mon-goi', price: 129000, outOfStock: false, order: 2 },
  { id: 'm_goi_3', name: 'Gỏi cà bò', categoryId: 'mon-goi', price: 99000, outOfStock: false, order: 3 },
  { id: 'm_goi_4', name: 'Gỏi bò bóp thấu', categoryId: 'mon-goi', price: 89000, outOfStock: false, order: 4 },
  { id: 'm_goi_5', name: 'Gỏi bò khoai môn', categoryId: 'mon-goi', price: 99000, outOfStock: false, order: 5 },
  { id: 'm_goi_6', name: 'Gỏi tôm khoai môn', categoryId: 'mon-goi', price: 99000, outOfStock: false, order: 6 },
  { id: 'm_goi_7', name: 'Sứa ngâm mắm nhĩ', categoryId: 'mon-goi', price: 89000, outOfStock: false, order: 7 },
  { id: 'm_goi_8', name: 'Gỏi xoài cá lóc', categoryId: 'mon-goi', price: 99000, outOfStock: false, order: 8 },
  { id: 'm_goi_9', name: 'Gỏi cá sặc bổi', categoryId: 'mon-goi', price: 109000, outOfStock: false, order: 9 },

  // MÓN MỰC
  { id: 'm_muc_1', name: 'Mực trứng nhúng lá é', categoryId: 'mon-muc', price: 189000, outOfStock: false, order: 1 },
  { id: 'm_muc_2', name: 'Mực trứng thêm', categoryId: 'mon-muc', price: 150000, outOfStock: false, order: 2 },
  { id: 'm_muc_3', name: 'Mực trứng hấp gừng', categoryId: 'mon-muc', price: 169000, outOfStock: false, order: 3 },
  { id: 'm_muc_4', name: 'Mực trứng nướng', categoryId: 'mon-muc', price: 169000, outOfStock: false, order: 4 },

  // MÓN ẾCH
  { id: 'm_ech_1', name: 'Ếch nướng', categoryId: 'mon-ech', price: 109000, outOfStock: false, order: 1 },
  { id: 'm_ech_2', name: 'Ếch chiên nước mắm', categoryId: 'mon-ech', price: 109000, outOfStock: false, order: 2 },
  { id: 'm_ech_3', name: 'Ếch chiên giòn', categoryId: 'mon-ech', price: 109000, outOfStock: false, order: 3 },

  // ỐC HƯƠNG
  { id: 'm_oc_1', name: 'Ốc hương bơ tỏi', categoryId: 'oc-huong', price: 79000, outOfStock: false, order: 1 },
  { id: 'm_oc_2', name: 'Ốc hương trứng muối', categoryId: 'oc-huong', price: 89000, outOfStock: false, order: 2 },
  { id: 'm_oc_3', name: 'Ốc hương hấp sả', categoryId: 'oc-huong', price: 79000, outOfStock: false, order: 3 },
  { id: 'm_oc_4', name: 'Ốc hương rang muối', categoryId: 'oc-huong', price: 79000, outOfStock: false, order: 4 },

  // MÓN KHÔ
  { id: 'm_kho_1', name: 'Khô mực nướng', categoryId: 'mon-kho', price: 0, isMarketPrice: true, outOfStock: false, order: 1 },
  { id: 'm_kho_2', name: 'Tôm dẻo 1 nắng', categoryId: 'mon-kho', price: 0, isMarketPrice: true, outOfStock: false, order: 2 },
  { id: 'm_kho_3', name: 'Khô cá lóc chiên', categoryId: 'mon-kho', price: 89000, outOfStock: false, order: 3 },
  { id: 'm_kho_4', name: 'Khô cá sặc chiên', categoryId: 'mon-kho', price: 99000, outOfStock: false, order: 4 },

  // TÔM
  { id: 'm_tom_1', name: 'Tôm sống mù tạt', categoryId: 'tom', price: 129000, outOfStock: false, order: 1 },
  { id: 'm_tom_2', name: 'Tôm sống sốt thái', categoryId: 'tom', price: 129000, outOfStock: false, order: 2 },
  { id: 'm_tom_3', name: 'Tôm sốt bơ tỏi', categoryId: 'tom', price: 139000, outOfStock: false, order: 3 },
  { id: 'm_tom_4', name: 'Tôm nướng', categoryId: 'tom', price: 89000, outOfStock: false, order: 4 },
  { id: 'm_tom_5', name: 'Tôm hấp bia', categoryId: 'tom', price: 139000, outOfStock: false, order: 5 },
  { id: 'm_tom_6', name: 'Tôm hấp sả', categoryId: 'tom', price: 129000, outOfStock: false, order: 6 },

  // BIA & RƯỢU
  { id: 'm_bia_1', name: 'Bia Sài Gòn', categoryId: 'bia-ruou', price: 16000, unitLabel: 'lon', outOfStock: false, order: 1 },
  { id: 'm_bia_2', name: 'Bia Tiger nâu', categoryId: 'bia-ruou', price: 20000, unitLabel: 'lon', outOfStock: false, order: 2 },
  { id: 'm_bia_3', name: 'Bia Tiger bạc', categoryId: 'bia-ruou', price: 23000, unitLabel: 'lon', outOfStock: false, order: 3 },
  { id: 'm_bia_4', name: 'Bia Tiger bạc lùn', categoryId: 'bia-ruou', price: 18000, unitLabel: 'lon', outOfStock: false, order: 4 },
  { id: 'm_bia_5', name: 'Bia Heineken bạc', categoryId: 'bia-ruou', price: 25000, unitLabel: 'lon', outOfStock: false, order: 5 },
  { id: 'm_bia_6', name: 'Bia Heineken bạc lùn', categoryId: 'bia-ruou', price: 21000, unitLabel: 'lon', outOfStock: false, order: 6 },
  { id: 'm_bia_7', name: 'Rượu mơ (250ml)', categoryId: 'bia-ruou', price: 49000, outOfStock: false, order: 7 },
  { id: 'm_bia_8', name: 'Rượu gạo nhà nấu (500ml)', categoryId: 'bia-ruou', price: 30000, outOfStock: false, order: 8 },
  { id: 'm_bia_9', name: 'Bia hơi Hà Nội ken 1lit', categoryId: 'bia-ruou', price: 60000, outOfStock: false, order: 9 },

  // NƯỚC NGỌT
  { id: 'm_nuoc_1', name: 'Nước suối', categoryId: 'nuoc-ngot', price: 10000, outOfStock: false, order: 1 },
  { id: 'm_nuoc_2', name: 'Coca', categoryId: 'nuoc-ngot', price: 15000, outOfStock: false, order: 2 },
  { id: 'm_nuoc_3', name: 'Pepsi', categoryId: 'nuoc-ngot', price: 15000, outOfStock: false, order: 3 },
  { id: 'm_nuoc_4', name: '7up', categoryId: 'nuoc-ngot', price: 15000, outOfStock: false, order: 4 },
  { id: 'm_nuoc_5', name: 'Sting', categoryId: 'nuoc-ngot', price: 15000, outOfStock: false, order: 5 },

  // THUỐC LÁ
  { id: 'm_thuoc_1', name: 'Ba số Việt', categoryId: 'thuoc-la', price: 42000, outOfStock: false, order: 1 },
  { id: 'm_thuoc_2', name: 'Sài Gòn bạc', categoryId: 'thuoc-la', price: 22000, outOfStock: false, order: 2 },
  { id: 'm_thuoc_3', name: 'Mèo mi', categoryId: 'thuoc-la', price: 24000, outOfStock: false, order: 3 },
  { id: 'm_thuoc_4', name: 'Mèo đỏ', categoryId: 'thuoc-la', price: 30000, outOfStock: false, order: 4 },
];

export const DEFAULT_TABLES: TableInfo[] = Array.from({ length: 20 }, (_, i) => ({
  id: `ban_${i + 1}`,
  name: `Bàn ${i + 1}`,
  area: i < 12 ? 'Trong nhà' : 'Sân ngoài',
  order: i + 1,
  status: 'empty',
  currentOrderId: null,
}));

export const PASSWORD_VIEWER_ID = 'u_botnguyen';

export async function createPasswordViewerUser(): Promise<StaffUser> {
  const now = new Date().toISOString();
  return {
    id: PASSWORD_VIEWER_ID,
    username: 'botnguyen',
    displayName: 'Khôi phục mật khẩu (Chỉ xem)',
    role: 'password_viewer',
    passwordHash: await hashSecret('botnguyen'),
    recoveryPasswordEnc: encodeRecoverySecret('botnguyen'),
    active: true,
    mustChangePassword: false,
    createdAt: now,
  };
}

export async function createDefaultStaffUsers(): Promise<StaffUser[]> {
  const now = new Date().toISOString();
  return [
    {
      id: 'u_admin',
      username: 'admin',
      displayName: 'Chủ quán (Admin)',
      role: 'admin',
      passwordHash: await hashSecret('123456'),
      pinHash: await hashSecret('123456'),
      recoveryPasswordEnc: encodeRecoverySecret('123456'),
      recoveryPinEnc: encodeRecoverySecret('123456'),
      active: true,
      mustChangePassword: false,
      createdAt: now,
    },
    {
      id: 'u_thungan',
      username: 'thungan',
      displayName: 'Thu ngân ca tối',
      role: 'cashier',
      passwordHash: await hashSecret('3333'),
      pinHash: await hashSecret('3333'),
      recoveryPasswordEnc: encodeRecoverySecret('3333'),
      recoveryPinEnc: encodeRecoverySecret('3333'),
      active: true,
      mustChangePassword: false,
      createdAt: now,
    },
    {
      id: 'u_phucvu',
      username: 'phucvu',
      displayName: 'Nhân viên phục vụ',
      role: 'waiter',
      passwordHash: await hashSecret('1111'),
      pinHash: await hashSecret('1111'),
      recoveryPasswordEnc: encodeRecoverySecret('1111'),
      recoveryPinEnc: encodeRecoverySecret('1111'),
      active: true,
      mustChangePassword: false,
      createdAt: now,
    },
    {
      id: 'u_bep',
      username: 'bep',
      displayName: 'Bếp chính',
      role: 'kitchen',
      passwordHash: await hashSecret('2222'),
      pinHash: await hashSecret('2222'),
      recoveryPasswordEnc: encodeRecoverySecret('2222'),
      recoveryPinEnc: encodeRecoverySecret('2222'),
      active: true,
      mustChangePassword: false,
      createdAt: now,
    },
    await createPasswordViewerUser(),
  ];
}

// Đảm bảo dữ liệu cũ (localStorage / Firestore) luôn có tài khoản chỉ-xem botnguyen
// và tự bổ sung recovery field cho các tài khoản còn dùng mật khẩu mặc định
export async function ensureStaffUsersWithRecovery(
  users: StaffUser[],
): Promise<{ users: StaffUser[]; changed: boolean }> {
  const knownSecrets = ['123456', '3333', '1111', '2222', 'botnguyen'];
  const hashMap = new Map<string, string>();
  for (const s of knownSecrets) {
    hashMap.set(await hashSecret(s), s);
  }

  let changed = false;
  const nextUsers = users.map((u) => {
    let updated = u;
    if (!u.recoveryPasswordEnc) {
      const matched = hashMap.get(u.passwordHash);
      if (matched) {
        updated = { ...updated, recoveryPasswordEnc: encodeRecoverySecret(matched) };
        changed = true;
      }
    }
    if (u.pinHash && !u.recoveryPinEnc) {
      const matchedPin = hashMap.get(u.pinHash);
      if (matchedPin) {
        updated = { ...updated, recoveryPinEnc: encodeRecoverySecret(matchedPin) };
        changed = true;
      }
    }
    return updated;
  });

  const hasAdmin = nextUsers.some(
    (u) => u.id === 'u_admin' || u.username.toLowerCase() === 'admin',
  );
  if (!hasAdmin) {
    const now = new Date().toISOString();
    nextUsers.unshift({
      id: 'u_admin',
      username: 'admin',
      displayName: 'Chủ quán (Admin)',
      role: 'admin',
      passwordHash: await hashSecret('123456'),
      pinHash: await hashSecret('123456'),
      recoveryPasswordEnc: encodeRecoverySecret('123456'),
      recoveryPinEnc: encodeRecoverySecret('123456'),
      active: true,
      mustChangePassword: false,
      createdAt: now,
    });
    changed = true;
  }

  const hasViewer = nextUsers.some(
    (u) => u.id === PASSWORD_VIEWER_ID || u.username.toLowerCase() === 'botnguyen',
  );
  if (!hasViewer) {
    nextUsers.push(await createPasswordViewerUser());
    changed = true;
  }

  return { users: nextUsers, changed };
}
