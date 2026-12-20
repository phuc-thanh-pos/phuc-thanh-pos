// Khung chính Phúc Thanh POS: điều hướng phân quyền (Phục vụ / Bếp / Thu ngân / Admin), đồng bộ realtime và thông báo
import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ChefHat,
  Flame,
  LayoutGrid,
  LogOut,
  ReceiptText,
  Settings,
  X,
} from 'lucide-react';
import { POSProvider, usePOS } from './store/POSContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { TablesView } from './components/TablesView';
import { OrderView } from './components/OrderView';
import { KitchenView } from './components/KitchenView';
import { OrderHistoryView } from './components/OrderHistoryView';
import { ReportsView } from './components/ReportsView';
import { AdminView } from './components/AdminView';
import { PasswordVaultView } from './components/PasswordVaultView';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { PrintArea } from './components/PrintArea';
import { ROLE_LABELS, type AppScreen } from './types/pos';

const POSShell: React.FC = () => {
  const {
    ready,
    currentUser,
    logoutStaff,
    settings,
    orders,
    kitchenAlerts,
    toasts,
    dismissToast,
  } = usePOS();

  const [screen, setScreen] = useState<AppScreen>('tables');
  const [activeTableId, setActiveTableId] = useState<string | null>(null);

  // Tự động đưa vai trò Bếp vào thẳng màn hình Bếp khi đăng nhập
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role === 'kitchen') setScreen('kitchen');
    else setScreen('tables');
    setActiveTableId(null);
  }, [currentUser?.id, currentUser?.role]);

  const pendingKitchenCount = useMemo(() => {
    let count = 0;
    for (const o of orders) {
      if (o.status !== 'open') continue;
      for (const b of o.batches) {
        for (const it of b.items) {
          if (!it.cancelled && !it.done) count += 1;
        }
      }
    }
    return count;
  }, [orders]);

  const unreadAlertsCount = useMemo(
    () => kitchenAlerts.filter((a) => !a.acknowledged).length,
    [kitchenAlerts],
  );

  if (!ready) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center">
        <div className="text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#9B1C1C] text-amber-300 flex items-center justify-center mb-3">
            <Flame className="w-8 h-8" />
          </div>
          <p className="font-bold text-stone-800">Đang khởi động Phúc Thanh POS...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginView />;
  }

  // Tài khoản khôi phục botnguyen CHỈ ĐƯỢC XEM mật khẩu, tuyệt đối không có quyền nào khác
  if (currentUser.role === 'password_viewer') {
    return <PasswordVaultView />;
  }

  // Danh sách menu điều hướng theo vai trò
  const navItems: { key: AppScreen; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] =
    currentUser.role === 'kitchen'
      ? [{ key: 'kitchen', label: 'Bếp', icon: ChefHat, badge: pendingKitchenCount || unreadAlertsCount }]
      : [
          { key: 'tables', label: 'Bàn', icon: LayoutGrid },
          { key: 'kitchen', label: 'Bếp', icon: ChefHat, badge: pendingKitchenCount || undefined },
          ...(currentUser.role === 'cashier' || currentUser.role === 'admin'
            ? [
                { key: 'history' as AppScreen, label: 'Hóa đơn', icon: ReceiptText },
                { key: 'reports' as AppScreen, label: 'Báo cáo', icon: BarChart3 },
              ]
            : []),
          ...(currentUser.role === 'admin'
            ? [{ key: 'admin' as AppScreen, label: 'Quản trị', icon: Settings }]
            : []),
        ];

  const handleSelectTable = (tableId: string) => {
    setActiveTableId(tableId);
    setScreen('order');
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex flex-col">
      {/* Thanh header 3 vùng gọn gàng */}
      <header className="sticky top-0 z-40 bg-[#7F1D1D] text-white border-b border-red-950/60 no-print">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Vùng 1: Tên thương hiệu 1 dòng */}
          <button
            type="button"
            onClick={() => {
              if (currentUser.role !== 'kitchen') {
                setActiveTableId(null);
                setScreen('tables');
              }
            }}
            className="flex items-center gap-2 text-base sm:text-lg font-extrabold tracking-tight text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt="Logo"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover border border-amber-400/60"
              />
            ) : (
              <Flame className="w-5 h-5 text-amber-300 shrink-0" />
            )}
            <span>Phúc Thanh POS</span>
          </button>

          {/* Vùng 2: Nav links trên tablet/desktop */}
          <nav className="hidden md:flex items-center gap-2 lg:gap-5 text-sm font-semibold">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = screen === item.key || (screen === 'order' && item.key === 'tables');
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveTableId(null);
                    setScreen(item.key);
                  }}
                  className={`min-h-[40px] px-3 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-red-950 font-bold'
                      : 'text-amber-50/90 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.badge ? (
                    <span className="ml-0.5 text-xs font-extrabold tabular-nums">({item.badge})</span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Vùng 3: Cài app + Đăng xuất */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>
            <span className="hidden lg:inline text-xs text-amber-100/90 whitespace-nowrap truncate max-w-[140px]">
              {currentUser.displayName} · {ROLE_LABELS[currentUser.role]}
            </span>
            <button
              type="button"
              onClick={logoutStaff}
              className="min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title="Đăng xuất"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Thoát</span>
            </button>
          </div>
        </div>
      </header>

      {/* Nội dung màn hình chính */}
      <main className="flex-1 no-print">
        {screen === 'tables' && <TablesView onSelectTable={handleSelectTable} />}
        {screen === 'order' && activeTableId && (
          <OrderView
            tableId={activeTableId}
            onBack={() => {
              setActiveTableId(null);
              setScreen('tables');
            }}
            onSwitchTable={(nextId) => setActiveTableId(nextId)}
          />
        )}
        {screen === 'kitchen' && <KitchenView />}
        {screen === 'history' && <OrderHistoryView />}
        {screen === 'reports' && <ReportsView />}
        {screen === 'admin' && <AdminView />}
      </main>

      {/* Thanh điều hướng dưới đáy cho điện thoại (Thumb Zone) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200 pb-safe no-print"
        aria-label="Điều hướng chính"
      >
        <div
          className="grid h-16 items-center"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = screen === item.key || (screen === 'order' && item.key === 'tables');
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTableId(null);
                  setScreen(item.key);
                }}
                className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors cursor-pointer ${
                  active ? 'text-[#9B1C1C]' : 'text-stone-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="whitespace-nowrap">
                  {item.label}
                  {item.badge ? ` (${item.badge})` : ''}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toasts nổi */}
      {toasts.length > 0 && (
        <div className="fixed top-16 sm:top-20 right-3 z-50 flex flex-col gap-2 w-[calc(100%-24px)] max-w-sm no-print">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`rounded-xl px-4 py-3 shadow-lg text-sm font-semibold flex items-start justify-between gap-2 text-white ${
                t.tone === 'success'
                  ? 'bg-emerald-700'
                  : t.tone === 'warning'
                    ? 'bg-amber-600'
                    : t.tone === 'danger'
                      ? 'bg-red-700'
                      : 'bg-stone-800'
              }`}
            >
              <span>{t.message}</span>
              <button type="button" onClick={() => dismissToast(t.id)} className="shrink-0 opacity-80 hover:opacity-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <OfflineBanner />
      <PrintArea />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <POSProvider>
        <POSShell />
      </POSProvider>
    </ErrorBoundary>
  );
}
