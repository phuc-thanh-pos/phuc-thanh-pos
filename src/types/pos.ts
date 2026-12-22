// Các kiểu dữ liệu chính của hệ thống Phúc Thanh POS

export type UserRole = 'admin' | 'cashier' | 'waiter' | 'kitchen' | 'password_viewer';

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  cashier: 'Thu ngân',
  waiter: 'Phục vụ',
  kitchen: 'Bếp',
  password_viewer: 'Xem mật khẩu',
};

export type PaperWidth = '58' | '80';
export type PrintMode = 'airprint' | 'webusb' | 'lan_bridge';

export interface RestaurantSettings {
  name: string;
  slogan: string;
  address: string;
  phone: string;
  logoUrl?: string;
  qrCodeUrl?: string;
  thankYouNote: string;
  paperWidth: PaperWidth;
  printerIp?: string;
  printerPort?: number;
  printerMac?: string;
  printerMode?: PrintMode;
  printerAutoCut?: boolean;
  surchargePercent: number;
  currency: string;
  updatedAt: string;
}

export interface StaffUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  passwordHash: string;
  pinHash?: string;
  recoveryPasswordEnc?: string;
  recoveryPinEnc?: string;
  active: boolean;
  mustChangePassword?: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  order: number;
}

export interface MenuPriceVariant {
  label: string;
  price: number;
}

export interface MenuItem {
  id: string;
  name: string;
  categoryId: string;
  price: number;
  variants?: MenuPriceVariant[];
  isMarketPrice?: boolean;
  perPiece?: boolean;
  unitLabel?: string;
  comboDetails?: string[];
  outOfStock: boolean;
  imageUrl?: string;
  order: number;
}

export type TableStatus = 'empty' | 'serving' | 'waiting_kitchen' | 'provisional_printed';

export interface TableInfo {
  id: string;
  name: string;
  area?: string;
  order: number;
  status: TableStatus;
  currentOrderId?: string | null;
}

export interface OrderItem {
  id: string;
  menuItemId?: string;
  name: string;
  categoryId?: string;
  variantLabel?: string;
  quantity: number;
  unitPrice: number;
  note?: string;
  comboDetails?: string[];
  isCustom?: boolean;
  done: boolean;
  doneAt?: string;
  cancelled?: boolean;
  cancelReason?: string;
  edited?: boolean;
  editReason?: string;
}

export type BatchType = 'new' | 'add_on' | 'edited';

export interface OrderBatch {
  id: string;
  batchNumber: number;
  sentAt: string;
  staffName: string;
  type: BatchType;
  items: OrderItem[];
}

export type PaymentMethod = 'cash' | 'transfer' | 'card';

export interface PaymentEntry {
  method: PaymentMethod;
  amount: number;
  received?: number;
  change?: number;
}

export type OrderStatus = 'open' | 'paid' | 'cancelled';

export interface Order {
  id: string;
  code: string;
  tableId: string;
  tableName: string;
  staffName: string;
  createdAt: string;
  closedAt?: string;
  guestCount?: number;
  note?: string;
  status: OrderStatus;
  provisionalPrintedAt?: string;
  batches: OrderBatch[];
  discountType: 'percent' | 'amount';
  discountValue: number;
  surchargePercent: number;
  surchargeAmount: number;
  subtotal: number;
  total: number;
  payments: PaymentEntry[];
  cancelledItemsCount?: number;
}

export interface CartItem {
  key: string;
  menuItemId?: string;
  name: string;
  categoryId?: string;
  variantLabel?: string;
  quantity: number;
  unitPrice: number;
  note?: string;
  comboDetails?: string[];
  isCustom?: boolean;
  perPiece?: boolean;
  unitLabel?: string;
}

export type KitchenAlertType = 'new_order' | 'add_on' | 'edit_item' | 'cancel_item';

export interface KitchenAlert {
  id: string;
  type: KitchenAlertType;
  tableId: string;
  tableName: string;
  orderId?: string;
  message: string;
  reason?: string;
  staffName: string;
  createdAt: string;
  acknowledged: boolean;
}

export interface AuditLog {
  id: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  target: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
  createdAt: string;
}

export interface ShiftClose {
  id: string;
  dateKey: string;
  staffName: string;
  billCount: number;
  totalRevenue: number;
  cashTotal: number;
  transferTotal: number;
  cardTotal: number;
  note?: string;
  createdAt: string;
}

export type SyncMode = 'demo' | 'firebase';

export type AppScreen =
  | 'tables'
  | 'order'
  | 'kitchen'
  | 'history'
  | 'reports'
  | 'admin';

export interface PrintPayload {
  kind: 'provisional' | 'receipt' | 'kitchen_batch';
  order: Order;
  batch?: OrderBatch;
  printedAt: string;
  paperWidthOverride?: PaperWidth;
  settingsOverride?: Partial<RestaurantSettings>;
  isTest?: boolean;
}

export type PrintJobStatus = 'pending' | 'printing' | 'done' | 'error';

export interface PrintJob {
  id: string;
  kind: 'provisional' | 'receipt' | 'kitchen_batch';
  order: Order;
  batch?: OrderBatch;
  paperWidth: PaperWidth;
  printedAt: string;
  requestedBy: string;
  requestedFrom: string;
  isTest?: boolean;
  status: PrintJobStatus;
  errorMessage?: string;
  claimedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface USBPrinterStatus {
  connected: boolean;
  connecting: boolean;
  printing: boolean;
  deviceName?: string;
  vendorId?: number;
  productId?: number;
  interfaceNumber?: number;
  endpointNumber?: number;
  lastError?: string;
  lastConnectedAt?: string;
}

export interface POSBackupData {
  version: string;
  exportedAt: string;
  settings: RestaurantSettings;
  staffUsers: StaffUser[];
  categories: Category[];
  menuItems: MenuItem[];
  tables: TableInfo[];
  orders: Order[];
  auditLogs: AuditLog[];
  shiftCloses: ShiftClose[];
}
