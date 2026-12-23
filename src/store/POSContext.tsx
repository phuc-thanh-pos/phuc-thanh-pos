// Quản lý toàn bộ trạng thái Phúc Thanh POS: hỗ trợ đồng bộ realtime Firestore onSnapshot và chế độ Demo localStorage
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  deleteDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType, testConnection } from '../firebase';
import type {
  AuditLog,
  CartItem,
  Category,
  KitchenAlert,
  MenuItem,
  Order,
  OrderBatch,
  OrderItem,
  POSBackupData,
  PaymentEntry,
  PrintJob,
  PrintPayload,
  RestaurantSettings,
  USBPrinterStatus,
  ShiftClose,
  StaffUser,
  SyncMode,
  TableInfo,
  TableStatus,
  UserRole,
} from '../types/pos';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_MENU_ITEMS,
  DEFAULT_SETTINGS,
  DEFAULT_TABLES,
  DRINKS_TOBACCO_CATEGORY_IDS,
  createDefaultStaffUsers,
  ensureStaffUsersWithRecovery,
} from '../data/seedData';
import {
  calculateOrderTotals,
  encodeRecoverySecret,
  getDateKeyVN,
  hashSecret,
  makeId,
  makeOrderCode,
} from '../utils/format';
import { playAddOnSound, playAlertSound, playDoneSound, playNewOrderSound } from '../utils/sound';
import {
  autoReconnectUSBPrinter,
  clearSavedUSBDeviceMeta,
  closeUSBPrinter,
  describeUSBError,
  detectDeviceLabel,
  getLocalStationEnabled,
  getLocalStationId,
  getWebUSBEnvironmentInfo,
  printPayloadViaWebUSB,
  requestUSBPrinter,
  setLocalStationEnabled,
  type ClaimedUSBHandle,
  type WebUSBNavigator,
} from '../utils/webusbPrinter';

const STORAGE_KEY = 'phucthanh_pos_state_v1';
const SESSION_USER_KEY = 'phucthanh_pos_staff_session_v1';
const SOUND_KEY = 'phucthanh_pos_sound_enabled';
const WORKSPACE_ID = 'phuc_thanh_pos';

interface PersistedState {
  settings: RestaurantSettings;
  staffUsers: StaffUser[];
  categories: Category[];
  menuItems: MenuItem[];
  tables: TableInfo[];
  orders: Order[];
  kitchenAlerts: KitchenAlert[];
  auditLogs: AuditLog[];
  shiftCloses: ShiftClose[];
}

export interface ToastNotice {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
  message: string;
}

interface POSContextValue {
  ready: boolean;
  syncMode: SyncMode;
  firebaseUser: FirebaseUser | null;
  isOnline: boolean;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;

  // Dữ liệu chính
  settings: RestaurantSettings;
  staffUsers: StaffUser[];
  categories: Category[];
  menuItems: MenuItem[];
  tables: TableInfo[];
  orders: Order[];
  kitchenAlerts: KitchenAlert[];
  auditLogs: AuditLog[];
  shiftCloses: ShiftClose[];

