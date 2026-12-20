// Màn hình chỉ đọc dành riêng cho tài khoản khôi phục (botnguyen): chỉ xem mật khẩu/PIN, không có quyền thao tác nào khác
import React, { useState } from 'react';
import { Copy, Eye, EyeOff, Flame, KeyRound, LogOut, ShieldCheck, X } from 'lucide-react';
import { usePOS } from '../store/POSContext';
import { ROLE_LABELS } from '../types/pos';
import { decodeRecoverySecret } from '../utils/format';

export const PasswordVaultView: React.FC = () => {
  const { currentUser, staffUsers, settings, logoutStaff, pushToast, toasts, dismissToast } = usePOS();
  const [revealAll, setRevealAll] = useState(true);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const isVisible = (id: string) => revealAll || !!revealedIds[id];

  const toggleRow = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      pushToast(`Đã chép ${label}.`, 'success');
    } catch {
      pushToast('Không thể chép tự động trên trình duyệt này.', 'warning');
    }
  };

  const roleOrder = { admin: 0, cashier: 1, waiter: 2, kitchen: 3, password_viewer: 4 };
  const sortedUsers = [...staffUsers].sort(
    (a, b) => (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9) || a.username.localeCompare(b.username),
  );

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex flex-col">
      {/* Thanh đầu trang tối giản: không có menu điều hướng sang màn hình bán hàng/quản trị */}
      <header className="sticky top-0 z-40 bg-[#7F1D1D] text-white border-b border-red-950/60">
        <div className="max-w-4xl mx-auto px-4 h-14 sm:h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-base sm:text-lg font-extrabold tracking-tight text-amber-300">
            <Flame className="w-5 h-5 shrink-0" />
            <span>Phúc Thanh POS</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-amber-100/90">
              {currentUser?.username} · Chỉ xem mật khẩu
            </span>
            <button
              type="button"
              onClick={logoutStaff}
              className="min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Thoát</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 sm:py-8 space-y-5">
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#9B1C1C] shrink-0 mt-0.5" />
          <div className="text-sm text-amber-950 leading-relaxed">
            <strong>Chế độ chỉ xem mật khẩu ({settings.name})</strong>
            <p className="mt-1 text-amber-900/90">
              Tài khoản <code>{currentUser?.username}</code> chỉ có duy nhất quyền xem lại mật khẩu và mã PIN của các tài khoản nhân viên. Không có quyền vào bàn, gọi món, bếp, hóa đơn, báo cáo hay chỉnh sửa dữ liệu.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900 flex items-center gap-2">
            <KeyRound className="w-6 h-6 text-[#9B1C1C]" />
            Danh sách mật khẩu tài khoản
          </h1>
          <button
            type="button"
            onClick={() => {
              setRevealAll((v) => !v);
              setRevealedIds({});
            }}
            className="min-h-[40px] px-4 rounded-xl bg-white border border-stone-300 hover:bg-stone-50 text-sm font-bold text-stone-800 inline-flex items-center gap-2 cursor-pointer"
          >
            {revealAll ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            {revealAll ? 'Ẩn tất cả' : 'Hiện tất cả'}
          </button>
        </div>

        <div className="rounded-2xl bg-white border border-stone-200 divide-y divide-stone-100 overflow-hidden shadow-sm">
          {sortedUsers.map((u) => {
            const plainPass = decodeRecoverySecret(u.recoveryPasswordEnc);
            const plainPin = decodeRecoverySecret(u.recoveryPinEnc);
            const show = isVisible(u.id);
            return (
              <div key={u.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-base text-stone-900">{u.displayName}</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-stone-100 text-stone-700">
                      {ROLE_LABELS[u.role]}
                    </span>
                    {!u.active && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-red-100 text-red-800">
                        Đang khóa
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-sm text-stone-600">
                    Tên đăng nhập: <code className="font-mono font-bold text-stone-900">{u.username}</code>
                  </div>
                </div>

                <div className="flex flex-col sm:items-end gap-2 shrink-0">
                  {/* Mật khẩu */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-stone-500 w-16 sm:text-right">Mật khẩu:</span>
                    {plainPass !== null ? (
                      <div className="inline-flex items-center gap-1.5 rounded-lg bg-stone-50 border border-stone-200 px-3 py-1.5">
                        <code className="font-mono text-sm font-bold text-[#9B1C1C] min-w-[90px]">
                          {show ? plainPass : '••••••••'}
                        </code>
                        <button
                          type="button"
                          onClick={() => toggleRow(u.id)}
                          className="p-1 text-stone-500 hover:text-stone-900 cursor-pointer"
                          title={show ? 'Ẩn' : 'Hiện'}
                        >
                          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(`mật khẩu ${u.username}`, plainPass)}
                          className="p-1 text-stone-500 hover:text-[#9B1C1C] cursor-pointer"
                          title="Chép mật khẩu"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs italic text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg">
                        Đổi trước khi bật lưu khôi phục
                      </span>
                    )}
                  </div>

                  {/* Mã PIN (nếu có) */}
                  {u.pinHash && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-stone-500 w-16 sm:text-right">Mã PIN:</span>
                      {plainPin !== null ? (
                        <div className="inline-flex items-center gap-1.5 rounded-lg bg-stone-50 border border-stone-200 px-3 py-1.5">
                          <code className="font-mono text-sm font-bold text-stone-900 min-w-[90px]">
                            {show ? plainPin : '••••'}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopy(`PIN ${u.username}`, plainPin)}
                            className="p-1 text-stone-500 hover:text-[#9B1C1C] cursor-pointer"
                            title="Chép PIN"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs italic text-stone-500">Chưa có bản khôi phục</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-xs text-stone-500 leading-relaxed">
          Lưu ý: Nếu một tài khoản từng được đổi mật khẩu <em>trước khi</em> bật tính năng này, hệ thống không thể giải mã ngược từ mã băm cũ (SHA-256). Từ bây giờ trở đi, mọi lần đổi mật khẩu hoặc tạo mới đều sẽ tự động hiển thị tại đây. Hãy giữ kín thông tin đăng nhập của <code>botnguyen</code>.
        </p>
      </main>

      {toasts.length > 0 && (
        <div className="fixed top-16 sm:top-20 right-3 z-50 flex flex-col gap-2 w-[calc(100%-24px)] max-w-sm">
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
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="shrink-0 opacity-80 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
