// Màn hình Quản trị (chỉ Admin): Thông tin quán, Menu, Bàn, Nhân viên, Nhật ký hoạt động, Sao lưu & Hướng dẫn Firebase/In nhiệt
import React, { useEffect, useRef, useState } from 'react';
import {
  Database,
  Download,
  History,
  ImagePlus,
  KeyRound,
  Plus,
  Printer,
  RefreshCw,
  Save,
  AlertTriangle,
  CheckCircle2,
  Plug,
  PlugZap,
  Settings,
  Store,
  Table2,
  Trash2,
  Upload,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { usePOS } from '../store/POSContext';
import { CUSTOM_FIREBASE_KEY, getActiveFirebaseConfig } from '../firebase';
import {
  ROLE_LABELS,
  type MenuItem,
  type PaperWidth,
  type POSBackupData,
  type PrintMode,
  type TableInfo,
  type UserRole,
} from '../types/pos';
import { compressImageFile, formatDateTimeVN, formatVND, makeId, normalizeVietnamese } from '../utils/format';
import { getWebUSBEnvironmentInfo } from '../utils/webusbPrinter';

type AdminTab = 'shop' | 'printer' | 'menu' | 'tables' | 'staff' | 'logs' | 'system';

export const AdminView: React.FC = () => {
  const {
    settings,
    categories,
    menuItems,
    tables,
    staffUsers,
    orders,
    auditLogs,
    saveSettings,
    upsertMenuItem,
    deleteMenuItem,
    toggleOutOfStock,
    upsertCategory,
    upsertTable,
    deleteTable,
    upsertStaffUser,
    toggleStaffActive,
    resetStaffPassword,
    currentUser,
    changeOwnPassword,
    triggerPrint,
    usbPrinterStatus,
    isPrintStation,
    printJobs,
    setPrintStationEnabled,
    connectUsbPrinter,
    disconnectUsbPrinter,
    retryPrintJob,
    clearDonePrintJobs,
    exportBackupJSON,
    importBackupJSON,
    seedSampleBillsForReport,
    clearSampleBills,
    seedDrinksAndTobacco,
    resetDemoData,
    pushToast,
  } = usePOS();

  const webusbEnv = getWebUSBEnvironmentInfo();
  const sampleBillsCount = orders.filter(
    (o) => o.id.startsWith('ord_demo_') || o.code.startsWith('PTDEMO-'),
  ).length;
  const [showConfirmClearSamples, setShowConfirmClearSamples] = useState(false);
  const [clearingSamples, setClearingSamples] = useState(false);

  const [tab, setTab] = useState<AdminTab>('shop');

  // Thông tin quán (tự đồng bộ khi dữ liệu Firestore thay đổi)
  const [shopForm, setShopForm] = useState(settings);
  useEffect(() => {
    setShopForm(settings);
  }, [settings]);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const qrInputRef = useRef<HTMLInputElement>(null);

  // Quản lý menu
  const [menuCatFilter, setMenuCatFilter] = useState('all');
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [variantsText, setVariantsText] = useState('');
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [seedingDrinks, setSeedingDrinks] = useState(false);

  // Quản lý bàn
  const [newTableName, setNewTableName] = useState('');
  const [newTableArea, setNewTableArea] = useState('Trong nhà');

  // Quản lý nhân viên
  const [staffForm, setStaffForm] = useState<{
    id?: string;
    username: string;
    displayName: string;
    role: UserRole;
    newPassword: string;
    newPin: string;
    active: boolean;
  }>({
    username: '',
    displayName: '',
    role: 'waiter',
    newPassword: '',
    newPin: '',
    active: true,
  });

  // Đổi mật khẩu & PIN của chính tài khoản đang đăng nhập (chủ quán tự đổi khi cần)
  const [ownNewPass, setOwnNewPass] = useState('');
  const [ownConfirmPass, setOwnConfirmPass] = useState('');
  const [ownNewPin, setOwnNewPin] = useState('');
  const [savingOwnPass, setSavingOwnPass] = useState(false);

  // Firebase config tùy chỉnh
  const { config: currentFb, isCustom } = getActiveFirebaseConfig();
  const [customFbJson, setCustomFbJson] = useState(() => JSON.stringify(currentFb, null, 2));
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const handleTestKitchenPrint = () => {
    const nowIso = new Date().toISOString();
    const testBatch = {
      id: 'test-kitchen-batch',
      batchNumber: 1,
      type: 'new' as const,
      sentAt: nowIso,
      staffName: currentUser?.displayName || 'Admin',
      items: [
        {
          id: 'tk1',
          menuItemId: 'm1',
          name: 'Lẩu gà lá é (250K)',
          categoryId: 'lau-ga-la-e',
          quantity: 1,
          unitPrice: 250000,
          note: 'Ít cay, thêm lá é',
          done: false,
          cancelled: false,
        },
        {
          id: 'tk2',
          menuItemId: 'm3',
          name: 'Bò tảng tiêu đen',
          categoryId: 'bo-nuong',
          quantity: 1,
          unitPrice: 109000,
          note: 'Nướng tái vừa',
          done: false,
          cancelled: false,
        },
      ],
    };
    triggerPrint({
      kind: 'kitchen_batch',
      isTest: true,
      paperWidthOverride: shopForm.paperWidth,
      settingsOverride: shopForm,
      printedAt: nowIso,
      batch: testBatch,
      order: {
        id: 'test-kitchen-order',
        code: 'BEP-TEST',
        tableId: 'test-table',
        tableName: 'Bàn thử bếp',
        status: 'open',
        guestCount: 4,
        note: 'Ra món nhanh giúp bàn khách',
        staffName: currentUser?.displayName || 'Admin',
        discountType: 'percent',
        discountValue: 0,
        surchargePercent: 0,
        surchargeAmount: 0,
        subtotal: 359000,
        total: 359000,
        createdAt: nowIso,
        payments: [],
        batches: [testBatch],
      },
    });
  };

  const handleTestPrint = () => {
    const nowIso = new Date().toISOString();
    triggerPrint({
      kind: 'provisional',
      isTest: true,
      paperWidthOverride: shopForm.paperWidth,
      settingsOverride: shopForm,
      printedAt: nowIso,
      order: {
        id: 'test-order',
        code: 'TEST-001',
        tableId: 'test-table',
        tableName: 'Bàn thử in',
        status: 'open',
        guestCount: 2,
        note: '',
        staffName: currentUser?.displayName || 'Admin',
        discountType: 'percent',
        discountValue: 0,
        surchargePercent: 0,
        surchargeAmount: 0,
        subtotal: 369000,
        total: 369000,
        createdAt: nowIso,
        payments: [],
        batches: [
          {
            id: 'test-batch',
            batchNumber: 1,
            type: 'new',
            sentAt: nowIso,
            staffName: currentUser?.displayName || 'Admin',
            items: [
              {
                id: 'ti1',
                menuItemId: 'm1',
                name: 'Lẩu gà lá é (250K)',
                categoryId: 'lau-ga-la-e',
                quantity: 1,
                unitPrice: 250000,
                note: '',
                done: false,
                cancelled: false,
              },
              {
                id: 'ti2',
                menuItemId: 'm2',
                name: 'Hàu nướng mọi',
                categoryId: 'menu-hau',
                quantity: 2,
                unitPrice: 5000,
                note: '',
                done: false,
                cancelled: false,
              },
              {
                id: 'ti3',
                menuItemId: 'm3',
                name: 'Bò tảng tiêu đen',
                categoryId: 'bo-nuong',
                quantity: 1,
                unitPrice: 109000,
                note: '',
                done: false,
                cancelled: false,
              },
            ],
          },
        ],
      },
    });
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ownNewPass.trim().length < 4) {
      pushToast('Mật khẩu mới cần tối thiểu 4 ký tự.', 'warning');
      return;
    }
    if (ownNewPass !== ownConfirmPass) {
      pushToast('Xác nhận mật khẩu chưa khớp.', 'warning');
      return;
    }
    setSavingOwnPass(true);
    const res = await changeOwnPassword(ownNewPass.trim(), ownNewPin.trim() || undefined);
    setSavingOwnPass(false);
    if (!res.ok) {
      pushToast(res.error || 'Không thể đổi mật khẩu.', 'danger');
      return;
    }
    setOwnNewPass('');
    setOwnConfirmPass('');
    setOwnNewPin('');
  };

  const handleUploadImage = async (file: File | undefined, cb: (url: string) => void) => {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 420, 0.78);
      cb(compressed);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Lỗi tải ảnh.', 'danger');
    }
  };

  const openNewMenuItem = () => {
    setEditingItem({
      id: makeId('m'),
      name: '',
      categoryId: categories[0]?.id || 'lau-ga-la-e',
      price: 50000,
      outOfStock: false,
      order: menuItems.length + 1,
    });
    setVariantsText('');
  };

  const openEditMenuItem = (m: MenuItem) => {
    setEditingItem({ ...m });
    setVariantsText(
      m.variants ? m.variants.map((v) => `${v.label}:${v.price}`).join(', ') : '',
    );
  };

  const handleSaveMenuItem = async () => {
    if (!editingItem || !editingItem.name.trim()) {
      pushToast('Vui lòng nhập tên món.', 'warning');
      return;
    }
    const parsedVariants = variantsText
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [label, priceStr] = part.split(':');
        return { label: label?.trim() || '', price: Number(priceStr) || 0 };
      })
      .filter((v) => v.label && v.price > 0);
    await upsertMenuItem({
      ...editingItem,
      variants: parsedVariants.length > 0 ? parsedVariants : undefined,
    });
    setEditingItem(null);
  };

  const handleSaveNewCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      pushToast('Vui lòng nhập tên danh mục.', 'warning');
      return;
    }
    if (trimmed.length > 80) {
      pushToast('Tên danh mục tối đa 80 ký tự.', 'warning');
      return;
    }
    const duplicate = categories.some(
      (c) => c.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      pushToast('Tên danh mục đã tồn tại.', 'warning');
      return;
    }
    const baseSlug = normalizeVietnamese(trimmed).replace(/\s+/g, '-').slice(0, 56) || 'danh-muc';
    let slug = baseSlug;
    let suffix = 2;
    const existingIds = new Set(categories.map((c) => c.id));
    while (existingIds.has(slug)) {
      slug = `${baseSlug.slice(0, 50)}-${suffix}`;
      suffix += 1;
    }
    const maxOrder = categories.reduce((max, c) => (c.order > max ? c.order : max), 0);
    setSavingCategory(true);
    try {
      await upsertCategory({ id: slug, name: trimmed, order: maxOrder + 1 });
      pushToast(`Đã thêm danh mục "${trimmed}".`, 'success');
      setNewCategoryName('');
      setShowAddCategory(false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Không thể thêm danh mục.', 'danger');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleSeedDrinksAndTobacco = async () => {
    setSeedingDrinks(true);
    try {
      await seedDrinksAndTobacco();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Không thể nạp danh mục Bia, Nước, Thuốc.', 'danger');
    } finally {
      setSeedingDrinks(false);
    }
  };

  const handleDownloadBackup = () => {
    const data = exportBackupJSON();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PhucThanhPOS_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as POSBackupData;
      const res = await importBackupJSON(parsed);
      if (!res.ok) pushToast(res.error || 'Khôi phục thất bại.', 'danger');
    } catch {
      pushToast('File JSON không hợp lệ.', 'danger');
    }
  };

  const handleSaveCustomFirebase = () => {
    try {
      const parsed = JSON.parse(customFbJson);
      if (!parsed.projectId || !parsed.apiKey) {
        pushToast('Config Firebase thiếu projectId hoặc apiKey.', 'warning');
        return;
      }
      localStorage.setItem(CUSTOM_FIREBASE_KEY, JSON.stringify(parsed));
      pushToast('Đã lưu cấu hình Firebase mới. Đang tải lại...', 'success');
      window.setTimeout(() => window.location.reload(), 900);
    } catch {
      pushToast('Định dạng JSON không hợp lệ.', 'danger');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-10">
      <div className="mb-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">Quản trị hệ thống</h1>
        <p className="text-sm text-stone-600 mt-0.5">Toàn quyền cài đặt quán, thực đơn, bàn, nhân viên và sao lưu</p>
      </div>

      {/* Tabs cuộn ngang */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 mb-5">
        {(
          [
            { k: 'shop', l: 'Thông tin quán', icon: Store },
            { k: 'printer', l: 'Máy in', icon: Printer },
            { k: 'menu', l: 'Menu', icon: UtensilsCrossed },
            { k: 'tables', l: 'Bàn', icon: Table2 },
            { k: 'staff', l: 'Nhân viên', icon: Users },
            { k: 'logs', l: 'Nhật ký', icon: History },
            { k: 'system', l: 'Sao lưu & Firebase', icon: Settings },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.k}
              type="button"
              onClick={() => setTab(t.k)}
              className={`min-h-[42px] px-4 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-2 cursor-pointer ${
                tab === t.k
                  ? 'bg-[#9B1C1C] text-white'
                  : 'bg-white border border-stone-200 text-stone-700 hover:bg-amber-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.l}
            </button>
          );
        })}
      </div>

      {/* TAB 1: THÔNG TIN QUÁN */}
      {tab === 'shop' && (
        <div className="max-w-3xl rounded-2xl bg-white border border-stone-200 p-5 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">Tên quán</label>
              <input
                type="text"
                value={shopForm.name}
                onChange={(e) => setShopForm({ ...shopForm, name: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">Số điện thoại / Hotline</label>
              <input
                type="text"
                value={shopForm.phone}
                onChange={(e) => setShopForm({ ...shopForm, phone: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-600 mb-1">Địa chỉ</label>
            <input
              type="text"
              value={shopForm.address}
              onChange={(e) => setShopForm({ ...shopForm, address: e.target.value })}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-600 mb-1">Slogan</label>
            <input
              type="text"
              value={shopForm.slogan}
              onChange={(e) => setShopForm({ ...shopForm, slogan: e.target.value })}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300"
            />
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">Khổ giấy in nhiệt</label>
              <select
                value={shopForm.paperWidth}
                onChange={(e) => setShopForm({ ...shopForm, paperWidth: e.target.value as PaperWidth })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white"
              >
                <option value="80">Khổ 80mm</option>
                <option value="58">Khổ 58mm</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">Phụ thu mặc định (%)</label>
              <input
                type="number"
                min={0}
                value={shopForm.surchargePercent}
                onChange={(e) => setShopForm({ ...shopForm, surchargePercent: Number(e.target.value) || 0 })}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">Đơn vị tiền tệ</label>
              <input
                type="text"
                value={shopForm.currency}
                onChange={(e) => setShopForm({ ...shopForm, currency: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-600 mb-1">Lời cảm ơn cuối hóa đơn</label>
            <textarea
              rows={2}
              value={shopForm.thankYouNote}
              onChange={(e) => setShopForm({ ...shopForm, thankYouNote: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-stone-300"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            <div className="border border-stone-200 rounded-xl p-3 flex items-center gap-3">
              {shopForm.logoUrl ? (
                <img src={shopForm.logoUrl} alt="Logo" referrerPolicy="no-referrer" className="w-16 h-16 rounded-lg object-cover" />
              ) : (
                <div className="w-16 h-16 rounded-lg bg-stone-100 flex items-center justify-center text-stone-400">
                  <ImagePlus className="w-6 h-6" />
                </div>
              )}
              <div>
                <div className="text-sm font-bold">Logo quán</div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) =>
                    handleUploadImage(e.target.files?.[0], (url) => setShopForm({ ...shopForm, logoUrl: url }))
                  }
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="mt-1 text-xs font-bold text-red-700 hover:underline cursor-pointer"
                >
                  Tải ảnh logo
                </button>
              </div>
            </div>

            <div className="border border-stone-200 rounded-xl p-3 flex items-center gap-3">
              {shopForm.qrCodeUrl ? (
                <img src={shopForm.qrCodeUrl} alt="QR" referrerPolicy="no-referrer" className="w-16 h-16 rounded-lg object-contain bg-white" />
              ) : (
                <div className="w-16 h-16 rounded-lg bg-stone-100 flex items-center justify-center text-stone-400">
                  <ImagePlus className="w-6 h-6" />
                </div>
              )}
              <div>
                <div className="text-sm font-bold">Mã QR chuyển khoản</div>
                <input
                  ref={qrInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) =>
                    handleUploadImage(e.target.files?.[0], (url) => setShopForm({ ...shopForm, qrCodeUrl: url }))
                  }
                />
                <button
                  type="button"
                  onClick={() => qrInputRef.current?.click()}
                  className="mt-1 text-xs font-bold text-red-700 hover:underline cursor-pointer"
                >
                  Tải ảnh QR
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => saveSettings(shopForm)}
              className="min-h-[48px] px-6 rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Lưu thông tin quán
            </button>
            <button
              type="button"
              onClick={handleTestPrint}
              className="min-h-[48px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-red-950 font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              In thử máy in ({shopForm.paperWidth}mm)
            </button>
          </div>
          <p className="text-xs text-stone-500">
            Mẹo: Dùng nút <strong>In thử máy in</strong> để kiểm tra kết nối Bluetooth/Wi-Fi/USB, căn lề chữ và mã QR trước khi mở ca bán.
          </p>
        </div>
      )}

      {/* TAB MỚI: CÀI ĐẶT MÁY IN (LAN 80mm / 58mm & AIRPRINT) */}
      {tab === 'printer' && (
        <div className="max-w-3xl space-y-4">
          <div className="rounded-2xl bg-white border border-stone-200 p-5 space-y-4">
            <div className="flex items-center gap-2 font-extrabold text-lg text-stone-900">
              <Printer className="w-5 h-5 text-[#9B1C1C]" />
              Cài đặt Máy in hóa đơn &amp; Phiếu bếp
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">
                  Chế độ in mặc định
                </label>
                <select
                  value={shopForm.printerMode || 'airprint'}
                  onChange={(e) =>
                    setShopForm({ ...shopForm, printerMode: e.target.value as PrintMode })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white font-semibold"
                >
                  <option value="airprint">AirPrint / Trình duyệt</option>
                  <option value="webusb">WebUSB trực tiếp (iPOS iAP200 + Print Queue)</option>
                  <option value="lan_bridge">App in trung gian LAN (mở rộng sau)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">
                  Khổ giấy nhiệt
                </label>
                <select
                  value={shopForm.paperWidth}
                  onChange={(e) =>
                    setShopForm({ ...shopForm, paperWidth: e.target.value as PaperWidth })
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white font-semibold"
                >
                  <option value="80">Khổ 80mm (Chuẩn máy in LAN)</option>
                  <option value="58">Khổ 58mm (Máy in nhỏ)</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-stone-600 mb-1">
                  Địa chỉ IP máy in (LAN)
                </label>
                <input
                  type="text"
                  value={shopForm.printerIp ?? '192.168.1.11'}
                  onChange={(e) => setShopForm({ ...shopForm, printerIp: e.target.value.trim() })}
                  placeholder="192.168.1.11"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">
                  Cổng (Port)
                </label>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  value={shopForm.printerPort ?? 9100}
                  onChange={(e) =>
                    setShopForm({
                      ...shopForm,
                      printerPort: Number(e.target.value) || 9100,
                    })
                  }
                  placeholder="9100"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 font-mono text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">
                Địa chỉ MAC máy in (ghi chú nhận diện)
              </label>
              <input
                type="text"
                value={shopForm.printerMac ?? '00-47-50-2E-08-D3'}
                onChange={(e) => setShopForm({ ...shopForm, printerMac: e.target.value.trim() })}
                placeholder="00-47-50-2E-08-D3"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 font-mono text-sm"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm font-semibold text-stone-800 cursor-pointer">
              <input
                type="checkbox"
                checked={shopForm.printerAutoCut !== false}
                onChange={(e) => setShopForm({ ...shopForm, printerAutoCut: e.target.checked })}
                className="w-4 h-4 accent-[#9B1C1C]"
              />
              Chừa thêm đoạn giấy cuối bill để máy cắt tự động gọn gàng
            </label>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  saveSettings({
                    ...shopForm,
                    printerIp: shopForm.printerIp?.trim() || '192.168.1.11',
                    printerPort: shopForm.printerPort || 9100,
                    printerMac: shopForm.printerMac?.trim() || '00-47-50-2E-08-D3',
                    printerMode: shopForm.printerMode || 'airprint',
                    printerAutoCut: shopForm.printerAutoCut !== false,
                  })
                }
                className="min-h-[48px] px-6 rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Lưu cài đặt máy in
              </button>
              <button
                type="button"
                onClick={handleTestPrint}
                className="min-h-[48px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-red-950 font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                In thử hóa đơn ({shopForm.paperWidth}mm)
              </button>
              <button
                type="button"
                onClick={handleTestKitchenPrint}
                className="min-h-[48px] px-5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-900 font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                In thử phiếu bếp ({shopForm.paperWidth}mm)
              </button>
            </div>
          </div>

          {/* THẺ WEBUSB & PRINT QUEUE CHO iPOS iAP200 (ANDROID 7.1, RAM 1GB) + iTP86 USB */}
          <div className="rounded-2xl bg-white border border-stone-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-lg text-stone-900">
                <PlugZap className="w-5 h-5 text-[#9B1C1C]" />
                In trực tiếp qua WebUSB (Không cần cài APK)
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${
                  usbPrinterStatus.connected
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-stone-100 text-stone-600 border border-stone-200'
                }`}
              >
                {usbPrinterStatus.connected ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Đã kết nối USB
                  </>
                ) : (
                  <>
                    <Plug className="w-3.5 h-3.5" />
                    Chưa kết nối USB
                  </>
                )}
              </span>
            </div>

            <div className="grid sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-xl bg-stone-50 border border-stone-200 p-2.5">
                <div className="text-stone-500 font-semibold">HTTPS / Bảo mật</div>
                <div className={`font-extrabold mt-0.5 ${webusbEnv.isSecureContext ? 'text-emerald-700' : 'text-red-700'}`}>
                  {webusbEnv.isSecureContext ? 'Đạt chuẩn' : 'Thiếu HTTPS'}
                </div>
              </div>
              <div className="rounded-xl bg-stone-50 border border-stone-200 p-2.5">
                <div className="text-stone-500 font-semibold">navigator.usb</div>
                <div className={`font-extrabold mt-0.5 ${webusbEnv.supported ? 'text-emerald-700' : 'text-red-700'}`}>
                  {webusbEnv.supported ? 'Có hỗ trợ' : 'Không hỗ trợ'}
                </div>
              </div>
              <div className="rounded-xl bg-stone-50 border border-stone-200 p-2.5">
                <div className="text-stone-500 font-semibold">Hệ điều hành</div>
                <div className={`font-extrabold mt-0.5 ${webusbEnv.androidMajor !== null && webusbEnv.androidMajor <= 7 ? 'text-amber-700' : 'text-stone-800'}`}>
                  {webusbEnv.isIOS ? 'iOS / iPadOS' : webusbEnv.isAndroid ? `Android ${webusbEnv.androidVersion || ''}` : 'Máy tính'}
                </div>
              </div>
              <div className="rounded-xl bg-stone-50 border border-stone-200 p-2.5">
                <div className="text-stone-500 font-semibold">Google Chrome</div>
                <div className={`font-extrabold mt-0.5 ${webusbEnv.chromeMajor !== null && webusbEnv.chromeMajor <= 119 ? 'text-amber-700' : 'text-stone-800'}`}>
                  {webusbEnv.chromeVersion ? `v${webusbEnv.chromeMajor}` : 'Không rõ'}
                </div>
              </div>
            </div>

            {webusbEnv.warnings.length > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-950 space-y-1.5 leading-relaxed">
                <div className="font-extrabold flex items-center gap-1.5 text-amber-900">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Cảnh báo tương thích thiết bị hiện tại
                </div>
                {webusbEnv.warnings.map((w, i) => (
                  <p key={i}>• {w}</p>
                ))}
              </div>
            )}

            {usbPrinterStatus.lastError && (
              <div className="rounded-xl bg-red-50 border border-red-300 p-3.5 text-xs text-red-900 leading-relaxed">
                <div className="font-extrabold mb-1">Lỗi WebUSB gần nhất:</div>
                <p>{usbPrinterStatus.lastError}</p>
              </div>
            )}

            {usbPrinterStatus.connected && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-950 space-y-0.5 font-mono">
                <div className="font-sans font-extrabold">Thiết bị đang giữ kết nối:</div>
                <div>{usbPrinterStatus.deviceName}</div>
                <div>
                  Interface #{usbPrinterStatus.interfaceNumber} · Endpoint OUT #{usbPrinterStatus.endpointNumber}
                  {usbPrinterStatus.printing ? ' · Đang in...' : ' · Sẵn sàng'}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={usbPrinterStatus.connecting}
                onClick={() => void connectUsbPrinter()}
                className="min-h-[48px] px-5 rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] disabled:opacity-60 text-white font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <PlugZap className="w-4 h-4" />
                {usbPrinterStatus.connecting
                  ? 'Đang mở hộp thoại USB...'
                  : usbPrinterStatus.connected
                    ? 'Đổi / Kết nối lại máy in USB'
                    : 'Kết nối máy in USB'}
              </button>
              {usbPrinterStatus.connected && (
                <button
                  type="button"
                  onClick={() => void disconnectUsbPrinter()}
                  className="min-h-[48px] px-5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plug className="w-4 h-4" />
                  Ngắt kết nối
                </button>
              )}
            </div>

            <label className="flex items-start gap-2.5 text-sm font-semibold text-stone-800 cursor-pointer pt-1 border-t border-stone-100">
              <input
                type="checkbox"
                checked={isPrintStation}
                onChange={(e) => setPrintStationEnabled(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#9B1C1C]"
              />
              <span>
                Dùng thiết bị này làm <strong>Trạm in tự động (Print Station)</strong>
                <span className="block text-xs font-normal text-stone-500 mt-0.5">
                  Chỉ <strong>BẬT</strong> trên Chrome máy POS iPOS iAP200 (có cắm cáp USB iTP86). Trên iPhone / máy phục vụ hãy để <strong>TẮT</strong> để khi bấm in sẽ gửi lệnh vào Hàng đợi cho máy POS tự in.
                </span>
              </span>
            </label>

            {/* Hàng đợi in trực tiếp (Print Queue) */}
            <div className="pt-2 border-t border-stone-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-extrabold text-sm text-stone-900">
                  Hàng đợi in (Print Queue) — {printJobs.length} lệnh gần nhất
                </div>
                {printJobs.some((j) => j.status === 'done' || j.status === 'error') && (
                  <button
                    type="button"
                    onClick={() => void clearDonePrintJobs()}
                    className="text-xs font-bold text-stone-600 hover:text-[#9B1C1C] cursor-pointer"
                  >
                    Dọn lệnh đã in / lỗi
                  </button>
                )}
              </div>

              {printJobs.length === 0 ? (
                <div className="rounded-xl bg-stone-50 border border-dashed border-stone-200 p-3 text-xs text-stone-500 text-center">
                  Chưa có lệnh in nào trong hàng đợi. Khi chọn chế độ in mặc định là <strong>WebUSB trực tiếp</strong> và bấm in từ iPhone, lệnh sẽ hiện tại đây và tự động in trên máy POS iAP200.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {printJobs.slice(0, 15).map((job) => (
                    <div
                      key={job.id}
                      className="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-stone-900 flex items-center gap-1.5 flex-wrap">
                          <span>{job.order?.tableName || job.order?.code || 'Phiếu in'}</span>
                          <span className="font-semibold text-stone-500">
                            · {job.kind === 'kitchen_batch' ? 'Phiếu bếp' : job.kind === 'provisional' ? 'Tạm tính' : 'Hóa đơn'} ({job.paperWidth || shopForm.paperWidth || '80'}mm)
                          </span>
                          <span className="text-[11px] font-semibold text-stone-500">
                            · từ {job.requestedFrom || 'Thiết bị'}
                          </span>
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {job.requestedBy || 'Nhân viên'} · {job.createdAt ? formatDateTimeVN(job.createdAt) : '—'}
                        </div>
                        {job.errorMessage && (
                          <div className="text-[11px] font-semibold text-red-700 mt-0.5">{job.errorMessage}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                            job.status === 'done'
                              ? 'bg-emerald-100 text-emerald-800'
                              : job.status === 'printing'
                                ? 'bg-blue-100 text-blue-800'
                                : job.status === 'error'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {job.status === 'done'
                            ? 'Đã in'
                            : job.status === 'printing'
                              ? 'Đang in'
                              : job.status === 'error'
                                ? 'Lỗi'
                                : 'Chờ in'}
                        </span>
                        {job.status === 'error' && (
                          <button
                            type="button"
                            onClick={() => void retryPrintJob(job.id)}
                            className="px-2 py-1 rounded-lg bg-white border border-stone-300 text-stone-800 font-bold hover:bg-stone-100 cursor-pointer"
                          >
                            In lại
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 text-xs sm:text-sm text-amber-950 space-y-2 leading-relaxed">
            <div className="font-extrabold text-stone-900">Thông số mạng LAN đang lưu:</div>
            <div className="font-mono text-xs bg-white/80 rounded-xl p-3 border border-amber-200/80 space-y-0.5">
              <div>IP: <strong>{shopForm.printerIp || '192.168.1.11'}</strong> · Port: <strong>{shopForm.printerPort || 9100}</strong></div>
              <div>Netmask: 255.255.255.0 · Gateway: 192.168.1.1</div>
              <div>MAC: {shopForm.printerMac || '00-47-50-2E-08-D3'}</div>
            </div>
            <p>
              <strong>Mẹo in qua AirPrint trên iPhone / iPad:</strong> App đã cấu hình sẵn lề bằng 0 và chữ đậm chuẩn khổ 80mm/58mm. Khi hộp thoại in mở ra, nếu thấy dòng tiêu đề/chân trang thì tắt <em>Headers &amp; Footers</em> và giữ tỷ lệ <em>100%</em>.
            </p>
            <p className="text-amber-900/90">
              <strong>Lưu ý thực tế với máy in LAN cổng 9100:</strong> iPhone/iPad không in trực tiếp tới cổng thô <code>9100</code> bằng Safari nếu máy in không có sẵn chứng chỉ AirPrint. Nếu iPhone không thấy máy in trong danh sách AirPrint, bạn có thể dùng 1 máy tính/hộp chia sẻ AirPrint trong quán hoặc app in trung gian (như RawBT trên Android).
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: QUẢN LÝ MENU */}
      {tab === 'menu' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={menuCatFilter}
              onChange={(e) => setMenuCatFilter(e.target.value)}
              className="min-h-[42px] px-3 rounded-xl bg-white border border-stone-300 text-sm font-semibold"
            >
              <option value="all">Tất cả danh mục ({menuItems.length} món)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap items-center gap-2">
              {currentUser?.role === 'admin' && (
                <button
                  type="button"
                  disabled={seedingDrinks}
                  onClick={() => void handleSeedDrinksAndTobacco()}
                  className="min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-red-950 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {seedingDrinks ? 'Đang nạp...' : 'Nạp Bia, Nước, Thuốc'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setNewCategoryName('');
                  setShowAddCategory(true);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-900 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Thêm danh mục
              </button>
              <button
                type="button"
                onClick={openNewMenuItem}
                className="min-h-[42px] px-4 rounded-xl bg-[#9B1C1C] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Thêm món mới
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-stone-200 divide-y divide-stone-100">
            {menuItems
              .filter((m) => menuCatFilter === 'all' || m.categoryId === menuCatFilter)
              .sort((a, b) => a.order - b.order)
              .map((m) => (
                <div key={m.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {m.imageUrl && (
                      <img src={m.imageUrl} alt={m.name} referrerPolicy="no-referrer" className="w-12 h-12 rounded-lg object-cover" />
                    )}
                    <div className="min-w-0">
                      <div className={`font-bold ${m.outOfStock ? 'line-through text-stone-400' : 'text-stone-900'}`}>
                        {m.name}
                      </div>
                      <div className="text-xs text-stone-500 tabular-nums">
                        {categories.find((c) => c.id === m.categoryId)?.name} ·{' '}
                        {m.isMarketPrice
                          ? 'Thời giá'
                          : m.variants
                            ? m.variants.map((v) => v.label).join('/')
                            : formatVND(m.price, settings.currency)}
                        {m.perPiece ? '/con' : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleOutOfStock(m.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
                        m.outOfStock ? 'bg-red-100 text-red-800' : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {m.outOfStock ? 'Đang hết món' : 'Còn món'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditMenuItem(m)}
                      className="min-h-[36px] px-3 rounded-lg bg-stone-100 hover:bg-amber-100 text-xs font-bold cursor-pointer"
                    >
                      Sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Xóa món "${m.name}"?`)) deleteMenuItem(m.id);
                      }}
                      className="p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>

          {editingItem && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
              <div className="w-full max-w-md rounded-2xl bg-white p-5 space-y-3 max-h-[90vh] overflow-y-auto">
                <h3 className="text-lg font-bold">Chỉnh sửa món ăn</h3>
                <input
                  type="text"
                  value={editingItem.name}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  placeholder="Tên món"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300"
                />
                <select
                  value={editingItem.categoryId}
                  onChange={(e) => setEditingItem({ ...editingItem, categoryId: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={editingItem.price}
                  onChange={(e) => setEditingItem({ ...editingItem, price: Number(e.target.value) || 0 })}
                  placeholder="Giá bán (VNĐ)"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 tabular-nums"
                />
                <input
                  type="text"
                  value={variantsText}
                  onChange={(e) => setVariantsText(e.target.value)}
                  placeholder="Nhiều mức giá (vd: 150K:150000, 200K:200000)"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 text-sm"
                />
                <div className="flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!editingItem.isMarketPrice}
                      onChange={(e) => setEditingItem({ ...editingItem, isMarketPrice: e.target.checked })}
                      className="w-4 h-4 accent-red-700"
                    />
                    Thời giá
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!editingItem.perPiece}
                      onChange={(e) => setEditingItem({ ...editingItem, perPiece: e.target.checked })}
                      className="w-4 h-4 accent-red-700"
                    />
                    Tính theo con
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!editingItem.outOfStock}
                      onChange={(e) => setEditingItem({ ...editingItem, outOfStock: e.target.checked })}
                      className="w-4 h-4 accent-red-700"
                    />
                    Hết món
                  </label>
                </div>
                <label className="block text-xs font-bold text-stone-600">
                  Ảnh món (không bắt buộc)
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      handleUploadImage(e.target.files?.[0], (url) =>
                        setEditingItem({ ...editingItem, imageUrl: url }),
                      )
                    }
                    className="block mt-1 text-xs"
                  />
                </label>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="flex-1 min-h-[44px] rounded-xl bg-stone-100 font-semibold cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveMenuItem}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#9B1C1C] text-white font-bold cursor-pointer"
                  >
                    Lưu món
                  </button>
                </div>
              </div>
            </div>
          )}

          {showAddCategory && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
              <form
                onSubmit={(e) => void handleSaveNewCategory(e)}
                className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-3"
              >
                <h3 className="text-lg font-bold">Thêm danh mục mới</h3>
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">
                    Tên danh mục (tối đa 80 ký tự)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="VD: Trà sữa, Tráng miệng..."
                    autoFocus
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300"
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingCategory}
                    onClick={() => setShowAddCategory(false)}
                    className="flex-1 min-h-[44px] rounded-xl bg-stone-100 font-semibold cursor-pointer disabled:opacity-60"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={savingCategory}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#9B1C1C] text-white font-bold cursor-pointer disabled:opacity-60"
                  >
                    {savingCategory ? 'Đang lưu...' : 'Lưu danh mục'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: QUẢN LÝ BÀN */}
      {tab === 'tables' && (
        <div className="max-w-3xl space-y-4">
          <div className="rounded-2xl bg-white border border-stone-200 p-4 flex flex-wrap gap-2">
            <input
              type="text"
              value={newTableName}
              onChange={(e) => setNewTableName(e.target.value)}
              placeholder="Tên bàn mới (vd: Mang về, Sân ngoài 1)"
              className="flex-1 min-w-[180px] min-h-[44px] px-3.5 rounded-xl border border-stone-300"
            />
            <input
              type="text"
              value={newTableArea}
              onChange={(e) => setNewTableArea(e.target.value)}
              placeholder="Khu vực"
              className="w-40 min-h-[44px] px-3.5 rounded-xl border border-stone-300"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newTableName.trim()) return;
                const t: TableInfo = {
                  id: makeId('ban'),
                  name: newTableName.trim(),
                  area: newTableArea.trim() || 'Trong nhà',
                  order: tables.length + 1,
                  status: 'empty',
                  currentOrderId: null,
                };
                await upsertTable(t);
                setNewTableName('');
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#9B1C1C] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Thêm bàn
            </button>
          </div>

          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {[...tables]
              .sort((a, b) => a.order - b.order)
              .map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl bg-white border border-stone-200 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-stone-900 truncate">{t.name}</div>
                    <div className="text-xs text-stone-500">{t.area}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await deleteTable(t.id);
                      if (!res.ok) pushToast(res.error || 'Không thể xóa.', 'warning');
                    }}
                    className="p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
                    title="Xóa bàn"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB 4: QUẢN LÝ NHÂN VIÊN */}
      {tab === 'staff' && (
        <div className="max-w-4xl space-y-4">
          {currentUser && (
            <form
              onSubmit={handleChangeOwnPassword}
              className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 space-y-3"
            >
              <div className="flex items-center gap-2 font-bold text-stone-900">
                <KeyRound className="w-4 h-4 text-[#9B1C1C]" />
                Đổi mật khẩu &amp; PIN của tôi ({currentUser.username})
              </div>
              <div className="grid sm:grid-cols-4 gap-2.5">
                <input
                  type="password"
                  value={ownNewPass}
                  onChange={(e) => setOwnNewPass(e.target.value)}
                  placeholder="Mật khẩu mới (≥4 ký tự)"
                  className="min-h-[42px] px-3 rounded-xl border border-stone-300 bg-white text-sm"
                />
                <input
                  type="password"
                  value={ownConfirmPass}
                  onChange={(e) => setOwnConfirmPass(e.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  className="min-h-[42px] px-3 rounded-xl border border-stone-300 bg-white text-sm"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={ownNewPin}
                  onChange={(e) => setOwnNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="PIN mới (4-6 số, tùy chọn)"
                  className="min-h-[42px] px-3 rounded-xl border border-stone-300 bg-white text-sm"
                />
                <button
                  type="submit"
                  disabled={savingOwnPass}
                  className="min-h-[42px] rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingOwnPass ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-2xl bg-white border border-stone-200 p-4 grid sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={staffForm.username}
              onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })}
              placeholder="Tên đăng nhập"
              className="min-h-[42px] px-3 rounded-xl border border-stone-300 text-sm"
            />
            <input
              type="text"
              value={staffForm.displayName}
              onChange={(e) => setStaffForm({ ...staffForm, displayName: e.target.value })}
              placeholder="Họ tên nhân viên"
              className="min-h-[42px] px-3 rounded-xl border border-stone-300 text-sm"
            />
            <select
              value={staffForm.role}
              onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as UserRole })}
              className="min-h-[42px] px-3 rounded-xl border border-stone-300 bg-white text-sm"
            >
              <option value="waiter">Phục vụ</option>
              <option value="kitchen">Bếp</option>
              <option value="cashier">Thu ngân</option>
              <option value="admin">Admin</option>
            </select>
            <input
              type="password"
              value={staffForm.newPassword}
              onChange={(e) => setStaffForm({ ...staffForm, newPassword: e.target.value })}
              placeholder="Mật khẩu"
              className="min-h-[42px] px-3 rounded-xl border border-stone-300 text-sm"
            />
            <input
              type="text"
              inputMode="numeric"
              value={staffForm.newPin}
              onChange={(e) => setStaffForm({ ...staffForm, newPin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
              placeholder="PIN nhanh (4-6 số)"
              className="min-h-[42px] px-3 rounded-xl border border-stone-300 text-sm"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await upsertStaffUser(staffForm);
                if (!res.ok) {
                  pushToast(res.error || 'Lỗi tạo nhân viên.', 'warning');
                } else {
                  setStaffForm({ username: '', displayName: '', role: 'waiter', newPassword: '', newPin: '', active: true });
                }
              }}
              className="min-h-[42px] rounded-xl bg-[#9B1C1C] text-white text-sm font-bold cursor-pointer"
            >
              Lưu nhân viên
            </button>
          </div>

          <div className="rounded-2xl bg-white border border-stone-200 divide-y divide-stone-100">
            {staffUsers
              .filter((u) => u.role !== 'password_viewer')
              .map((u) => (
                <div key={u.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-stone-900">
                      {u.displayName}{' '}
                      <span className="text-xs font-mono text-stone-500">({u.username})</span>
                    </div>
                    <div className="text-xs text-stone-600">
                      Vai trò: <strong>{ROLE_LABELS[u.role]}</strong> ·{' '}
                      {u.active ? 'Đang hoạt động' : 'Đã khóa'}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => toggleStaffActive(u.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
                        u.active ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {u.active ? 'Khóa' : 'Mở khóa'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        resetStaffPassword(u.id, '123456');
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-bold cursor-pointer"
                    >
                      Reset MK → 123456
                    </button>
                  </div>
                </div>
              ))}
          </div>
          <p className="text-xs text-stone-500">
            Ghi chú: Hệ thống có sẵn tài khoản khôi phục riêng (chỉ xem mật khẩu, không có quyền chỉnh sửa hay vào bán hàng) để phòng khi quên mật khẩu Admin.
          </p>
        </div>
      )}

      {/* TAB 5: NHẬT KÝ HOẠT ĐỘNG */}
      {tab === 'logs' && (
        <div className="rounded-2xl bg-white border border-stone-200 overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
              <tr>
                <th className="text-left px-4 py-3">Thời gian</th>
                <th className="text-left px-4 py-3">Nhân viên</th>
                <th className="text-left px-4 py-3">Hành động</th>
                <th className="text-left px-4 py-3">Đối tượng</th>
                <th className="text-left px-4 py-3">Cũ → Mới / Lý do</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-stone-500">
                    Chưa có nhật ký hoạt động nào.
                  </td>
                </tr>
              ) : (
                auditLogs.slice(0, 120).map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-stone-500">
                      {formatDateTimeVN(log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap font-semibold">
                      {log.actorName} ({ROLE_LABELS[log.actorRole]})
                    </td>
                    <td className="px-4 py-2.5 font-bold text-[#9B1C1C] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-4 py-2.5">{log.target}</td>
                    <td className="px-4 py-2.5 text-stone-600">
                      {log.oldValue || log.newValue ? `${log.oldValue || '—'} → ${log.newValue || '—'}` : '—'}
                      {log.reason ? ` (${log.reason})` : ''}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 6: SAO LƯU, FIREBASE CONFIG & HƯỚNG DẪN TRIỂN KHAI */}
      {tab === 'system' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white border border-stone-200 p-5 space-y-4">
            <div className="flex items-center gap-2 font-bold text-stone-900">
              <Database className="w-5 h-5 text-red-700" />
              Sao lưu & Khôi phục dữ liệu
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Xuất JSON sao lưu
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept="application/json"
                hidden
                onChange={(e) => handleRestoreBackup(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="min-h-[44px] px-4 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Khôi phục từ JSON
              </button>
              <button
                type="button"
                onClick={seedSampleBillsForReport}
                className="min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-red-950 text-sm font-bold cursor-pointer"
              >
                Tạo bill mẫu (xem thử báo cáo)
              </button>
              {sampleBillsCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowConfirmClearSamples(true)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Xóa {sampleBillsCount} bill mẫu
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Đặt lại toàn bộ dữ liệu demo về mặc định?')) resetDemoData();
                }}
                className="min-h-[44px] px-4 rounded-xl bg-red-50 text-red-700 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Đặt lại mặc định
              </button>
            </div>
            {showConfirmClearSamples && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-red-900">
                  Xóa sạch <strong>{sampleBillsCount} bill mẫu</strong> (mã <code>PTDEMO-...</code>)? Tất cả bill thật của quán được <strong>giữ nguyên</strong>.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowConfirmClearSamples(false)}
                    className="min-h-[38px] px-3.5 rounded-lg bg-white border border-stone-300 text-stone-700 text-xs font-bold cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={clearingSamples}
                    onClick={async () => {
                      setClearingSamples(true);
                      await clearSampleBills();
                      setClearingSamples(false);
                      setShowConfirmClearSamples(false);
                    }}
                    className="min-h-[38px] px-4 rounded-lg bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {clearingSamples ? 'Đang xóa...' : 'Xác nhận xóa bill mẫu'}
                  </button>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-stone-200 space-y-2">
              <div className="text-sm font-bold text-stone-900">
                Cấu hình Firebase {isCustom ? '(Đang dùng config riêng)' : '(Đang dùng config tự động của dự án)'}
              </div>
              <textarea
                rows={7}
                value={customFbJson}
                onChange={(e) => setCustomFbJson(e.target.value)}
                className="w-full p-3 rounded-xl border border-stone-300 font-mono text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleSaveCustomFirebase}
                  className="min-h-[40px] px-4 rounded-xl bg-[#9B1C1C] text-white text-xs font-bold cursor-pointer"
                >
                  Lưu & áp dụng config
                </button>
                {isCustom && (
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.removeItem(CUSTOM_FIREBASE_KEY);
                      window.location.reload();
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-stone-100 text-stone-700 text-xs font-bold cursor-pointer"
                  >
                    Dùng lại config mặc định
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-stone-200 p-5 space-y-3 text-sm text-stone-700 leading-relaxed">
            <h3 className="font-extrabold text-base text-stone-900">Hướng dẫn triển khai nhanh</h3>
            <div>
              <strong>1. Đồng bộ Firebase Realtime:</strong> Dự án đã được gắn sẵn Firebase Firestore. Ở màn hình đăng nhập bấm <em>"Kết nối Firebase Cloud (Google)"</em> để bật đồng bộ <code>onSnapshot</code> giữa điện thoại phục vụ và màn hình bếp. Nếu muốn dùng project Firebase riêng: vào <em>console.firebase.google.com</em> → Tạo project → Bật <strong>Firestore Database</strong> &amp; <strong>Authentication (Google)</strong> → Chép object <code>firebaseConfig</code> dán sang ô bên trái.
            </div>
            <div>
              <strong>2. Đưa lên GitHub &amp; Vercel (giữ dữ liệu vĩnh viễn):</strong> GitHub và Vercel <em>chỉ lưu mã nguồn giao diện</em>, KHÔNG lưu đơn hàng/hóa đơn. Dữ liệu quán được lưu vĩnh viễn trong <strong>Firebase Firestore</strong> (không cần <code>GITHUB_TOKEN</code>). Sau khi deploy lên Vercel, vào <em>Firebase Console → Authentication → Settings → Authorized domains</em> và thêm tên miền Vercel của bạn (vd: <code>phuc-thanh-pos.vercel.app</code>) để nút đăng nhập Google hoạt động. Đồng thời nên định kỳ bấm <strong>Xuất JSON sao lưu</strong> bên trái để dự phòng.
            </div>
            <div>
              <strong>3. Kết nối máy in nhiệt Bluetooth / LAN / AirPrint:</strong> Trên điện thoại/máy tính bảng kết nối sẵn máy in nhiệt 58mm hoặc 80mm qua Bluetooth/Wi-Fi (hoặc app RawBT trên Android / AirPrint trên iPad). Vào tab <em>Thông tin quán</em> chọn đúng khổ giấy 58mm hoặc 80mm và bấm <strong>In thử máy in</strong> để kiểm tra trước khi bán.
            </div>
            <div>
              <strong>4. Thêm vào màn hình chính điện thoại (PWA):</strong> Trên Android Chrome bấm nút <em>Cài app</em> ở thanh trên cùng. Trên iPhone Safari bấm biểu tượng <em>Chia sẻ</em> → <em>Thêm vào MH chính</em>.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