  // Phiên nhân viên nội bộ
  currentUser: StaffUser | null;
  loginWithPassword: (username: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  changeOwnPassword: (newPassword: string, newPin?: string) => Promise<{ ok: boolean; error?: string }>;
  resetAdminToDefault: () => Promise<{ ok: boolean; error?: string }>;
  logoutStaff: () => void;

  // Kết nối Firebase Cloud
  cloudAnonDisabled: boolean;
  retryAutoCloudSync: () => Promise<{ ok: boolean; error?: string }>;
  connectFirebaseGoogle: () => Promise<{ ok: boolean; error?: string }>;
  disconnectFirebase: () => Promise<void>;

  // Thông báo nhanh & in ấn
  toasts: ToastNotice[];
  pushToast: (message: string, tone?: ToastNotice['tone']) => void;
  dismissToast: (id: string) => void;
  printPayload: PrintPayload | null;
  triggerPrint: (payload: PrintPayload) => void;
  clearPrintPayload: () => void;
  // WebUSB & Print Queue (iPOS iAP200 + iTP86)
  usbPrinterStatus: USBPrinterStatus;
  isPrintStation: boolean;
  printJobs: PrintJob[];
  setPrintStationEnabled: (enabled: boolean) => void;
  connectUsbPrinter: () => Promise<{ ok: boolean; error?: string }>;
  disconnectUsbPrinter: () => Promise<void>;
  enqueuePrintJob: (payload: PrintPayload) => Promise<PrintJob | null>;
  retryPrintJob: (jobId: string) => Promise<void>;
  clearDonePrintJobs: () => Promise<void>;

  // Nghiệp vụ bàn & gọi món
  sendOrderBatch: (
    tableId: string,
    cartItems: CartItem[],
    meta?: { guestCount?: number; note?: string },
  ) => Promise<Order | null>;
  addCustomItemToOrder: (
    orderId: string,
    name: string,
    quantity: number,
    unitPrice: number,
    note?: string,
  ) => Promise<void>;
  toggleItemDone: (orderId: string, batchId: string, itemId: string) => Promise<void>;
  editSentItem: (
    orderId: string,
    batchId: string,
    itemId: string,
    updates: { name: string; quantity: number; unitPrice: number; note?: string },
    reason: string,
  ) => Promise<void>;
  cancelSentItem: (orderId: string, batchId: string, itemId: string, reason: string) => Promise<void>;
  updateOrderMeta: (
    orderId: string,
    updates: {
      guestCount?: number;
      note?: string;
      discountType?: 'percent' | 'amount';
      discountValue?: number;
      surchargePercent?: number;
      createdAt?: string;
    },
    reason?: string,
  ) => Promise<void>;
  markProvisionalPrinted: (orderId: string) => Promise<Order | null>;
  completePayment: (orderId: string, payments: PaymentEntry[]) => Promise<Order | null>;
  cancelOrder: (orderId: string, reason: string) => Promise<void>;
  reopenPaidOrder: (orderId: string, reason: string) => Promise<void>;
  deleteOrder: (orderId: string) => Promise<{ ok: boolean; error?: string }>;
  transferTable: (fromTableId: string, toTableId: string) => Promise<{ ok: boolean; error?: string }>;
  mergeTables: (sourceTableId: string, targetTableId: string) => Promise<{ ok: boolean; error?: string }>;
  splitItemsToTable: (
    sourceOrderId: string,
    targetTableId: string,
    selectedItemIds: string[],
  ) => Promise<{ ok: boolean; error?: string }>;

  // Cảnh báo bếp
  acknowledgeAlert: (alertId: string) => Promise<void>;
  acknowledgeAllAlerts: () => Promise<void>;

  // Quản trị
  saveSettings: (updates: Partial<RestaurantSettings>) => Promise<void>;
  upsertMenuItem: (item: MenuItem) => Promise<void>;
  deleteMenuItem: (itemId: string) => Promise<void>;
  toggleOutOfStock: (itemId: string) => Promise<void>;
  upsertCategory: (cat: Category) => Promise<void>;
  deleteCategory: (categoryId: string) => Promise<void>;
  upsertTable: (table: TableInfo) => Promise<void>;
  deleteTable: (tableId: string) => Promise<{ ok: boolean; error?: string }>;
  upsertStaffUser: (
    payload: {
      id?: string;
      username: string;
      displayName: string;
      role: UserRole;
      active: boolean;
      newPassword?: string;
      newPin?: string;
    },
  ) => Promise<{ ok: boolean; error?: string }>;
  toggleStaffActive: (userId: string) => Promise<void>;
  resetStaffPassword: (userId: string, newPassword: string) => Promise<void>;
  saveShiftClose: (data: Omit<ShiftClose, 'id' | 'createdAt' | 'staffName'>) => Promise<void>;
  exportBackupJSON: () => POSBackupData;
  importBackupJSON: (data: POSBackupData) => Promise<{ ok: boolean; error?: string }>;
  seedSampleBillsForReport: () => Promise<void>;
  clearSampleBills: () => Promise<number>;
  seedDrinksAndTobacco: () => Promise<{ addedCategories: number; addedItems: number }>;
  resetDemoData: () => Promise<void>;
}

const POSContext = createContext<POSContextValue | null>(null);

function deriveTableStatus(order: Order | undefined): TableStatus {
  if (!order || order.status !== 'open') return 'empty';
  const hasPending = order.batches.some((b) => b.items.some((it) => !it.cancelled && !it.done));
  if (hasPending) return 'waiting_kitchen';
  if (order.provisionalPrintedAt) return 'provisional_printed';
  return 'serving';
}

function loadLocalState(): PersistedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedState;
    if (!parsed || !Array.isArray(parsed.menuItems) || !Array.isArray(parsed.tables)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveLocalState(state: PersistedState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Không thể lưu dữ liệu localStorage:', err);
  }
}

function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export const POSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [syncMode, setSyncMode] = useState<SyncMode>('demo');
  const [cloudAnonDisabled, setCloudAnonDisabled] = useState(false);
  const skipAutoAnonRef = useRef(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SOUND_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  const [settings, setSettings] = useState<RestaurantSettings>(DEFAULT_SETTINGS);
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(DEFAULT_MENU_ITEMS);
  const [tables, setTables] = useState<TableInfo[]>(DEFAULT_TABLES);
  const [orders, setOrders] = useState<Order[]>([]);
  const [kitchenAlerts, setKitchenAlerts] = useState<KitchenAlert[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [shiftCloses, setShiftCloses] = useState<ShiftClose[]>([]);

  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SESSION_USER_KEY);
    } catch {
      return null;
    }
  });

  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [printPayload, setPrintPayload] = useState<PrintPayload | null>(null);
  const [printJobs, setPrintJobs] = useState<PrintJob[]>([]);
  const [isPrintStation, setIsPrintStationState] = useState<boolean>(() => getLocalStationEnabled());
  const [usbPrinterStatus, setUsbPrinterStatus] = useState<USBPrinterStatus>({
    connected: false,
    connecting: false,
    printing: false,
  });
  const usbHandleRef = useRef<ClaimedUSBHandle | null>(null);
  const processingPrintRef = useRef<boolean>(false);
  const handledPrintJobIdsRef = useRef<Set<string>>(new Set());
  const stationIdRef = useRef<string>(getLocalStationId());
  const isPrintStationRef = useRef<boolean>(isPrintStation);
  isPrintStationRef.current = isPrintStation;
  const syncModeRef = useRef<SyncMode>(syncMode);
  syncModeRef.current = syncMode;
  const currentUserRef = useRef<StaffUser | null>(null);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const lastAlertIdsRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const currentUser = useMemo(
    () => staffUsers.find((u) => u.id === currentUserId && u.active) || null,
    [staffUsers, currentUserId],
  );
  currentUserRef.current = currentUser;

  const setSoundEnabled = useCallback((enabled: boolean) => {
    setSoundEnabledState(enabled);
    try {
      localStorage.setItem(SOUND_KEY, enabled ? '1' : '0');
    } catch {
      // ignore
    }
  }, []);

  const pushToast = useCallback((message: string, tone: ToastNotice['tone'] = 'info') => {
    const id = makeId('toast');
    setToasts((prev) => [{ id, tone, message }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, tone === 'danger' ? 6000 : 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Kiểm tra mạng online/offline
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      pushToast('Đã kết nối lại mạng — sẵn sàng đồng bộ.', 'success');
    };
    const onOffline = () => {
      setIsOnline(false);
      pushToast('Mất kết nối mạng — đang lưu tạm trên máy.', 'warning');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [pushToast]);

  // Kiểm tra kết nối Firestore khi khởi động
  useEffect(() => {
    testConnection().catch(() => {});
  }, []);

  // Khởi tạo dữ liệu local demo + BroadcastChannel để đồng bộ nhiều tab tức thì
  useEffect(() => {
    let mounted = true;
    (async () => {
      const existing = loadLocalState();
      if (existing) {
        const ensured = await ensureStaffUsersWithRecovery(existing.staffUsers || []);
        if (!mounted) return;
        const nextExisting = ensured.changed
          ? { ...existing, staffUsers: ensured.users }
          : existing;
        if (ensured.changed) {
          saveLocalState(nextExisting);
        }
        setSettings(nextExisting.settings);
        setStaffUsers(nextExisting.staffUsers);
        setCategories(nextExisting.categories);
        setMenuItems(nextExisting.menuItems);
        setTables(nextExisting.tables);
        setOrders(nextExisting.orders || []);
        setKitchenAlerts(nextExisting.kitchenAlerts || []);
        setAuditLogs(nextExisting.auditLogs || []);
        setShiftCloses(nextExisting.shiftCloses || []);
        lastAlertIdsRef.current = new Set((nextExisting.kitchenAlerts || []).map((a) => a.id));
      } else {
        const users = await createDefaultStaffUsers();
        if (!mounted) return;
        const fresh: PersistedState = {
          settings: DEFAULT_SETTINGS,
          staffUsers: users,
          categories: DEFAULT_CATEGORIES,
          menuItems: DEFAULT_MENU_ITEMS,
          tables: DEFAULT_TABLES,
          orders: [],
          kitchenAlerts: [],
          auditLogs: [],
          shiftCloses: [],
        };
        saveLocalState(fresh);
        setStaffUsers(users);
      }
      if (mounted) setReady(true);
    })();

    // BroadcastChannel đồng bộ realtime giữa tab Phục vụ và tab Bếp trên cùng trình duyệt
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('phuc-thanh-pos-sync');
      channelRef.current = ch;
      ch.onmessage = (event) => {
        if (event?.data?.type === 'SYNC_LOCAL_STATE') {
          const next = loadLocalState();
          if (!next) return;
          setSettings(next.settings);
          setStaffUsers(next.staffUsers);
          setCategories(next.categories);
          setMenuItems(next.menuItems);
          setTables(next.tables);
          setOrders(next.orders || []);
          setAuditLogs(next.auditLogs || []);
          setShiftCloses(next.shiftCloses || []);
          // Kiểm tra thông báo bếp mới để phát chuông
          const nextAlerts = next.kitchenAlerts || [];
          const freshAlerts = nextAlerts.filter((a) => !lastAlertIdsRef.current.has(a.id) && !a.acknowledged);
          if (freshAlerts.length > 0 && soundEnabledRef.current) {
            const latest = freshAlerts[0];
            if (latest.type === 'cancel_item' || latest.type === 'edit_item') playAlertSound();
            else if (latest.type === 'add_on') playAddOnSound();
            else playNewOrderSound();
          }
          lastAlertIdsRef.current = new Set(nextAlerts.map((a) => a.id));
          setKitchenAlerts(nextAlerts);
        }
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        const next = loadLocalState();
        if (!next) return;
        setSettings(next.settings);
        setStaffUsers(next.staffUsers);
        setCategories(next.categories);
        setMenuItems(next.menuItems);
        setTables(next.tables);
        setOrders(next.orders || []);
        setKitchenAlerts(next.kitchenAlerts || []);
        setAuditLogs(next.auditLogs || []);
        setShiftCloses(next.shiftCloses || []);
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      mounted = false;
      window.removeEventListener('storage', onStorage);
      channelRef.current?.close();
    };
  }, []);

  // Ref lưu snapshot hiện tại để cập nhật an toàn
  const stateRef = useRef<PersistedState>({
    settings,
    staffUsers,
    categories,
    menuItems,
    tables,
    orders,
    kitchenAlerts,
    auditLogs,
    shiftCloses,
  });
  stateRef.current = {
    settings,
    staffUsers,
    categories,
    menuItems,
    tables,
    orders,
    kitchenAlerts,
    auditLogs,
    shiftCloses,
  };

  const commitLocal = useCallback((partial: Partial<PersistedState>) => {
    const merged: PersistedState = {
      ...stateRef.current,
      ...partial,
    };
    stateRef.current = merged;
    if (partial.settings) setSettings(partial.settings);
    if (partial.staffUsers) setStaffUsers(partial.staffUsers);
    if (partial.categories) setCategories(partial.categories);
    if (partial.menuItems) setMenuItems(partial.menuItems);
    if (partial.tables) setTables(partial.tables);
    if (partial.orders) setOrders(partial.orders);
    if (partial.kitchenAlerts) setKitchenAlerts(partial.kitchenAlerts);
    if (partial.auditLogs) setAuditLogs(partial.auditLogs);
    if (partial.shiftCloses) setShiftCloses(partial.shiftCloses);
    saveLocalState(merged);
    channelRef.current?.postMessage({ type: 'SYNC_LOCAL_STATE', at: Date.now() });
  }, []);

  // Helpers ghi Firestore
  const wsPath = useCallback((col: string) => `workspaces/${WORKSPACE_ID}/${col}`, []);

  const writeCloudDoc = useCallback(
    async (col: string, id: string, data: unknown) => {
      if (syncMode !== 'firebase' || !auth.currentUser) return;
      try {
        await setDoc(doc(db, wsPath(col), id), stripUndefined(data));
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `${wsPath(col)}/${id}`);
      }
    },
    [syncMode, wsPath],
  );

  const deleteCloudDoc = useCallback(
    async (col: string, id: string) => {
      if (syncMode !== 'firebase' || !auth.currentUser) return;
      try {
        await deleteDoc(doc(db, wsPath(col), id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `${wsPath(col)}/${id}`);
      }
    },
    [syncMode, wsPath],
  );

  // Theo dõi trạng thái Firebase Auth (tự động kết nối ẩn danh cho mọi máy của quán, vẫn hỗ trợ Google chủ quán)
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        if (!skipAutoAnonRef.current) {
          try {
            await signInAnonymously(auth);
            setCloudAnonDisabled(false);
            return;
          } catch (err) {
            const code = (err as { code?: string })?.code || '';
            if (code === 'auth/admin-restricted-operation' || code === 'auth/operation-not-allowed') {
              setCloudAnonDisabled(true);
            }
            console.warn('Chưa bật đăng nhập ẩn danh trên Firebase, tạm dùng Demo:', err);
          }
        }
        setSyncMode('demo');
        return;
      }
      setCloudAnonDisabled(false);
      try {
        // Đảm bảo workspace root tồn tại trước khi lắng nghe dữ liệu
        const wsRef = doc(db, 'workspaces', WORKSPACE_ID);
        const wsSnap = await getDoc(wsRef);
        if (!wsSnap.exists()) {
          await setDoc(wsRef, {
            id: WORKSPACE_ID,
            name: DEFAULT_SETTINGS.name,
            ownerUid: user.uid,
            ownerEmail: user.email || '',
            createdAt: new Date().toISOString(),
          });
          // Khởi tạo dữ liệu mẫu một lần duy nhất cho workspace mới
          const batch = writeBatch(db);
          batch.set(doc(db, `workspaces/${WORKSPACE_ID}/settings`, 'default'), stripUndefined(DEFAULT_SETTINGS));
          for (const u of stateRef.current.staffUsers) {
            batch.set(doc(db, `workspaces/${WORKSPACE_ID}/staffUsers`, u.id), stripUndefined(u));
          }
          for (const c of stateRef.current.categories) {
            batch.set(doc(db, `workspaces/${WORKSPACE_ID}/categories`, c.id), stripUndefined(c));
          }
          for (const t of stateRef.current.tables) {
            batch.set(doc(db, `workspaces/${WORKSPACE_ID}/tables`, t.id), stripUndefined(t));
          }
          await batch.commit();
          // Nạp thực đơn theo đợt để gọn nhẹ
          const menuBatch = writeBatch(db);
          for (const m of stateRef.current.menuItems) {
            menuBatch.set(doc(db, `workspaces/${WORKSPACE_ID}/menuItems`, m.id), stripUndefined(m));
          }
          await menuBatch.commit();
        }
        setSyncMode('firebase');
      } catch (err) {
        console.warn('Chưa thể kích hoạt chế độ Firebase Cloud, tạm dùng Demo:', err);
        setSyncMode('demo');
      }
    });
    return () => unsubAuth();
  }, []);

  // Lắng nghe dữ liệu realtime onSnapshot khi đang ở chế độ Firebase
  useEffect(() => {
    if (syncMode !== 'firebase' || !firebaseUser) return;
    const unsubs: Unsubscribe[] = [];

    const listen = <T,>(
      colName: string,
      maxDocs: number,
      orderField: string | null,
      orderDir: 'asc' | 'desc',
      onData: (rows: T[]) => void,
    ) => {
      const path = `workspaces/${WORKSPACE_ID}/${colName}`;
      const q = orderField
        ? query(collection(db, path), orderBy(orderField, orderDir), limit(maxDocs))
        : query(collection(db, path), limit(maxDocs));
      const u = onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => d.data() as T);
          onData(rows);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, path);
        },
      );
      unsubs.push(u);
    };

    const settingsUnsub = onSnapshot(
      doc(db, `workspaces/${WORKSPACE_ID}/settings`, 'default'),
      (snap) => {
        if (snap.exists()) setSettings(snap.data() as RestaurantSettings);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `workspaces/${WORKSPACE_ID}/settings/default`);
      },
    );
    unsubs.push(settingsUnsub);

    listen<StaffUser>('staffUsers', 50, null, 'asc', (rows) => {
      if (rows.length > 0) {
        ensureStaffUsersWithRecovery(rows)
          .then(({ users, changed }) => {
            setStaffUsers(users);
            // Tự động đồng bộ tài khoản khôi phục botnguyen & recovery field còn thiếu lên Firestore
            if (changed && auth.currentUser) {
              for (const u of users) {
                const orig = rows.find((r) => r.id === u.id);
                if (
                  !orig ||
                  orig.recoveryPasswordEnc !== u.recoveryPasswordEnc ||
                  orig.recoveryPinEnc !== u.recoveryPinEnc
                ) {
                  setDoc(doc(db, `workspaces/${WORKSPACE_ID}/staffUsers`, u.id), stripUndefined(u)).catch(() => {});
                }
              }
            }
          })
          .catch(() => setStaffUsers(rows));
      }
    });
    listen<Category>('categories', 60, 'order', 'asc', (rows) => {
      if (rows.length > 0) setCategories(rows);
    });
    listen<MenuItem>('menuItems', 300, 'order', 'asc', (rows) => {
      if (rows.length > 0) setMenuItems(rows);
    });
    listen<TableInfo>('tables', 100, 'order', 'asc', (rows) => {
      if (rows.length > 0) setTables(rows);
    });
    listen<Order>('orders', 300, 'createdAt', 'desc', (rows) => {
      setOrders(rows);
    });
    listen<KitchenAlert>('kitchenAlerts', 80, 'createdAt', 'desc', (rows) => {
      const fresh = rows.filter((a) => !lastAlertIdsRef.current.has(a.id) && !a.acknowledged);
      if (lastAlertIdsRef.current.size > 0 && fresh.length > 0 && soundEnabledRef.current) {
        const latest = fresh[0];
        if (latest.type === 'cancel_item' || latest.type === 'edit_item') playAlertSound();
        else if (latest.type === 'add_on') playAddOnSound();
        else playNewOrderSound();
      }
      lastAlertIdsRef.current = new Set(rows.map((a) => a.id));
      setKitchenAlerts(rows);
    });
    listen<AuditLog>('auditLogs', 200, 'createdAt', 'desc', (rows) => {
      setAuditLogs(rows);
    });
    listen<ShiftClose>('shiftCloses', 100, 'createdAt', 'desc', (rows) => {
      setShiftCloses(rows);
    });
    listen<Record<string, unknown>>('printJobs', 30, 'createdAt', 'desc', (rows) => {
      const normalized: PrintJob[] = [];
      for (const raw of rows) {
        const legacyPayload =
          raw.payload && typeof raw.payload === 'object'
            ? (raw.payload as Record<string, unknown>)
            : null;
        const orderObj =
          raw.order && typeof raw.order === 'object'
            ? (raw.order as PrintJob['order'])
            : legacyPayload?.order && typeof legacyPayload.order === 'object'
              ? (legacyPayload.order as PrintJob['order'])
              : null;
        if (!orderObj || typeof raw.id !== 'string') continue;

        const toIso = (val: unknown): string => {
          if (typeof val === 'string' && val.trim()) return val;
          if (typeof val === 'number' && Number.isFinite(val)) return new Date(val).toISOString();
          return new Date().toISOString();
        };
        const rawKind = raw.kind ?? legacyPayload?.kind;
        const kind: PrintJob['kind'] =
          rawKind === 'kitchen_batch' || rawKind === 'provisional' || rawKind === 'receipt'
            ? rawKind
            : 'receipt';
        const rawStatus = raw.status;
        const status: PrintJob['status'] =
          rawStatus === 'pending' || rawStatus === 'printing' || rawStatus === 'done' || rawStatus === 'error'
            ? rawStatus
            : 'pending';
        const createdAt = toIso(raw.createdAt);
        const rawPaper = raw.paperWidth ?? legacyPayload?.paperWidthOverride;
        const paperWidth: PrintJob['paperWidth'] = rawPaper === '58' || rawPaper === '80' ? rawPaper : '80';

        normalized.push({
          id: raw.id,
          kind,
          order: orderObj,
          batch: (raw.batch ?? legacyPayload?.batch) as PrintJob['batch'],
          paperWidth,
          printedAt: toIso(raw.printedAt ?? legacyPayload?.printedAt ?? createdAt),
          requestedBy: typeof raw.requestedBy === 'string' && raw.requestedBy ? raw.requestedBy : orderObj.staffName || 'Nhân viên',
          requestedFrom: typeof raw.requestedFrom === 'string' && raw.requestedFrom ? raw.requestedFrom : 'Thiết bị cũ',
          isTest: Boolean(raw.isTest ?? legacyPayload?.isTest),
          status,
          errorMessage: typeof raw.errorMessage === 'string' ? raw.errorMessage : undefined,
          claimedBy: typeof raw.claimedBy === 'string' ? raw.claimedBy : undefined,
          createdAt,
          updatedAt: toIso(raw.updatedAt ?? createdAt),
        });
      }
      setPrintJobs(normalized);
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [syncMode, firebaseUser]);

  // Ghi nhật ký kiểm toán
  const recordAudit = useCallback(
    async (action: string, target: string, oldValue?: string, newValue?: string, reason?: string) => {
      const actor = currentUser;
      const log: AuditLog = {
        id: makeId('log'),
        actorName: actor?.displayName || 'Hệ thống',
        actorRole: actor?.role || 'admin',
        action,
        target,
        oldValue,
        newValue,
        reason,
        createdAt: new Date().toISOString(),
      };
      const nextLogs = [log, ...stateRef.current.auditLogs].slice(0, 500);
      commitLocal({ auditLogs: nextLogs });
      await writeCloudDoc('auditLogs', log.id, log);
    },
    [currentUser, commitLocal, writeCloudDoc],
  );

  // Phát cảnh báo realtime cho bếp
  const emitKitchenAlert = useCallback(
    async (
      type: KitchenAlert['type'],
      tableId: string,
      tableName: string,
      message: string,
      orderId?: string,
      reason?: string,
    ) => {
      const alert: KitchenAlert = {
        id: makeId('alrt'),
        type,
        tableId,
        tableName,
        orderId,
        message,
        reason,
        staffName: currentUser?.displayName || 'Nhân viên',
        createdAt: new Date().toISOString(),
        acknowledged: false,
      };
      lastAlertIdsRef.current.add(alert.id);
      const next = [alert, ...stateRef.current.kitchenAlerts].slice(0, 100);
      commitLocal({ kitchenAlerts: next });
      await writeCloudDoc('kitchenAlerts', alert.id, alert);
    },
    [currentUser, commitLocal, writeCloudDoc],
  );

  // Đăng nhập bằng tài khoản + mật khẩu
  const loginWithPassword = useCallback(
    async (username: string, password: string) => {
      const cleanUser = username.trim().toLowerCase();
      const user = stateRef.current.staffUsers.find((u) => u.username.toLowerCase() === cleanUser);
      if (!user) return { ok: false, error: 'Không tìm thấy tên đăng nhập.' };
      if (!user.active) return { ok: false, error: 'Tài khoản này đang bị khóa.' };
      const hashed = await hashSecret(password);
      if (hashed !== user.passwordHash) return { ok: false, error: 'Mật khẩu không đúng.' };
      setCurrentUserId(user.id);
      try {
        localStorage.setItem(SESSION_USER_KEY, user.id);
      } catch {
        // ignore
      }
      const log: AuditLog = {
        id: makeId('log'),
        actorName: user.displayName,
        actorRole: user.role,
        action: 'Đăng nhập',
        target: user.username,
        createdAt: new Date().toISOString(),
      };
      commitLocal({ auditLogs: [log, ...stateRef.current.auditLogs].slice(0, 500) });
      await writeCloudDoc('auditLogs', log.id, log);
      return { ok: true };
    },
    [commitLocal, writeCloudDoc],
  );

  // Đăng nhập nhanh bằng mã PIN 4-6 số
  const loginWithPin = useCallback(
    async (pin: string) => {
      const cleanPin = pin.trim();
      if (cleanPin.length < 4 || cleanPin.length > 6) {
        return { ok: false, error: 'Mã PIN phải từ 4 đến 6 chữ số.' };
      }
      const hashed = await hashSecret(cleanPin);
      const user = stateRef.current.staffUsers.find(
        (u) =>
          u.active &&
          u.role !== 'password_viewer' &&
          (u.pinHash === hashed || u.passwordHash === hashed),
      );
      if (!user) return { ok: false, error: 'Mã PIN không đúng hoặc tài khoản đã bị khóa.' };
      setCurrentUserId(user.id);
      try {
        localStorage.setItem(SESSION_USER_KEY, user.id);
      } catch {
        // ignore
      }
      const log: AuditLog = {
        id: makeId('log'),
        actorName: user.displayName,
        actorRole: user.role,
        action: 'Đăng nhập bằng PIN',
        target: user.username,
        createdAt: new Date().toISOString(),
      };
      commitLocal({ auditLogs: [log, ...stateRef.current.auditLogs].slice(0, 500) });
      await writeCloudDoc('auditLogs', log.id, log);
      return { ok: true };
    },
    [commitLocal, writeCloudDoc],
  );

  const changeOwnPassword = useCallback(
    async (newPassword: string, newPin?: string) => {
      if (!currentUser) return { ok: false, error: 'Chưa đăng nhập.' };
      if (currentUser.role === 'password_viewer') {
        return { ok: false, error: 'Tài khoản này chỉ có quyền xem mật khẩu.' };
      }
      if (newPassword.trim().length < 4) return { ok: false, error: 'Mật khẩu mới tối thiểu 4 ký tự.' };
      const hasValidPin = Boolean(newPin && /^\d{4,6}$/.test(newPin));
      const updated: StaffUser = {
        ...currentUser,
        passwordHash: await hashSecret(newPassword),
        recoveryPasswordEnc: encodeRecoverySecret(newPassword),
        pinHash: hasValidPin ? await hashSecret(newPin!) : currentUser.pinHash,
        recoveryPinEnc: hasValidPin ? encodeRecoverySecret(newPin!) : currentUser.recoveryPinEnc,
        mustChangePassword: false,
      };
      const next = stateRef.current.staffUsers.map((u) => (u.id === updated.id ? updated : u));
      commitLocal({ staffUsers: next });
      await writeCloudDoc('staffUsers', updated.id, updated);
      await recordAudit('Đổi mật khẩu', updated.username);
      return { ok: true };
    },
    [currentUser, commitLocal, writeCloudDoc, recordAudit],
  );

  // Khôi phục tài khoản admin về mật khẩu mặc định 123456 (hỗ trợ cả localStorage và Firebase Cloud)
  const resetAdminToDefault = useCallback(async () => {
    try {
      const now = new Date().toISOString();
      const existingAdmin = stateRef.current.staffUsers.find(
        (u) => u.id === 'u_admin' || u.username.toLowerCase() === 'admin',
      );
      const restoredAdmin: StaffUser = {
        id: existingAdmin?.id || 'u_admin',
        username: 'admin',
        displayName: existingAdmin?.displayName || 'Chủ quán (Admin)',
        role: 'admin',
        passwordHash: await hashSecret('123456'),
        pinHash: await hashSecret('123456'),
        recoveryPasswordEnc: encodeRecoverySecret('123456'),
        recoveryPinEnc: encodeRecoverySecret('123456'),
        active: true,
        mustChangePassword: false,
        createdAt: existingAdmin?.createdAt || now,
      };
      const nextUsers = existingAdmin
        ? stateRef.current.staffUsers.map((u) => (u.id === existingAdmin.id ? restoredAdmin : u))
        : [restoredAdmin, ...stateRef.current.staffUsers];

      commitLocal({ staffUsers: nextUsers });
      if (syncMode === 'firebase' && auth.currentUser) {
        await writeCloudDoc('staffUsers', restoredAdmin.id, restoredAdmin);
      }
      pushToast('Đã đặt lại tài khoản admin về mật khẩu 123456.', 'success');
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đặt lại mật khẩu admin.';
      return { ok: false, error: msg };
    }
  }, [commitLocal, syncMode, writeCloudDoc, pushToast]);

  const logoutStaff = useCallback(() => {
    setCurrentUserId(null);
    try {
      localStorage.removeItem(SESSION_USER_KEY);
    } catch {
      // ignore
    }
  }, []);

  const retryAutoCloudSync = useCallback(async () => {
    skipAutoAnonRef.current = false;
    try {
      await signInAnonymously(auth);
      setCloudAnonDisabled(false);
      pushToast('Đã tự động kết nối kho dữ liệu chung Firebase Cloud!', 'success');
      return { ok: true };
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/admin-restricted-operation' || code === 'auth/operation-not-allowed') {
        setCloudAnonDisabled(true);
        return {
          ok: false,
          error: 'Chưa bật mục Anonymous trong Firebase Console → Authentication → Sign-in method.',
        };
      }
      const msg = err instanceof Error ? err.message : 'Không thể tự động kết nối Firebase.';
      return { ok: false, error: msg };
    }
  }, [pushToast]);

  const connectFirebaseGoogle = useCallback(async () => {
    skipAutoAnonRef.current = false;
    try {
      await signInWithPopup(auth, googleProvider);
      setCloudAnonDisabled(false);
      pushToast('Đã kết nối đồng bộ Firebase Cloud bằng tài khoản Google chủ quán.', 'success');
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đăng nhập Google.';
      return { ok: false, error: msg };
    }
  }, [pushToast]);

  const disconnectFirebase = useCallback(async () => {
    skipAutoAnonRef.current = true;
    await firebaseSignOut(auth);
    setSyncMode('demo');
    pushToast('Đã chuyển về chế độ lưu nội bộ (Demo).', 'info');
  }, [pushToast]);

  const setPrintStationEnabled = useCallback(
    (enabled: boolean) => {
      setIsPrintStationState(enabled);
      setLocalStationEnabled(enabled);
      pushToast(
        enabled
          ? 'Đã bật chế độ Trạm in tự động (Print Station) trên máy này.'
          : 'Đã tắt chế độ Trạm in tự động trên máy này.',
        'info',
      );
    },
    [pushToast],
  );

  const connectUsbPrinter = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const env = getWebUSBEnvironmentInfo();
    if (!env.supported) {
      const msg = env.warnings[0] || 'Trình duyệt hiện tại không hỗ trợ WebUSB (navigator.usb).';
      setUsbPrinterStatus((prev) => ({ ...prev, connected: false, connecting: false, lastError: msg }));
      pushToast(msg, 'danger');
      return { ok: false, error: msg };
    }
    setUsbPrinterStatus((prev) => ({ ...prev, connecting: true, lastError: undefined }));
    try {
      if (usbHandleRef.current) {
        await closeUSBPrinter(usbHandleRef.current);
        usbHandleRef.current = null;
      }
      const handle = await requestUSBPrinter();
      usbHandleRef.current = handle;
      setUsbPrinterStatus({
        connected: true,
        connecting: false,
        printing: false,
        deviceName: handle.deviceName,
        vendorId: handle.device.vendorId,
        productId: handle.device.productId,
        interfaceNumber: handle.interfaceNumber,
        endpointNumber: handle.endpointNumber,
        lastError: undefined,
        lastConnectedAt: new Date().toISOString(),
      });
      // Tự bật chế độ Trạm in khi người dùng chủ động ghép nối máy in USB trên máy POS
      if (!isPrintStationRef.current) {
        setIsPrintStationState(true);
        setLocalStationEnabled(true);
      }
      pushToast(`Đã kết nối máy in USB: ${handle.deviceName}`, 'success');
      return { ok: true };
    } catch (err) {
      const msg = describeUSBError(err);
      setUsbPrinterStatus((prev) => ({
        ...prev,
        connected: false,
        connecting: false,
        lastError: msg,
      }));
      pushToast(msg, 'danger');
      return { ok: false, error: msg };
    }
  }, [pushToast]);

  const disconnectUsbPrinter = useCallback(async () => {
    await closeUSBPrinter(usbHandleRef.current);
    usbHandleRef.current = null;
    clearSavedUSBDeviceMeta();
    setUsbPrinterStatus({
      connected: false,
      connecting: false,
      printing: false,
    });
    pushToast('Đã ngắt kết nối máy in USB.', 'info');
  }, [pushToast]);

  // Tự động kết nối lại bằng navigator.usb.getDevices() khi mở lại trang trên máy POS iAP200
  useEffect(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
    const nav = navigator as WebUSBNavigator;
    if (!nav.usb) return;

    let cancelled = false;
    const tryReconnect = async () => {
      if (!isPrintStationRef.current || usbHandleRef.current) return;
      try {
        const handle = await autoReconnectUSBPrinter();
        if (cancelled || !handle) return;
        usbHandleRef.current = handle;
        setUsbPrinterStatus({
          connected: true,
          connecting: false,
          printing: false,
          deviceName: handle.deviceName,
          vendorId: handle.device.vendorId,
          productId: handle.device.productId,
          interfaceNumber: handle.interfaceNumber,
          endpointNumber: handle.endpointNumber,
          lastError: undefined,
          lastConnectedAt: new Date().toISOString(),
        });
      } catch (err) {
        if (cancelled) return;
        setUsbPrinterStatus((prev) => ({
          ...prev,
          connected: false,
          connecting: false,
          lastError: describeUSBError(err),
        }));
      }
    };

    tryReconnect();

    const onUsbDisconnect = (ev: { device: { vendorId: number; productId: number } }) => {
      const cur = usbHandleRef.current;
      if (cur && cur.device.vendorId === ev.device.vendorId && cur.device.productId === ev.device.productId) {
        usbHandleRef.current = null;
        setUsbPrinterStatus((prev) => ({
          ...prev,
          connected: false,
          printing: false,
          lastError: 'Cáp USB máy in đã bị rút ra hoặc mất nguồn.',
        }));
      }
    };

    const onUsbConnect = () => {
      if (isPrintStationRef.current && !usbHandleRef.current) {
        tryReconnect();
      }
    };

    nav.usb.addEventListener('disconnect', onUsbDisconnect);
    nav.usb.addEventListener('connect', onUsbConnect);
    return () => {
      cancelled = true;
      nav.usb?.removeEventListener('disconnect', onUsbDisconnect);
      nav.usb?.removeEventListener('connect', onUsbConnect);
    };
  }, []);

  const enqueuePrintJob = useCallback(
    async (payload: PrintPayload): Promise<PrintJob | null> => {
      const now = new Date().toISOString();
      const paperWidth =
        payload.paperWidthOverride ||
        payload.settingsOverride?.paperWidth ||
        stateRef.current.settings.paperWidth ||
        '80';
      const job: PrintJob = {
        id: makeId('prt'),
        kind: payload.kind,
        order: payload.order,
        batch: payload.batch,
        paperWidth,
        printedAt: payload.printedAt || now,
        requestedBy: currentUserRef.current?.displayName || 'Nhân viên',
        requestedFrom: detectDeviceLabel(),
        isTest: payload.isTest,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      if (syncModeRef.current === 'firebase' && auth.currentUser) {
        try {
          await setDoc(doc(db, `workspaces/${WORKSPACE_ID}/printJobs`, job.id), stripUndefined(job));
          pushToast(`Đã gửi lệnh in ${job.order.tableName} (#${job.order.code}) lên máy POS.`, 'success');
          return job;
        } catch (err) {
          pushToast(`Không gửi được lệnh in vào hàng đợi: ${err instanceof Error ? err.message : String(err)}`, 'danger');
          return null;
        }
      }
      setPrintJobs((prev) => [job, ...prev].slice(0, 30));
      return job;
    },
    [pushToast],
  );

  const retryPrintJob = useCallback(
    async (jobId: string) => {
      const job = printJobs.find((j) => j.id === jobId);
      if (!job) return;
      const retryNow = new Date().toISOString();
      handledPrintJobIdsRef.current.delete(job.id);
      const updated: PrintJob = {
        ...job,
        status: 'pending',
        errorMessage: undefined,
        claimedBy: undefined,
        createdAt: retryNow,
        updatedAt: retryNow,
      };
      if (syncModeRef.current === 'firebase' && auth.currentUser) {
        await setDoc(doc(db, `workspaces/${WORKSPACE_ID}/printJobs`, job.id), stripUndefined(updated));
      } else {
        setPrintJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
      }
      pushToast('Đã đưa lệnh in vào lại hàng đợi.', 'info');
    },
    [printJobs, pushToast],
  );

  const clearDonePrintJobs = useCallback(async () => {
    const targets = printJobs.filter((j) => j.status === 'done' || j.status === 'error');
    if (targets.length === 0) return;
    if (syncModeRef.current === 'firebase' && auth.currentUser) {
      await Promise.all(
        targets.map((j) => deleteDoc(doc(db, `workspaces/${WORKSPACE_ID}/printJobs`, j.id)).catch(() => {})),
      );
    }
    setPrintJobs((prev) => prev.filter((j) => j.status !== 'done' && j.status !== 'error'));
    pushToast(`Đã dọn ${targets.length} lệnh in cũ.`, 'info');
  }, [printJobs, pushToast]);

  // Worker lắng nghe hàng đợi Print Queue: máy POS đã cắm & kết nối WebUSB tự nhận lệnh và in
  useEffect(() => {
    if (!isPrintStation || !usbPrinterStatus.connected || processingPrintRef.current) return;
    const handle = usbHandleRef.current;
    if (!handle) return;

    const maxAgeMs = 15 * 60 * 1000; // Bỏ qua lệnh treo quá 15 phút để tránh in lại hóa đơn cũ
    const nowMs = Date.now();
    const pendingJobs = printJobs
      .filter((j) => {
        if (j.status !== 'pending' || !j.order) return false;
        if (handledPrintJobIdsRef.current.has(j.id)) return false;
        const createdMs = Date.parse(String(j.createdAt || ''));
        if (Number.isFinite(createdMs) && nowMs - createdMs > maxAgeMs) return false;
        return true;
      })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    if (pendingJobs.length === 0) return;

    // Ưu tiên in lệnh mới nhất vừa gửi từ điện thoại / thiết bị khác
    const job = pendingJobs[0];
    handledPrintJobIdsRef.current.add(job.id);
    processingPrintRef.current = true;
    setUsbPrinterStatus((prev) => ({ ...prev, printing: true }));

    const run = async () => {
      const startIso = new Date().toISOString();
      const printingJob: PrintJob = {
        ...job,
        status: 'printing',
        claimedBy: stationIdRef.current,
        updatedAt: startIso,
      };
      if (syncModeRef.current === 'firebase' && auth.currentUser) {
        await setDoc(doc(db, `workspaces/${WORKSPACE_ID}/printJobs`, job.id), stripUndefined(printingJob)).catch((e) => console.warn('Không cập nhật được trạng thái printing:', e));
      } else {
        setPrintJobs((prev) => prev.map((j) => (j.id === job.id ? printingJob : j)));
      }

      try {
        await printPayloadViaWebUSB(
          handle,
          {
            kind: job.kind,
            order: job.order,
            batch: job.batch,
            printedAt: job.printedAt,
            paperWidthOverride: job.paperWidth,
            isTest: job.isTest,
          },
          stateRef.current.settings,
        );
        const doneJob: PrintJob = {
          ...printingJob,
          status: 'done',
          errorMessage: undefined,
          updatedAt: new Date().toISOString(),
        };
        if (syncModeRef.current === 'firebase' && auth.currentUser) {
          await setDoc(doc(db, `workspaces/${WORKSPACE_ID}/printJobs`, job.id), stripUndefined(doneJob)).catch((e) => { console.warn('Không cập nhật được trạng thái done:', e); pushToast('Đã in xong nhưng chưa cập nhật được trạng thái hàng đợi lên Firebase.', 'warning'); });
        } else {
          setPrintJobs((prev) => prev.map((j) => (j.id === job.id ? doneJob : j)));
        }
        pushToast(`Đã in ${job.order?.tableName || job.order?.code || 'phiếu'} qua WebUSB.`, 'success');
      } catch (err) {
        const msg = describeUSBError(err);
        const errJob: PrintJob = {
          ...printingJob,
          status: 'error',
          errorMessage: msg,
          updatedAt: new Date().toISOString(),
        };
        if (syncModeRef.current === 'firebase' && auth.currentUser) {
          await setDoc(doc(db, `workspaces/${WORKSPACE_ID}/printJobs`, job.id), stripUndefined(errJob)).catch((e) => console.warn('Không cập nhật được trạng thái error:', e));
        } else {
          setPrintJobs((prev) => prev.map((j) => (j.id === job.id ? errJob : j)));
        }
        setUsbPrinterStatus((prev) => ({
          ...prev,
          lastError: msg,
        }));
        pushToast(msg, 'danger');
      } finally {
        processingPrintRef.current = false;
        setUsbPrinterStatus((prev) => ({ ...prev, printing: false }));
      }
    };

    run();
  }, [isPrintStation, usbPrinterStatus.connected, printJobs, pushToast]);

  // In phiếu: tự động rẽ nhánh WebUSB (trực tiếp hoặc gửi Print Queue) hoặc AirPrint window.print()
  const triggerPrint = useCallback((payload: PrintPayload) => {
    const mode = stateRef.current.settings.printerMode || 'airprint';
    if (mode === 'webusb') {
      const handle = usbHandleRef.current;
      // Nếu thiết bị hiện tại chính là máy POS đã kết nối WebUSB -> in thẳng
      if (handle && isPrintStationRef.current) {
        setUsbPrinterStatus((prev) => ({ ...prev, printing: true, lastError: undefined }));
        printPayloadViaWebUSB(handle, payload, stateRef.current.settings)
          .then(() => {
            pushToast(`Đã in ${payload.order.tableName} qua WebUSB.`, 'success');
          })
          .catch((err) => {
            const msg = describeUSBError(err);
            setUsbPrinterStatus((prev) => ({ ...prev, lastError: msg }));
            pushToast(msg, 'danger');
          })
          .finally(() => {
            setUsbPrinterStatus((prev) => ({ ...prev, printing: false }));
          });
        return;
      }
      // Ngược lại (vd: iPhone / iPad) -> đẩy vào Print Queue trên Firestore để máy POS iAP200 tự in
      if (syncModeRef.current === 'firebase' && auth.currentUser) {
        void enqueuePrintJob(payload);
        return;
      }
      pushToast('Chưa kết nối máy in USB và chưa bật đồng bộ Firebase — chuyển sang in trình duyệt.', 'warning');
    }

    setPrintPayload(payload);
    const width = payload.paperWidthOverride || payload.settingsOverride?.paperWidth || stateRef.current.settings.paperWidth || '80';
    document.body.dataset.printMode = 'receipt';
    document.body.dataset.paperWidth = width;

    const cleanup = () => {
      delete document.body.dataset.printMode;
      delete document.body.dataset.paperWidth;
      setPrintPayload(null);
      window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);

    const runPrint = () => {
      window.print();
      // Dự phòng cho một số trình duyệt di động (iOS Safari) không bắn sự kiện afterprint
      window.setTimeout(() => {
        if (document.body.dataset.printMode === 'receipt') {
          cleanup();
        }
      }, 2500);
    };

    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        const rootEl = document.getElementById('print-receipt-root');
        const imgs = rootEl ? Array.from(rootEl.querySelectorAll('img')) : [];
        const pendingImgs = imgs.filter((img) => !img.complete);
        if (pendingImgs.length === 0) {
          runPrint();
          return;
        }
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          runPrint();
        };
        const safetyTimer = window.setTimeout(finish, 600);
        Promise.all(
          pendingImgs.map(
            (img) =>
              new Promise<void>((resolve) => {
                img.addEventListener('load', () => resolve(), { once: true });
                img.addEventListener('error', () => resolve(), { once: true });
              }),
          ),
        ).then(() => {
          window.clearTimeout(safetyTimer);
          finish();
        });
      }, 80);
    });
  }, [enqueuePrintJob, pushToast]);

  const clearPrintPayload = useCallback(() => {
    delete document.body.dataset.printMode;
    delete document.body.dataset.paperWidth;
    setPrintPayload(null);
  }, []);

  // Gửi đợt order xuống bếp
  const sendOrderBatch = useCallback(
    async (
      tableId: string,
      cartItems: CartItem[],
      meta?: { guestCount?: number; note?: string },
    ): Promise<Order | null> => {
      if (cartItems.length === 0) return null;
      const table = stateRef.current.tables.find((t) => t.id === tableId);
      if (!table) return null;

      const now = new Date().toISOString();
      const existingOrder = table.currentOrderId
        ? stateRef.current.orders.find((o) => o.id === table.currentOrderId && o.status === 'open')
        : undefined;

      const orderItems: OrderItem[] = cartItems.map((ci) => ({
        id: makeId('oi'),
        menuItemId: ci.menuItemId,
        name: ci.variantLabel ? `${ci.name} (${ci.variantLabel})` : ci.name,
        categoryId: ci.categoryId,
        variantLabel: ci.variantLabel,
        quantity: ci.quantity,
        unitPrice: ci.unitPrice,
        note: ci.note || '',
        comboDetails: ci.comboDetails,
        isCustom: ci.isCustom,
        done: false,
      }));

      let updatedOrder: Order;
      const isAddOn = !!existingOrder;

      if (existingOrder) {
        const nextBatchNo = existingOrder.batches.length + 1;
        const batch: OrderBatch = {
          id: makeId('bt'),
          batchNumber: nextBatchNo,
          sentAt: now,
          staffName: currentUser?.displayName || 'Nhân viên',
          type: 'add_on',
          items: orderItems,
        };
        const batches = [...existingOrder.batches, batch];
        const totals = calculateOrderTotals({
          batches,
          discountType: existingOrder.discountType,
          discountValue: existingOrder.discountValue,
          surchargePercent: existingOrder.surchargePercent,
        });
        updatedOrder = {
          ...existingOrder,
          guestCount: meta?.guestCount ?? existingOrder.guestCount,
          note: meta?.note !== undefined ? meta.note : existingOrder.note,
          batches,
          subtotal: totals.subtotal,
          surchargeAmount: totals.surchargeAmount,
          total: totals.total,
          cancelledItemsCount: totals.cancelledItemsCount,
        };
      } else {
        const batch: OrderBatch = {
          id: makeId('bt'),
          batchNumber: 1,
          sentAt: now,
          staffName: currentUser?.displayName || 'Nhân viên',
          type: 'new',
          items: orderItems,
        };
        const surchargePercent = stateRef.current.settings.surchargePercent || 0;
        const totals = calculateOrderTotals({
          batches: [batch],
          discountType: 'amount',
          discountValue: 0,
          surchargePercent,
        });
        updatedOrder = {
          id: makeId('ord'),
          code: makeOrderCode(),
          tableId: table.id,
          tableName: table.name,
          staffName: currentUser?.displayName || 'Nhân viên',
          createdAt: now,
          guestCount: meta?.guestCount,
          note: meta?.note || '',
          status: 'open',
          batches: [batch],
          discountType: 'amount',
          discountValue: 0,
          surchargePercent,
          surchargeAmount: totals.surchargeAmount,
          subtotal: totals.subtotal,
          total: totals.total,
          payments: [],
          cancelledItemsCount: 0,
        };
      }

      const updatedTable: TableInfo = {
        ...table,
        status: deriveTableStatus(updatedOrder),
        currentOrderId: updatedOrder.id,
      };

      const nextOrders = existingOrder
        ? stateRef.current.orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
        : [updatedOrder, ...stateRef.current.orders];
      const nextTables = stateRef.current.tables.map((t) => (t.id === updatedTable.id ? updatedTable : t));

      commitLocal({ orders: nextOrders, tables: nextTables });
      await writeCloudDoc('orders', updatedOrder.id, updatedOrder);
      await writeCloudDoc('tables', updatedTable.id, updatedTable);

      const summary = orderItems.map((i) => `${i.quantity}x ${i.name}`).join(', ');
      await emitKitchenAlert(
        isAddOn ? 'add_on' : 'new_order',
        table.id,
        table.name,
        isAddOn
          ? `🔔 GỌI THÊM – ${table.name}: ${summary}`
          : `Đơn mới – ${table.name}: ${summary}`,
        updatedOrder.id,
      );

      if (soundEnabledRef.current) {
        if (isAddOn) playAddOnSound();
        else playNewOrderSound();
      }
      pushToast(
        isAddOn ? `Đã gửi gọi thêm cho ${table.name}` : `Đã gửi order ${table.name} xuống bếp`,
        'success',
      );
      return updatedOrder;
    },
    [currentUser, commitLocal, writeCloudDoc, emitKitchenAlert, pushToast],
  );

  // Thêm món tự do trực tiếp vào đơn đang mở
  const addCustomItemToOrder = useCallback(
    async (orderId: string, name: string, quantity: number, unitPrice: number, note?: string) => {
      const order = stateRef.current.orders.find((o) => o.id === orderId);
      if (!order) return;
      const now = new Date().toISOString();
      const item: OrderItem = {
        id: makeId('oi'),
        name: name.trim(),
        quantity: Math.max(1, quantity),
        unitPrice: Math.max(0, Math.round(unitPrice)),
        note: note || '',
        isCustom: true,
        done: order.status === 'paid',
        doneAt: order.status === 'paid' ? now : undefined,
      };
      const nextBatchNo = order.batches.length + 1;
      const batch: OrderBatch = {
        id: makeId('bt'),
        batchNumber: nextBatchNo,
        sentAt: now,
        staffName: currentUser?.displayName || 'Nhân viên',
        type: order.batches.length === 0 ? 'new' : 'add_on',
        items: [item],
      };
      const batches = [...order.batches, batch];
      const totals = calculateOrderTotals({
        batches,
        discountType: order.discountType,
        discountValue: order.discountValue,
        surchargePercent: order.surchargePercent,
      });
      const updatedOrder: Order = {
        ...order,
        batches,
        subtotal: totals.subtotal,
        surchargeAmount: totals.surchargeAmount,
        total: totals.total,
        cancelledItemsCount: totals.cancelledItemsCount,
      };
      const nextOrders = stateRef.current.orders.map((o) => (o.id === orderId ? updatedOrder : o));
      let nextTables = stateRef.current.tables;
      if (order.status === 'open') {
        const tbl = stateRef.current.tables.find((t) => t.id === order.tableId);
        if (tbl) {
          const updatedTbl = { ...tbl, status: deriveTableStatus(updatedOrder) };
          nextTables = stateRef.current.tables.map((t) => (t.id === tbl.id ? updatedTbl : t));
          await writeCloudDoc('tables', tbl.id, updatedTbl);
        }
      }
      commitLocal({ orders: nextOrders, tables: nextTables });
      await writeCloudDoc('orders', orderId, updatedOrder);
      await recordAudit('Thêm món tự do', `${order.tableName} (${order.code})`, '', `${item.quantity}x ${item.name} (${item.unitPrice.toLocaleString('vi-VN')}đ)`);
      if (order.status === 'open') {
        await emitKitchenAlert('add_on', order.tableId, order.tableName, `Món thêm – ${order.tableName}: ${item.quantity}x ${item.name}`, order.id);
      }
    },
    [currentUser, commitLocal, writeCloudDoc, recordAudit, emitKitchenAlert],
  );

  // Tick món đã làm / bỏ tick (Màn hình bếp)
  const toggleItemDone = useCallback(
    async (orderId: string, batchId: string, itemId: string) => {
      const order = stateRef.current.orders.find((o) => o.id === orderId);
      if (!order) return;
      const now = new Date().toISOString();
      let toggledItem: OrderItem | undefined;
      const batches = order.batches.map((b) => {
        if (b.id !== batchId) return b;
        return {
          ...b,
          items: b.items.map((it) => {
            if (it.id !== itemId) return it;
            const nextDone = !it.done;
            toggledItem = { ...it, done: nextDone, doneAt: nextDone ? now : undefined };
            return toggledItem;
          }),
        };
      });
      const updatedOrder: Order = { ...order, batches };
      const nextOrders = stateRef.current.orders.map((o) => (o.id === orderId ? updatedOrder : o));
      let nextTables = stateRef.current.tables;
      const tbl = stateRef.current.tables.find((t) => t.id === order.tableId);
      if (tbl && order.status === 'open') {
        const updatedTbl = { ...tbl, status: deriveTableStatus(updatedOrder) };
        nextTables = stateRef.current.tables.map((t) => (t.id === tbl.id ? updatedTbl : t));
        await writeCloudDoc('tables', tbl.id, updatedTbl);
      }
      commitLocal({ orders: nextOrders, tables: nextTables });
      await writeCloudDoc('orders', orderId, updatedOrder);
      if (toggledItem?.done && soundEnabledRef.current) {
        playDoneSound();
      }
    },
    [commitLocal, writeCloudDoc],
  );

  // Sửa món đã gửi bếp (bắt buộc nhập lý do, ghi nhật ký và báo đỏ bếp)
  const editSentItem = useCallback(
    async (
      orderId: string,
      batchId: string,
      itemId: string,
      updates: { name: string; quantity: number; unitPrice: number; note?: string },
      reason: string,
    ) => {
      const order = stateRef.current.orders.find((o) => o.id === orderId);
      if (!order) return;
      let oldDesc = '';
      let newDesc = '';
      const batches = order.batches.map((b) => {
        if (b.id !== batchId) return b;
        return {
          ...b,
          items: b.items.map((it) => {
            if (it.id !== itemId) return it;
            oldDesc = `${it.quantity}x ${it.name} (${it.unitPrice.toLocaleString('vi-VN')}đ)`;
            newDesc = `${updates.quantity}x ${updates.name} (${updates.unitPrice.toLocaleString('vi-VN')}đ)`;
            return {
              ...it,
              name: updates.name.trim(),
              quantity: Math.max(1, updates.quantity),
              unitPrice: Math.max(0, Math.round(updates.unitPrice)),
              note: updates.note ?? it.note,
              edited: true,
              editReason: reason,
            };
          }),
        };
      });
      const totals = calculateOrderTotals({
        batches,
        discountType: order.discountType,
        discountValue: order.discountValue,
        surchargePercent: order.surchargePercent,
      });
      const updatedOrder: Order = {
        ...order,
        batches,
        subtotal: totals.subtotal,
        surchargeAmount: totals.surchargeAmount,
        total: totals.total,
        cancelledItemsCount: totals.cancelledItemsCount,
      };
      commitLocal({ orders: stateRef.current.orders.map((o) => (o.id === orderId ? updatedOrder : o)) });
      await writeCloudDoc('orders', orderId, updatedOrder);
      await recordAudit('Sửa món', `${order.tableName} (${order.code})`, oldDesc, newDesc, reason);
      if (order.status === 'open') {
        await emitKitchenAlert(
          'edit_item',
          order.tableId,
          order.tableName,
          `${order.tableName.toUpperCase()}: ĐÃ SỬA món ${oldDesc} → ${newDesc}`,
          order.id,
          reason,
        );
        if (soundEnabledRef.current) playAlertSound();
      }
      pushToast(`Đã sửa món và thông báo cho bếp.`, 'warning');
    },
    [commitLocal, writeCloudDoc, recordAudit, emitKitchenAlert, pushToast],
  );

  // Hủy món đã gửi bếp (bắt buộc nhập lý do)
  const cancelSentItem = useCallback(
    async (orderId: string, batchId: string, itemId: string, reason: string) => {
      const order = stateRef.current.orders.find((o) => o.id === orderId);
      if (!order) return;
      let cancelledName = '';
      const batches = order.batches.map((b) => {
        if (b.id !== batchId) return b;
        return {
          ...b,
          items: b.items.map((it) => {
            if (it.id !== itemId) return it;
            cancelledName = `${it.quantity}x ${it.name}`;
            return { ...it, cancelled: true, cancelReason: reason };
          }),
        };
      });
      const totals = calculateOrderTotals({
        batches,
        discountType: order.discountType,
        discountValue: order.discountValue,
        surchargePercent: order.surchargePercent,
      });
      const updatedOrder: Order = {
        ...order,
        batches,
        subtotal: totals.subtotal,
        surchargeAmount: totals.surchargeAmount,
        total: totals.total,
        cancelledItemsCount: totals.cancelledItemsCount,
      };
      let nextTables = stateRef.current.tables;
      if (order.status === 'open') {
        const tbl = stateRef.current.tables.find((t) => t.id === order.tableId);
        if (tbl) {
          const updatedTbl = { ...tbl, status: deriveTableStatus(updatedOrder) };
          nextTables = stateRef.current.tables.map((t) => (t.id === tbl.id ? updatedTbl : t));
          await writeCloudDoc('tables', tbl.id, updatedTbl);
        }
      }
      commitLocal({
        orders: stateRef.current.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
        tables: nextTables,
      });
      await writeCloudDoc('orders', orderId, updatedOrder);
      await recordAudit('Hủy món', `${order.tableName} (${order.code})`, cancelledName, 'Đã hủy', reason);
      if (order.status === 'open') {
        await emitKitchenAlert(
          'cancel_item',
          order.tableId,
          order.tableName,
          `${order.tableName.toUpperCase()}: ĐÃ HỦY món ${cancelledName}`,
          order.id,
          reason,
        );
        if (soundEnabledRef.current) playAlertSound();
      }
      pushToast(`Đã hủy món ${cancelledName}.`, 'warning');
    },
    [commitLocal, writeCloudDoc, recordAudit, emitKitchenAlert, pushToast],
  );

  // Chỉnh sửa thông tin chung bill (giảm giá, phụ thu, số khách, ghi chú, giờ vào)
  const updateOrderMeta = useCallback(
    async (
      orderId: string,
      updates: {
        guestCount?: number;
        note?: string;
        discountType?: 'percent' | 'amount';
        discountValue?: number;
        surchargePercent?: number;
        createdAt?: string;
      },
      reason?: string,
    ) => {
      const order = stateRef.current.orders.find((o) => o.id === orderId);
      if (!order) return;
      const discountType = updates.discountType ?? order.discountType;
      const discountValue = updates.discountValue ?? order.discountValue;
      const surchargePercent = updates.surchargePercent ?? order.surchargePercent;
      const totals = calculateOrderTotals({
        batches: order.batches,
        discountType,
        discountValue,
        surchargePercent,
      });
      const updatedOrder: Order = {
        ...order,
        guestCount: updates.guestCount !== undefined ? updates.guestCount : order.guestCount,
        note: updates.note !== undefined ? updates.note : order.note,
        createdAt: updates.createdAt ?? order.createdAt,
        discountType,
        discountValue,
        surchargePercent,
        subtotal: totals.subtotal,
        surchargeAmount: totals.surchargeAmount,
        total: totals.total,
        cancelledItemsCount: totals.cancelledItemsCount,
      };
      commitLocal({ orders: stateRef.current.orders.map((o) => (o.id === orderId ? updatedOrder : o)) });
      await writeCloudDoc('orders', orderId, updatedOrder);
      await recordAudit(
        'Sửa thông tin bill',
        `${order.tableName} (${order.code})`,
        `Tổng cũ ${order.total.toLocaleString('vi-VN')}đ`,
        `Tổng mới ${updatedOrder.total.toLocaleString('vi-VN')}đ`,
        reason,
      );
    },
    [commitLocal, writeCloudDoc, recordAudit],
  );

  // Đánh dấu đã in tạm tính
  const markProvisionalPrinted = useCallback(
    async (orderId: string): Promise<Order | null> => {
      const order = stateRef.current.orders.find((o) => o.id === orderId);
      if (!order) return null;
      const now = new Date().toISOString();
      const updatedOrder: Order = { ...order, provisionalPrintedAt: now };
      const tbl = stateRef.current.tables.find((t) => t.id === order.tableId);
      let nextTables = stateRef.current.tables;
      if (tbl && order.status === 'open') {
        const updatedTbl = { ...tbl, status: deriveTableStatus(updatedOrder) };
        nextTables = stateRef.current.tables.map((t) => (t.id === tbl.id ? updatedTbl : t));
        await writeCloudDoc('tables', tbl.id, updatedTbl);
      }
      commitLocal({
        orders: stateRef.current.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
        tables: nextTables,
      });
      await writeCloudDoc('orders', orderId, updatedOrder);
      await recordAudit('In tạm tính', `${order.tableName} (${order.code})`, '', `${order.total.toLocaleString('vi-VN')}đ`);
      return updatedOrder;
    },
    [commitLocal, writeCloudDoc, recordAudit],
  );

  // Thanh toán & đóng bàn
  const completePayment = useCallback(
    async (orderId: string, payments: PaymentEntry[]): Promise<Order | null> => {
      const order = stateRef.current.orders.find((o) => o.id === orderId);
      if (!order) return null;
      const now = new Date().toISOString();
      const updatedOrder: Order = {
        ...order,
        status: 'paid',
        closedAt: now,
        payments,
      };
      const tbl = stateRef.current.tables.find((t) => t.id === order.tableId);
      let nextTables = stateRef.current.tables;
      if (tbl && tbl.currentOrderId === order.id) {
        const emptyTbl: TableInfo = { ...tbl, status: 'empty', currentOrderId: null };
        nextTables = stateRef.current.tables.map((t) => (t.id === tbl.id ? emptyTbl : t));
        await writeCloudDoc('tables', tbl.id, emptyTbl);
      }
      commitLocal({
        orders: stateRef.current.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
        tables: nextTables,
      });
      await writeCloudDoc('orders', orderId, updatedOrder);
      const pmDesc = payments
        .map((p) => `${p.method === 'cash' ? 'Tiền mặt' : p.method === 'transfer' ? 'CK' : 'Thẻ'}: ${p.amount.toLocaleString('vi-VN')}đ`)
        .join(' + ');
      await recordAudit('Thanh toán', `${order.tableName} (${order.code})`, 'Đang mở', pmDesc);
      pushToast(`Đã thanh toán ${order.tableName} — ${order.total.toLocaleString('vi-VN')}đ`, 'success');
      return updatedOrder;
    },
    [commitLocal, writeCloudDoc, recordAudit, pushToast],
  );

  // Hủy toàn bộ bàn / hóa đơn
  const cancelOrder = useCallback(
    async (orderId: string, reason: string) => {
      const order = stateRef.current.orders.find((o) => o.id === orderId);
      if (!order) return;
      const updatedOrder: Order = {
        ...order,
        status: 'cancelled',
        closedAt: new Date().toISOString(),
        note: `${order.note ? order.note + ' | ' : ''}Lý do hủy: ${reason}`,
      };
      const tbl = stateRef.current.tables.find((t) => t.id === order.tableId);
      let nextTables = stateRef.current.tables;
      if (tbl && tbl.currentOrderId === order.id) {
        const emptyTbl: TableInfo = { ...tbl, status: 'empty', currentOrderId: null };
        nextTables = stateRef.current.tables.map((t) => (t.id === tbl.id ? emptyTbl : t));
        await writeCloudDoc('tables', tbl.id, emptyTbl);
      }
      commitLocal({
        orders: stateRef.current.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
        tables: nextTables,
      });
      await writeCloudDoc('orders', orderId, updatedOrder);
      await recordAudit('Hủy bàn/hóa đơn', `${order.tableName} (${order.code})`, 'Đang mở', 'Đã hủy', reason);
      await emitKitchenAlert('cancel_item', order.tableId, order.tableName, `${order.tableName.toUpperCase()}: ĐÃ HỦY TOÀN BỘ BÀN`, order.id, reason);
      pushToast(`Đã hủy bàn ${order.tableName}.`, 'warning');
    },
    [commitLocal, writeCloudDoc, recordAudit, emitKitchenAlert, pushToast],
  );

  // Mở lại bill đã thanh toán (chỉ Admin)
  const reopenPaidOrder = useCallback(
    async (orderId: string, reason: string) => {
      const order = stateRef.current.orders.find((o) => o.id === orderId);
      if (!order) return;
      const updatedOrder: Order = { ...order, status: 'open' };
      commitLocal({ orders: stateRef.current.orders.map((o) => (o.id === orderId ? updatedOrder : o)) });
      await writeCloudDoc('orders', orderId, updatedOrder);
      await recordAudit('Mở lại bill đã thanh toán', `${order.tableName} (${order.code})`, 'Đã thanh toán', 'Đang sửa', reason);
    },
    [commitLocal, writeCloudDoc, recordAudit],
  );

  // Đổi bàn
  const transferTable = useCallback(
    async (fromTableId: string, toTableId: string) => {
      const fromTbl = stateRef.current.tables.find((t) => t.id === fromTableId);
      const toTbl = stateRef.current.tables.find((t) => t.id === toTableId);
      if (!fromTbl || !toTbl) return { ok: false, error: 'Không tìm thấy bàn.' };
      if (!fromTbl.currentOrderId) return { ok: false, error: 'Bàn nguồn chưa có khách.' };
      if (toTbl.currentOrderId) return { ok: false, error: `${toTbl.name} đang có khách. Hãy dùng chức năng Gộp bàn.` };
      const order = stateRef.current.orders.find((o) => o.id === fromTbl.currentOrderId);
      if (!order) return { ok: false, error: 'Không tìm thấy hóa đơn.' };

      const updatedOrder: Order = { ...order, tableId: toTbl.id, tableName: toTbl.name };
      const newFrom: TableInfo = { ...fromTbl, status: 'empty', currentOrderId: null };
      const newTo: TableInfo = { ...toTbl, status: deriveTableStatus(updatedOrder), currentOrderId: updatedOrder.id };

      commitLocal({
        orders: stateRef.current.orders.map((o) => (o.id === order.id ? updatedOrder : o)),
        tables: stateRef.current.tables.map((t) => (t.id === fromTbl.id ? newFrom : t.id === toTbl.id ? newTo : t)),
      });
      await writeCloudDoc('orders', updatedOrder.id, updatedOrder);
      await writeCloudDoc('tables', newFrom.id, newFrom);
      await writeCloudDoc('tables', newTo.id, newTo);
      await recordAudit('Đổi bàn', order.code, fromTbl.name, toTbl.name);
      await emitKitchenAlert('edit_item', toTbl.id, toTbl.name, `ĐỔI BÀN: ${fromTbl.name} → ${toTbl.name}`, order.id);
      pushToast(`Đã chuyển từ ${fromTbl.name} sang ${toTbl.name}.`, 'success');
      return { ok: true };
    },
    [commitLocal, writeCloudDoc, recordAudit, emitKitchenAlert, pushToast],
  );

  // Gộp bàn
  const mergeTables = useCallback(
    async (sourceTableId: string, targetTableId: string) => {
      if (sourceTableId === targetTableId) return { ok: false, error: 'Vui lòng chọn 2 bàn khác nhau.' };
      const srcTbl = stateRef.current.tables.find((t) => t.id === sourceTableId);
      const dstTbl = stateRef.current.tables.find((t) => t.id === targetTableId);
      if (!srcTbl?.currentOrderId || !dstTbl?.currentOrderId) {
        return { ok: false, error: 'Cả 2 bàn phải đang có hóa đơn mở.' };
      }
      const srcOrder = stateRef.current.orders.find((o) => o.id === srcTbl.currentOrderId);
      const dstOrder = stateRef.current.orders.find((o) => o.id === dstTbl.currentOrderId);
      if (!srcOrder || !dstOrder) return { ok: false, error: 'Không tìm thấy hóa đơn để gộp.' };

      const mergedBatches: OrderBatch[] = [
        ...dstOrder.batches,
        ...srcOrder.batches.map((b, idx) => ({
          ...b,
          batchNumber: dstOrder.batches.length + idx + 1,
        })),
      ];
      const totals = calculateOrderTotals({
        batches: mergedBatches,
        discountType: dstOrder.discountType,
        discountValue: dstOrder.discountValue,
        surchargePercent: dstOrder.surchargePercent,
      });
      const updatedDst: Order = {
        ...dstOrder,
        guestCount: (dstOrder.guestCount || 0) + (srcOrder.guestCount || 0) || undefined,
        note: [dstOrder.note, srcOrder.note ? `(Từ ${srcTbl.name}: ${srcOrder.note})` : ''].filter(Boolean).join(' '),
        batches: mergedBatches,
        subtotal: totals.subtotal,
        surchargeAmount: totals.surchargeAmount,
        total: totals.total,
        cancelledItemsCount: totals.cancelledItemsCount,
      };
      const cancelledSrc: Order = {
        ...srcOrder,
        status: 'cancelled',
        closedAt: new Date().toISOString(),
        note: `Đã gộp vào ${dstTbl.name} (${dstOrder.code})`,
      };
      const emptySrc: TableInfo = { ...srcTbl, status: 'empty', currentOrderId: null };
      const updatedDstTbl: TableInfo = { ...dstTbl, status: deriveTableStatus(updatedDst), currentOrderId: updatedDst.id };

      commitLocal({
        orders: stateRef.current.orders.map((o) =>
          o.id === updatedDst.id ? updatedDst : o.id === cancelledSrc.id ? cancelledSrc : o,
        ),
        tables: stateRef.current.tables.map((t) =>
          t.id === emptySrc.id ? emptySrc : t.id === updatedDstTbl.id ? updatedDstTbl : t,
        ),
      });
      await writeCloudDoc('orders', updatedDst.id, updatedDst);
      await writeCloudDoc('orders', cancelledSrc.id, cancelledSrc);
      await writeCloudDoc('tables', emptySrc.id, emptySrc);
      await writeCloudDoc('tables', updatedDstTbl.id, updatedDstTbl);
      await recordAudit('Gộp bàn', `${srcTbl.name} → ${dstTbl.name}`, srcOrder.code, dstOrder.code);
      pushToast(`Đã gộp ${srcTbl.name} vào ${dstTbl.name}.`, 'success');
      return { ok: true };
    },
    [commitLocal, writeCloudDoc, recordAudit, pushToast],
  );

  // Tách / chuyển một số món sang bàn khác
  const splitItemsToTable = useCallback(
    async (sourceOrderId: string, targetTableId: string, selectedItemIds: string[]) => {
      if (selectedItemIds.length === 0) return { ok: false, error: 'Chưa chọn món cần chuyển.' };
      const srcOrder = stateRef.current.orders.find((o) => o.id === sourceOrderId);
      const dstTbl = stateRef.current.tables.find((t) => t.id === targetTableId);
      if (!srcOrder || !dstTbl) return { ok: false, error: 'Không tìm thấy đơn hoặc bàn đích.' };
      if (dstTbl.id === srcOrder.tableId) return { ok: false, error: 'Hãy chọn bàn khác bàn hiện tại.' };

      const idSet = new Set(selectedItemIds);
      const movedItems: OrderItem[] = [];
      const remainingBatches: OrderBatch[] = srcOrder.batches
        .map((b) => {
          const kept = b.items.filter((it) => {
            if (idSet.has(it.id) && !it.cancelled) {
              movedItems.push({ ...it });
              return false;
            }
            return true;
          });
          return { ...b, items: kept };
        })
        .filter((b) => b.items.length > 0);

      if (movedItems.length === 0) return { ok: false, error: 'Không có món hợp lệ để chuyển.' };

      const now = new Date().toISOString();
      const existingDstOrder = dstTbl.currentOrderId
        ? stateRef.current.orders.find((o) => o.id === dstTbl.currentOrderId && o.status === 'open')
        : undefined;

      let updatedDstOrder: Order;
      if (existingDstOrder) {
        const b: OrderBatch = {
          id: makeId('bt'),
          batchNumber: existingDstOrder.batches.length + 1,
          sentAt: now,
          staffName: currentUser?.displayName || 'Nhân viên',
          type: 'edited',
          items: movedItems,
        };
        const batches = [...existingDstOrder.batches, b];
        const t = calculateOrderTotals({
          batches,
          discountType: existingDstOrder.discountType,
          discountValue: existingDstOrder.discountValue,
          surchargePercent: existingDstOrder.surchargePercent,
        });
        updatedDstOrder = {
          ...existingDstOrder,
          batches,
          subtotal: t.subtotal,
          surchargeAmount: t.surchargeAmount,
          total: t.total,
          cancelledItemsCount: t.cancelledItemsCount,
        };
      } else {
        const b: OrderBatch = {
          id: makeId('bt'),
          batchNumber: 1,
          sentAt: now,
          staffName: currentUser?.displayName || 'Nhân viên',
          type: 'new',
          items: movedItems,
        };
        const surchargePercent = stateRef.current.settings.surchargePercent || 0;
        const t = calculateOrderTotals({
          batches: [b],
          discountType: 'amount',
          discountValue: 0,
          surchargePercent,
        });
        updatedDstOrder = {
          id: makeId('ord'),
          code: makeOrderCode(),
          tableId: dstTbl.id,
          tableName: dstTbl.name,
          staffName: currentUser?.displayName || 'Nhân viên',
          createdAt: now,
          status: 'open',
          batches: [b],
          discountType: 'amount',
          discountValue: 0,
          surchargePercent,
          subtotal: t.subtotal,
          surchargeAmount: t.surchargeAmount,
          total: t.total,
          payments: [],
        };
      }

      const srcTotals = calculateOrderTotals({
        batches: remainingBatches,
        discountType: srcOrder.discountType,
        discountValue: srcOrder.discountValue,
        surchargePercent: srcOrder.surchargePercent,
      });
      const srcHasActive = remainingBatches.some((b) => b.items.some((it) => !it.cancelled));
      const updatedSrcOrder: Order = {
        ...srcOrder,
        batches: remainingBatches,
        status: srcHasActive ? 'open' : 'cancelled',
        closedAt: srcHasActive ? undefined : now,
        subtotal: srcTotals.subtotal,
        surchargeAmount: srcTotals.surchargeAmount,
        total: srcTotals.total,
        cancelledItemsCount: srcTotals.cancelledItemsCount,
      };

      const srcTbl = stateRef.current.tables.find((t) => t.id === srcOrder.tableId);
      const nextTables = stateRef.current.tables.map((t) => {
        if (srcTbl && t.id === srcTbl.id) {
          return srcHasActive
            ? { ...t, status: deriveTableStatus(updatedSrcOrder) }
            : { ...t, status: 'empty' as TableStatus, currentOrderId: null };
        }
        if (t.id === dstTbl.id) {
          return { ...t, status: deriveTableStatus(updatedDstOrder), currentOrderId: updatedDstOrder.id };
        }
        return t;
      });

      const nextOrders = existingDstOrder
        ? stateRef.current.orders.map((o) =>
            o.id === updatedSrcOrder.id ? updatedSrcOrder : o.id === updatedDstOrder.id ? updatedDstOrder : o,
          )
        : [
            updatedDstOrder,
            ...stateRef.current.orders.map((o) => (o.id === updatedSrcOrder.id ? updatedSrcOrder : o)),
          ];

      commitLocal({ orders: nextOrders, tables: nextTables });
      await writeCloudDoc('orders', updatedSrcOrder.id, updatedSrcOrder);
      await writeCloudDoc('orders', updatedDstOrder.id, updatedDstOrder);
      if (srcTbl) await writeCloudDoc('tables', srcTbl.id, nextTables.find((t) => t.id === srcTbl.id)!);
      await writeCloudDoc('tables', dstTbl.id, nextTables.find((t) => t.id === dstTbl.id)!);

      await recordAudit(
        'Tách/chuyển món',
        `${srcOrder.tableName} → ${dstTbl.name}`,
        movedItems.map((i) => `${i.quantity}x ${i.name}`).join(', '),
        updatedDstOrder.code,
      );
      pushToast(`Đã chuyển ${movedItems.length} món sang ${dstTbl.name}.`, 'success');
      return { ok: true };
    },
    [currentUser, commitLocal, writeCloudDoc, recordAudit, pushToast],
  );

  // Xác nhận đã đọc cảnh báo bếp
  const acknowledgeAlert = useCallback(
    async (alertId: string) => {
      const target = stateRef.current.kitchenAlerts.find((a) => a.id === alertId);
      if (!target) return;
      const updated = { ...target, acknowledged: true };
      commitLocal({
        kitchenAlerts: stateRef.current.kitchenAlerts.map((a) => (a.id === alertId ? updated : a)),
      });
      await writeCloudDoc('kitchenAlerts', alertId, updated);
    },
    [commitLocal, writeCloudDoc],
  );

  const acknowledgeAllAlerts = useCallback(async () => {
    const unread = stateRef.current.kitchenAlerts.filter((a) => !a.acknowledged);
    const next = stateRef.current.kitchenAlerts.map((a) => ({ ...a, acknowledged: true }));
    commitLocal({ kitchenAlerts: next });
    for (const a of unread) {
      await writeCloudDoc('kitchenAlerts', a.id, { ...a, acknowledged: true });
    }
  }, [commitLocal, writeCloudDoc]);

  // Cài đặt quán
  const saveSettings = useCallback(
    async (updates: Partial<RestaurantSettings>) => {
      const next: RestaurantSettings = {
        ...stateRef.current.settings,
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      commitLocal({ settings: next });
      await writeCloudDoc('settings', 'default', next);
      await recordAudit('Cập nhật thông tin quán', next.name);
      pushToast('Đã lưu thông tin quán.', 'success');
    },
    [commitLocal, writeCloudDoc, recordAudit, pushToast],
  );

  // Quản lý menu
  const upsertMenuItem = useCallback(
    async (item: MenuItem) => {
      const exists = stateRef.current.menuItems.some((m) => m.id === item.id);
      const next = exists
        ? stateRef.current.menuItems.map((m) => (m.id === item.id ? item : m))
        : [...stateRef.current.menuItems, item];
      commitLocal({ menuItems: next });
      await writeCloudDoc('menuItems', item.id, item);
      await recordAudit(exists ? 'Sửa món menu' : 'Thêm món menu', item.name);
      pushToast(`Đã lưu món "${item.name}".`, 'success');
    },
    [commitLocal, writeCloudDoc, recordAudit, pushToast],
  );

  const deleteMenuItem = useCallback(
    async (itemId: string) => {
      const target = stateRef.current.menuItems.find((m) => m.id === itemId);
      commitLocal({ menuItems: stateRef.current.menuItems.filter((m) => m.id !== itemId) });
      await deleteCloudDoc('menuItems', itemId);
      if (target) await recordAudit('Xóa món menu', target.name);
      pushToast('Đã xóa món khỏi thực đơn.', 'info');
    },
    [commitLocal, deleteCloudDoc, recordAudit, pushToast],
  );

  const toggleOutOfStock = useCallback(
    async (itemId: string) => {
      const target = stateRef.current.menuItems.find((m) => m.id === itemId);
      if (!target) return;
      const updated = { ...target, outOfStock: !target.outOfStock };
      commitLocal({
        menuItems: stateRef.current.menuItems.map((m) => (m.id === itemId ? updated : m)),
      });
      await writeCloudDoc('menuItems', itemId, updated);
      pushToast(updated.outOfStock ? `Đã đánh dấu HẾT MÓN: ${target.name}` : `Đã mở lại món: ${target.name}`, 'info');
    },
    [commitLocal, writeCloudDoc, pushToast],
  );

  // Quản lý danh mục
  const upsertCategory = useCallback(
    async (cat: Category) => {
      const exists = stateRef.current.categories.some((c) => c.id === cat.id);
      const next = exists
        ? stateRef.current.categories.map((c) => (c.id === cat.id ? cat : c))
        : [...stateRef.current.categories, cat];
      commitLocal({ categories: next });
      await writeCloudDoc('categories', cat.id, cat);
    },
    [commitLocal, writeCloudDoc],
  );

  const deleteCategory = useCallback(
    async (categoryId: string) => {
      commitLocal({ categories: stateRef.current.categories.filter((c) => c.id !== categoryId) });
      await deleteCloudDoc('categories', categoryId);
    },
    [commitLocal, deleteCloudDoc],
  );

  // Quản lý bàn
  const upsertTable = useCallback(
    async (table: TableInfo) => {
      const exists = stateRef.current.tables.some((t) => t.id === table.id);
      const next = exists
        ? stateRef.current.tables.map((t) => (t.id === table.id ? table : t))
        : [...stateRef.current.tables, table];
      commitLocal({ tables: next });
      await writeCloudDoc('tables', table.id, table);
      await recordAudit(exists ? 'Sửa bàn' : 'Thêm bàn', table.name);
      pushToast(`Đã lưu ${table.name}.`, 'success');
    },
    [commitLocal, writeCloudDoc, recordAudit, pushToast],
  );

  const deleteTable = useCallback(
    async (tableId: string) => {
      const target = stateRef.current.tables.find((t) => t.id === tableId);
      if (!target) return { ok: false, error: 'Không tìm thấy bàn.' };
      if (target.currentOrderId) return { ok: false, error: 'Không thể xóa bàn đang có khách.' };
      commitLocal({ tables: stateRef.current.tables.filter((t) => t.id !== tableId) });
      await deleteCloudDoc('tables', tableId);
      await recordAudit('Xóa bàn', target.name);
      pushToast(`Đã xóa ${target.name}.`, 'info');
      return { ok: true };
    },
    [commitLocal, deleteCloudDoc, recordAudit, pushToast],
  );

  // Quản lý nhân viên
  const upsertStaffUser = useCallback(
    async (payload: {
      id?: string;
      username: string;
      displayName: string;
      role: UserRole;
      active: boolean;
      newPassword?: string;
      newPin?: string;
    }) => {
      if (currentUser?.role === 'password_viewer') {
        return { ok: false, error: 'Tài khoản này chỉ có quyền xem mật khẩu.' };
      }
      const cleanUsername = payload.username.trim().toLowerCase();
      if (!cleanUsername || !payload.displayName.trim()) {
        return { ok: false, error: 'Vui lòng nhập đầy đủ tên đăng nhập và họ tên.' };
      }
      if (cleanUsername === 'botnguyen') {
        return { ok: false, error: 'Tên đăng nhập này được hệ thống bảo vệ cho tài khoản khôi phục.' };
      }
      const dup = stateRef.current.staffUsers.find(
        (u) => u.username.toLowerCase() === cleanUsername && u.id !== payload.id,
      );
      if (dup) return { ok: false, error: 'Tên đăng nhập này đã tồn tại.' };

      const existing = payload.id ? stateRef.current.staffUsers.find((u) => u.id === payload.id) : undefined;
      if (existing?.role === 'password_viewer') {
        return { ok: false, error: 'Không thể chỉnh sửa tài khoản khôi phục mật khẩu.' };
      }
      const hasNewPassword = Boolean(payload.newPassword && payload.newPassword.trim().length > 0);
      const effectivePassword = hasNewPassword ? payload.newPassword!.trim() : '123456';
      const passwordHash = hasNewPassword
        ? await hashSecret(effectivePassword)
        : existing?.passwordHash || (await hashSecret('123456'));
      const recoveryPasswordEnc = hasNewPassword
        ? encodeRecoverySecret(effectivePassword)
        : existing?.recoveryPasswordEnc || encodeRecoverySecret('123456');

      const hasNewPin = Boolean(payload.newPin && /^\d{4,6}$/.test(payload.newPin.trim()));
      const pinHash = hasNewPin ? await hashSecret(payload.newPin!.trim()) : existing?.pinHash;
      const recoveryPinEnc = hasNewPin
        ? encodeRecoverySecret(payload.newPin!.trim())
        : existing?.recoveryPinEnc;

      const user: StaffUser = {
        id: existing?.id || makeId('u'),
        username: cleanUsername,
        displayName: payload.displayName.trim(),
        role: payload.role === 'password_viewer' ? 'waiter' : payload.role,
        active: payload.active,
        passwordHash,
        pinHash,
        recoveryPasswordEnc,
        recoveryPinEnc,
        mustChangePassword: existing ? existing.mustChangePassword : false,
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      const next = existing
        ? stateRef.current.staffUsers.map((u) => (u.id === user.id ? user : u))
        : [...stateRef.current.staffUsers, user];
      commitLocal({ staffUsers: next });
      await writeCloudDoc('staffUsers', user.id, user);
      await recordAudit(existing ? 'Sửa nhân viên' : 'Tạo nhân viên', `${user.displayName} (${user.role})`);
      pushToast(`Đã lưu tài khoản ${user.displayName}.`, 'success');
      return { ok: true };
    },
    [currentUser, commitLocal, writeCloudDoc, recordAudit, pushToast],
  );

  const toggleStaffActive = useCallback(
    async (userId: string) => {
      if (currentUser?.role === 'password_viewer') return;
      const target = stateRef.current.staffUsers.find((u) => u.id === userId);
      if (!target) return;
      if (target.role === 'password_viewer') {
        pushToast('Không thể khóa tài khoản khôi phục mật khẩu.', 'warning');
        return;
      }
      if (target.id === currentUser?.id) {
        pushToast('Không thể tự khóa tài khoản đang đăng nhập.', 'warning');
        return;
      }
      const updated = { ...target, active: !target.active };
      commitLocal({
        staffUsers: stateRef.current.staffUsers.map((u) => (u.id === userId ? updated : u)),
      });
      await writeCloudDoc('staffUsers', userId, updated);
      await recordAudit(updated.active ? 'Mở khóa nhân viên' : 'Khóa nhân viên', target.displayName);
    },
    [currentUser, commitLocal, writeCloudDoc, recordAudit, pushToast],
  );

  const resetStaffPassword = useCallback(
    async (userId: string, newPassword: string) => {
      if (currentUser?.role === 'password_viewer') return;
      const target = stateRef.current.staffUsers.find((u) => u.id === userId);
      if (!target) return;
      if (target.role === 'password_viewer') {
        pushToast('Không thể đặt lại tài khoản khôi phục mật khẩu.', 'warning');
        return;
      }
      const isPin = /^\d{4,6}$/.test(newPassword);
      const updated: StaffUser = {
        ...target,
        passwordHash: await hashSecret(newPassword),
        recoveryPasswordEnc: encodeRecoverySecret(newPassword),
        pinHash: isPin ? await hashSecret(newPassword) : target.pinHash,
        recoveryPinEnc: isPin ? encodeRecoverySecret(newPassword) : target.recoveryPinEnc,
      };
      commitLocal({
        staffUsers: stateRef.current.staffUsers.map((u) => (u.id === userId ? updated : u)),
      });
      await writeCloudDoc('staffUsers', userId, updated);
      await recordAudit('Đặt lại mật khẩu', target.displayName);
      pushToast(`Đã đặt lại mật khẩu cho ${target.displayName}.`, 'success');
    },
    [currentUser, commitLocal, writeCloudDoc, recordAudit, pushToast],
  );

  // Chốt ca / Chốt ngày
  const saveShiftClose = useCallback(
    async (data: Omit<ShiftClose, 'id' | 'createdAt' | 'staffName'>) => {
      const sc: ShiftClose = {
        id: makeId('shift'),
        dateKey: data.dateKey || getDateKeyVN(),
        staffName: currentUser?.displayName || 'Admin',
        billCount: data.billCount,
        totalRevenue: data.totalRevenue,
        cashTotal: data.cashTotal,
        transferTotal: data.transferTotal,
        cardTotal: data.cardTotal,
        note: data.note || '',
        createdAt: new Date().toISOString(),
      };
      commitLocal({ shiftCloses: [sc, ...stateRef.current.shiftCloses] });
      await writeCloudDoc('shiftCloses', sc.id, sc);
      await recordAudit('Chốt ca / Chốt ngày', sc.dateKey, '', `${sc.totalRevenue.toLocaleString('vi-VN')}đ (${sc.billCount} bill)`);
      pushToast('Đã lưu biên bản chốt ca.', 'success');
    },
    [currentUser, commitLocal, writeCloudDoc, recordAudit, pushToast],
  );

  // Sao lưu / khôi phục JSON
  const exportBackupJSON = useCallback((): POSBackupData => {
    const s = stateRef.current;
    return {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      settings: s.settings,
      staffUsers: s.staffUsers,
      categories: s.categories,
      menuItems: s.menuItems,
      tables: s.tables,
      orders: s.orders,
      auditLogs: s.auditLogs,
      shiftCloses: s.shiftCloses,
    };
  }, []);

  const importBackupJSON = useCallback(
    async (data: POSBackupData) => {
      if (!data || !Array.isArray(data.menuItems) || !Array.isArray(data.tables)) {
        return { ok: false, error: 'File sao lưu không hợp lệ.' };
      }
      const nextSettings = data.settings || stateRef.current.settings;
      const nextStaff = data.staffUsers?.length ? data.staffUsers : stateRef.current.staffUsers;
      const nextCategories = data.categories?.length ? data.categories : stateRef.current.categories;
      const nextMenuItems = data.menuItems;
      const nextTables = data.tables;
      const nextOrders = data.orders || [];
      const nextAuditLogs = data.auditLogs || [];
      const nextShiftCloses = data.shiftCloses || [];

      commitLocal({
        settings: nextSettings,
        staffUsers: nextStaff,
        categories: nextCategories,
        menuItems: nextMenuItems,
        tables: nextTables,
        orders: nextOrders,
        auditLogs: nextAuditLogs,
        shiftCloses: nextShiftCloses,
      });

      // Đồng bộ toàn bộ dữ liệu đã khôi phục lên Firebase Firestore nếu đang kết nối Cloud
      if (syncMode === 'firebase' && auth.currentUser) {
        try {
          const ops: { col: string; id: string; docData: unknown }[] = [
            { col: 'settings', id: 'default', docData: nextSettings },
            ...nextStaff.map((u) => ({ col: 'staffUsers', id: u.id, docData: u })),
            ...nextCategories.map((c) => ({ col: 'categories', id: c.id, docData: c })),
            ...nextMenuItems.map((m) => ({ col: 'menuItems', id: m.id, docData: m })),
            ...nextTables.map((t) => ({ col: 'tables', id: t.id, docData: t })),
            ...nextOrders.map((o) => ({ col: 'orders', id: o.id, docData: o })),
            ...nextAuditLogs.slice(0, 200).map((l) => ({ col: 'auditLogs', id: l.id, docData: l })),
            ...nextShiftCloses.slice(0, 100).map((s) => ({ col: 'shiftCloses', id: s.id, docData: s })),
          ];
          const CHUNK_SIZE = 400;
          for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
            const batch = writeBatch(db);
            for (const op of ops.slice(i, i + CHUNK_SIZE)) {
              batch.set(doc(db, wsPath(op.col), op.id), stripUndefined(op.docData));
            }
            await batch.commit();
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `${wsPath('backup_restore')}`);
          pushToast('Đã khôi phục cục bộ nhưng chưa đồng bộ hết lên Firebase.', 'warning');
          return { ok: false, error: 'Lỗi đồng bộ dữ liệu lên Firebase Cloud.' };
        }
      }

      await recordAudit('Khôi phục dữ liệu JSON', data.exportedAt || '');
      pushToast(
        syncMode === 'firebase'
          ? 'Đã khôi phục và đồng bộ dữ liệu lên Firebase Cloud.'
          : 'Đã khôi phục dữ liệu thành công.',
        'success',
      );
      return { ok: true };
    },
    [commitLocal, recordAudit, pushToast, syncMode, wsPath],
  );

  // Tạo dữ liệu hóa đơn mẫu CHỈ KHI người dùng bấm nút trong Admin để xem thử báo cáo
  const seedSampleBillsForReport = useCallback(async () => {
    const now = new Date();
    const samples: Order[] = [];
    const pick = [
      { name: 'Lẩu gà lá é (250K)', price: 250000, cat: 'lau-ga-la-e' },
      { name: 'Bò tảng trứng muối', price: 119000, cat: 'bo-nuong' },
      { name: 'Combo hàu (12 con / 6 vị)', price: 79000, cat: 'combo-hau' },
      { name: 'Ốc hương bơ tỏi', price: 79000, cat: 'oc-huong' },
      { name: 'Tôm sống sốt thái', price: 129000, cat: 'tom' },
      { name: 'Sụn gà cháy tỏi', price: 89000, cat: 'mon-chien' },
      { name: 'Mì xào bò', price: 89000, cat: 'mi-xao' },
      { name: 'Gỏi bò tái chanh', price: 129000, cat: 'mon-goi' },
      { name: 'Cơm chiên muối é', price: 79000, cat: 'com-chien' },
    ];
    for (let dayOffset = 0; dayOffset < 6; dayOffset++) {
      const count = dayOffset === 0 ? 4 : 2;
      for (let j = 0; j < count; j++) {
        const dt = new Date(now);
        dt.setDate(dt.getDate() - dayOffset);
        dt.setHours(17 + ((j * 2) % 5), 10 + j * 12, 0, 0);
        const item1 = pick[(dayOffset + j) % pick.length];
        const item2 = pick[(dayOffset + j + 2) % pick.length];
        const items: OrderItem[] = [
          { id: makeId('oi'), name: item1.name, categoryId: item1.cat, quantity: 1, unitPrice: item1.price, done: true, doneAt: dt.toISOString() },
          { id: makeId('oi'), name: item2.name, categoryId: item2.cat, quantity: 1 + (j % 2), unitPrice: item2.price, done: true, doneAt: dt.toISOString() },
        ];
        const batch: OrderBatch = {
          id: makeId('bt'),
          batchNumber: 1,
          sentAt: dt.toISOString(),
          staffName: j % 2 === 0 ? 'Nhân viên phục vụ' : 'Thu ngân ca tối',
          type: 'new',
          items,
        };
        const totals = calculateOrderTotals({ batches: [batch], discountType: 'amount', discountValue: 0, surchargePercent: 0 });
        const method: PaymentEntry['method'] = j % 3 === 0 ? 'cash' : j % 3 === 1 ? 'transfer' : 'card';
        const o: Order = {
          id: makeId('ord_demo'),
          code: `PTDEMO-${dayOffset}${j}`,
          tableId: `ban_${(j % 8) + 1}`,
          tableName: `Bàn ${(j % 8) + 1}`,
          staffName: batch.staffName,
          createdAt: dt.toISOString(),
          closedAt: new Date(dt.getTime() + 50 * 60000).toISOString(),
          guestCount: 2 + (j % 4),
          status: 'paid',
          batches: [batch],
          discountType: 'amount',
          discountValue: 0,
          surchargePercent: 0,
          surchargeAmount: 0,
          subtotal: totals.subtotal,
          total: totals.total,
          payments: [{ method, amount: totals.total }],
        };
        samples.push(o);
      }
    }
    commitLocal({ orders: [...samples, ...stateRef.current.orders] });
    for (const o of samples) {
      await writeCloudDoc('orders', o.id, o);
    }
    pushToast(`Đã tạo ${samples.length} hóa đơn mẫu để xem thử báo cáo.`, 'success');
  }, [commitLocal, writeCloudDoc, pushToast]);

  // Xóa sạch toàn bộ hóa đơn mẫu (id ord_demo_* hoặc mã PTDEMO-*), giữ nguyên bill thật của quán
  const clearSampleBills = useCallback(async (): Promise<number> => {
    const isSample = (o: Order) => o.id.startsWith('ord_demo_') || o.code.startsWith('PTDEMO-');
    const samplesToDelete = stateRef.current.orders.filter(isSample);
    if (samplesToDelete.length === 0) {
      pushToast('Hiện không có bill mẫu nào để xóa.', 'info');
      return 0;
    }
    const remaining = stateRef.current.orders.filter((o) => !isSample(o));
    commitLocal({ orders: remaining });

    if (syncMode === 'firebase' && auth.currentUser) {
      try {
        const CHUNK_SIZE = 400;
        for (let i = 0; i < samplesToDelete.length; i += CHUNK_SIZE) {
          const batch = writeBatch(db);
          for (const o of samplesToDelete.slice(i, i + CHUNK_SIZE)) {
            batch.delete(doc(db, wsPath('orders'), o.id));
          }
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, wsPath('orders'));
        pushToast('Đã xóa bill mẫu trên máy nhưng chưa xóa hết trên Firebase.', 'warning');
        return samplesToDelete.length;
      }
    }

    await recordAudit('Xóa bill mẫu', `${samplesToDelete.length} hóa đơn mẫu`);
    pushToast(`Đã xóa sạch ${samplesToDelete.length} hóa đơn mẫu (giữ nguyên bill thật).`, 'success');
    return samplesToDelete.length;
  }, [commitLocal, syncMode, wsPath, recordAudit, pushToast]);

  // Nạp các danh mục & món Bia, Nước Ngọt, Thuốc Lá còn thiếu (bỏ qua mục trùng id hoặc tên, không ghi đè giá cũ)
  const seedDrinksAndTobacco = useCallback(async (): Promise<{
    addedCategories: number;
    addedItems: number;
  }> => {
    const targetCatIds = new Set<string>(DRINKS_TOBACCO_CATEGORY_IDS);
    const seedCats = DEFAULT_CATEGORIES.filter((c) => targetCatIds.has(c.id));
    const seedItems = DEFAULT_MENU_ITEMS.filter((m) => targetCatIds.has(m.categoryId));

    let existingCats = [...stateRef.current.categories];
    let existingItems = [...stateRef.current.menuItems];

    const isCloud = syncMode === 'firebase' && Boolean(auth.currentUser);
    if (isCloud) {
      const [catSnap, itemSnap] = await Promise.all([
        getDocs(collection(db, wsPath('categories'))),
        getDocs(collection(db, wsPath('menuItems'))),
      ]);
      existingCats = catSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }));
      existingItems = itemSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MenuItem, 'id'>) }));
    }

    const catById = new Set(existingCats.map((c) => c.id));
    const catIdByName = new Map(existingCats.map((c) => [c.name.trim().toLowerCase(), c.id]));

    const resolvedCatId = new Map<string, string>();
    const catsToAdd: Category[] = [];
    for (const c of seedCats) {
      const nameKey = c.name.trim().toLowerCase();
      if (catById.has(c.id)) {
        resolvedCatId.set(c.id, c.id);
      } else if (catIdByName.has(nameKey)) {
        resolvedCatId.set(c.id, catIdByName.get(nameKey)!);
      } else {
        catsToAdd.push({ id: c.id, name: c.name, order: c.order });
        resolvedCatId.set(c.id, c.id);
        catById.add(c.id);
        catIdByName.set(nameKey, c.id);
      }
    }

    const itemById = new Set(existingItems.map((m) => m.id));
    const itemByName = new Set(existingItems.map((m) => m.name.trim().toLowerCase()));
    const itemsToAdd: MenuItem[] = [];
    for (const m of seedItems) {
      const nameKey = m.name.trim().toLowerCase();
      if (itemById.has(m.id) || itemByName.has(nameKey)) continue;
      itemsToAdd.push({
        ...m,
        categoryId: resolvedCatId.get(m.categoryId) || m.categoryId,
      });
      itemById.add(m.id);
      itemByName.add(nameKey);
    }

    if (catsToAdd.length === 0 && itemsToAdd.length === 0) {
      pushToast('Tất cả danh mục và món Bia, Nước Ngọt, Thuốc Lá đã có sẵn.', 'info');
      return { addedCategories: 0, addedItems: 0 };
    }

    if (isCloud) {
      const batch = writeBatch(db);
      for (const c of catsToAdd) {
        batch.set(doc(db, wsPath('categories'), c.id), stripUndefined({ id: c.id, name: c.name, order: c.order }));
      }
      for (const m of itemsToAdd) {
        batch.set(doc(db, wsPath('menuItems'), m.id), stripUndefined(m));
      }
      await batch.commit();
    }

    commitLocal({
      categories: [...existingCats, ...catsToAdd],
      menuItems: [...existingItems, ...itemsToAdd],
    });
    pushToast(
      `Đã nạp ${catsToAdd.length} danh mục và ${itemsToAdd.length} món (Bia, Nước, Thuốc).`,
      'success',
    );
    return { addedCategories: catsToAdd.length, addedItems: itemsToAdd.length };
  }, [commitLocal, syncMode, wsPath, pushToast]);

  // Xóa vĩnh viễn hóa đơn đã đóng (không sao lưu, không soft delete, không ghi auditLogs)
  const deleteOrder = useCallback(
    async (orderId: string): Promise<{ ok: boolean; error?: string }> => {
      const target = stateRef.current.orders.find((o) => o.id === orderId);
      if (!target) {
        return { ok: false, error: 'Không tìm thấy hóa đơn cần xóa.' };
      }
      if (target.status === 'open') {
        return { ok: false, error: 'Chỉ được xóa hóa đơn đã đóng.' };
      }

      const localAlertIds = stateRef.current.kitchenAlerts
        .filter((a) => a.orderId === orderId)
        .map((a) => a.id);

      if (syncMode === 'firebase' && auth.currentUser) {
        try {
          await deleteDoc(doc(db, wsPath('orders'), orderId));
          const alertIdsToDelete = new Set<string>(localAlertIds);
          try {
            const alertSnap = await getDocs(
              query(collection(db, wsPath('kitchenAlerts')), where('orderId', '==', orderId)),
            );
            alertSnap.docs.forEach((d) => alertIdsToDelete.add(d.id));
          } catch {
            // Tiếp tục xóa các cảnh báo đã biết nếu truy vấn phụ lỗi
          }
          if (alertIdsToDelete.size > 0) {
            const ids = Array.from(alertIdsToDelete);
            const CHUNK_SIZE = 400;
            for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
              const batch = writeBatch(db);
              for (const alertId of ids.slice(i, i + CHUNK_SIZE)) {
                batch.delete(doc(db, wsPath('kitchenAlerts'), alertId));
              }
              await batch.commit();
            }
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Không thể xóa hóa đơn trên Firestore.';
          return { ok: false, error: message };
        }
      }

      commitLocal({
        orders: stateRef.current.orders.filter((o) => o.id !== orderId),
        kitchenAlerts: stateRef.current.kitchenAlerts.filter((a) => a.orderId !== orderId),
      });
      return { ok: true };
    },
    [commitLocal, syncMode, wsPath],
  );

  const resetDemoData = useCallback(async () => {
    const users = await createDefaultStaffUsers();
    const fresh: PersistedState = {
      settings: DEFAULT_SETTINGS,
      staffUsers: users,
      categories: DEFAULT_CATEGORIES,
      menuItems: DEFAULT_MENU_ITEMS,
      tables: DEFAULT_TABLES,
      orders: [],
      kitchenAlerts: [],
      auditLogs: [],
      shiftCloses: [],
    };
    commitLocal(fresh);
    setCurrentUserId(null);
    localStorage.removeItem(SESSION_USER_KEY);
    pushToast('Đã đặt lại dữ liệu mẫu ban đầu.', 'info');
  }, [commitLocal, pushToast]);

  const value = useMemo<POSContextValue>(
    () => ({
      ready,
      syncMode,
      firebaseUser,
      isOnline,
      soundEnabled,
      setSoundEnabled,
      settings,
      staffUsers,
      categories,
      menuItems,
      tables,
      orders,
      kitchenAlerts,
      auditLogs,
      shiftCloses,
      currentUser,
      loginWithPassword,
      loginWithPin,
      changeOwnPassword,
      resetAdminToDefault,
      logoutStaff,
      cloudAnonDisabled,
      retryAutoCloudSync,
      connectFirebaseGoogle,
      disconnectFirebase,
      toasts,
      pushToast,
      dismissToast,
      printPayload,
      triggerPrint,
      clearPrintPayload,
      usbPrinterStatus,
      isPrintStation,
      printJobs,
      setPrintStationEnabled,
      connectUsbPrinter,
      disconnectUsbPrinter,
      enqueuePrintJob,
      retryPrintJob,
      clearDonePrintJobs,
      sendOrderBatch,
      addCustomItemToOrder,
      toggleItemDone,
      editSentItem,
      cancelSentItem,
      updateOrderMeta,
      markProvisionalPrinted,
      completePayment,
      cancelOrder,
      reopenPaidOrder,
      deleteOrder,
      transferTable,
      mergeTables,
      splitItemsToTable,
      acknowledgeAlert,
      acknowledgeAllAlerts,
      saveSettings,
      upsertMenuItem,
      deleteMenuItem,
      toggleOutOfStock,
      upsertCategory,
      deleteCategory,
      upsertTable,
      deleteTable,
      upsertStaffUser,
      toggleStaffActive,
      resetStaffPassword,
      saveShiftClose,
      exportBackupJSON,
      importBackupJSON,
      seedSampleBillsForReport,
      clearSampleBills,
      seedDrinksAndTobacco,
      resetDemoData,
    }),
    [
      ready,
      syncMode,
      firebaseUser,
      isOnline,
      soundEnabled,
      setSoundEnabled,
      settings,
      staffUsers,
      categories,
      menuItems,
      tables,
      orders,
      kitchenAlerts,
      auditLogs,
      shiftCloses,
      currentUser,
      loginWithPassword,
      loginWithPin,
      changeOwnPassword,
      resetAdminToDefault,
      logoutStaff,
      cloudAnonDisabled,
      retryAutoCloudSync,
      connectFirebaseGoogle,
      disconnectFirebase,
      toasts,
      pushToast,
      dismissToast,
      printPayload,
      triggerPrint,
      clearPrintPayload,
      usbPrinterStatus,
      isPrintStation,
      printJobs,
      setPrintStationEnabled,
      connectUsbPrinter,
      disconnectUsbPrinter,
      enqueuePrintJob,
      retryPrintJob,
      clearDonePrintJobs,
      sendOrderBatch,
      addCustomItemToOrder,
      toggleItemDone,
      editSentItem,
      cancelSentItem,
      updateOrderMeta,
      markProvisionalPrinted,
      completePayment,
      cancelOrder,
      reopenPaidOrder,
      deleteOrder,
      transferTable,
      mergeTables,
      splitItemsToTable,
      acknowledgeAlert,
      acknowledgeAllAlerts,
      saveSettings,
      upsertMenuItem,
      deleteMenuItem,
      toggleOutOfStock,
      upsertCategory,
      deleteCategory,
      upsertTable,
      deleteTable,
      upsertStaffUser,
      toggleStaffActive,
      resetStaffPassword,
      saveShiftClose,
      exportBackupJSON,
      importBackupJSON,
      seedSampleBillsForReport,
      clearSampleBills,
      seedDrinksAndTobacco,
      resetDemoData,
    ],
  );

  return <POSContext.Provider value={value}>{children}</POSContext.Provider>;
};

export function usePOS(): POSContextValue {
  const ctx = useContext(POSContext);
  if (!ctx) throw new Error('usePOS phải được sử dụng bên trong POSProvider');
  return ctx;
}
