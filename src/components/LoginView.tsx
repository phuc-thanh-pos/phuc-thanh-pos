// Màn hình đăng nhập nội bộ (tài khoản/mật khẩu hoặc PIN 4-6 số) và buộc đổi mật khẩu lần đầu cho admin
import React, { useState } from 'react';
import { Cloud, Delete, Flame, KeyRound, Lock, LogIn, ShieldAlert, User } from 'lucide-react';
import { usePOS } from '../store/POSContext';
import { PWAInstallButton } from './PWAInstallButton';

export const LoginView: React.FC = () => {
  const {
    settings,
    syncMode,
    firebaseUser,
    cloudAnonDisabled,
    retryAutoCloudSync,
    loginWithPassword,
    loginWithPin,
    resetAdminToDefault,
    connectFirebaseGoogle,
    disconnectFirebase,
  } = usePOS();

  const [mode, setMode] = useState<'password' | 'pin'>('password');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showResetModal, setShowResetModal] = useState(false);
  const [busy, setBusy] = useState(false);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    const res = await loginWithPassword(username, password);
    setBusy(false);
    if (!res.ok) setError(res.error || 'Đăng nhập thất bại.');
  };

  const handleConfirmResetAdmin = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    const res = await resetAdminToDefault();
    setBusy(false);
    setShowResetModal(false);
    if (!res.ok) {
      setError(res.error || 'Không thể đặt lại mật khẩu admin.');
      return;
    }
    setMode('password');
    setUsername('admin');
    setPassword('123456');
    setNotice('Đã đặt lại tài khoản admin về mật khẩu 123456 (mã PIN 123456). Bấm "Vào hệ thống" để đăng nhập.');
  };

  const handlePinSubmit = async (nextPin?: string) => {
    const target = nextPin ?? pin;
    if (target.length < 4) {
      setError('Vui lòng nhập ít nhất 4 chữ số PIN.');
      return;
    }
    setError('');
    setBusy(true);
    const res = await loginWithPin(target);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Mã PIN không đúng.');
      setPin('');
    }
  };

  const appendDigit = (digit: string) => {
    if (pin.length >= 6) return;
    setError('');
    setPin((prev) => prev + digit);
  };

  const handleConnectCloud = async () => {
    setError('');
    setBusy(true);
    const res = await connectFirebaseGoogle();
    setBusy(false);
    if (!res.ok) setError(res.error || 'Chưa kết nối được Firebase.');
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-4xl grid lg:grid-cols-12 rounded-3xl overflow-hidden bg-white border border-[#E6DDD0] shadow-lg">
        {/* Cột trái: Thương hiệu quán */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#9B1C1C] via-[#881717] to-[#631010] text-amber-50 p-7 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-5">
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-2xl object-cover border-2 border-amber-400"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-amber-400 text-[#7F1D1D] flex items-center justify-center shadow-sm">
                  <Flame className="w-7 h-7" />
                </div>
              )}
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-amber-300 leading-tight">
                  Phúc Thanh POS
                </h1>
                <p className="text-xs text-amber-100/90 mt-0.5">{settings.name}</p>
              </div>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold leading-snug text-white text-balance">
              Gọi món nhanh tại bàn, bếp nhận đơn ngay
            </h2>
            <p className="mt-3 text-sm text-amber-100/90 leading-relaxed">
              {settings.address}
              <br />
              Hotline: <strong className="text-amber-300 tabular-nums">{settings.phone}</strong>
            </p>
          </div>

          <div className="mt-8 pt-5 border-t border-amber-200/20 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-amber-100/90">
                Chế độ dữ liệu:{' '}
                <strong className="text-amber-300">
                  {syncMode === 'firebase'
                    ? firebaseUser?.isAnonymous
                      ? 'Firebase Cloud (Tự động chung)'
                      : 'Firebase Cloud (Google Chủ quán)'
                    : 'Demo LocalStorage'}
                </strong>
              </span>
            </div>

            {cloudAnonDisabled && syncMode !== 'firebase' && (
              <div className="rounded-xl bg-amber-400/20 border border-amber-300/50 p-3 text-xs text-amber-100 leading-relaxed space-y-2">
                <div>
                  <strong>Cần bật 1 công tắc để tự đồng bộ chung:</strong> Vào{' '}
                  <em>Firebase Console → Authentication → Sign-in method → Anonymous → Bật (Enable) → Save</em>.
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setError('');
                    setBusy(true);
                    const res = await retryAutoCloudSync();
                    setBusy(false);
                    if (!res.ok) setError(res.error || 'Chưa kết nối được.');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-red-950 font-bold cursor-pointer disabled:opacity-60"
                >
                  Thử kết nối tự động lại
                </button>
              </div>
            )}

            {syncMode === 'firebase' && firebaseUser ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-black/20 px-3 py-2 text-xs">
                  <span className="truncate text-amber-100">
                    {firebaseUser.isAnonymous
                      ? 'Đã đồng bộ chung realtime mọi máy của quán'
                      : firebaseUser.email}
                  </span>
                  <button
                    type="button"
                    onClick={disconnectFirebase}
                    className="text-amber-300 hover:text-amber-200 font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Ngắt
                  </button>
                </div>
                {firebaseUser.isAnonymous && (
                  <button
                    type="button"
                    onClick={handleConnectCloud}
                    disabled={busy}
                    className="w-full min-h-[38px] rounded-xl bg-white/10 hover:bg-white/20 border border-amber-300/30 text-amber-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    Chủ quán đăng nhập Google (xóa bill mẫu / toàn quyền)
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={handleConnectCloud}
                disabled={busy}
                className="w-full min-h-[42px] rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/40 text-amber-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Cloud className="w-4 h-4" />
                Kết nối Firebase Cloud (Google)
              </button>
            )}

            <div className="flex justify-start">
              <PWAInstallButton compact />
            </div>
          </div>
        </div>

        {/* Cột phải: Form đăng nhập */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-xl font-bold text-stone-900">Đăng nhập nhân viên</h2>
              <p className="text-sm text-stone-500 mt-0.5">Chỉ dành cho nhân viên nội bộ quán</p>
            </div>
          </div>

          {/* Chuyển đổi Tài khoản / PIN */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('password');
                setError('');
              }}
              className={`min-h-[42px] rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                mode === 'password' ? 'bg-white text-red-800 shadow-sm' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <User className="w-4 h-4" />
              Mật khẩu
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('pin');
                setError('');
              }}
              className={`min-h-[42px] rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                mode === 'pin' ? 'bg-white text-red-800 shadow-sm' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              Mã PIN
            </button>
          </div>

          {notice && (
            <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-sm text-emerald-900">
              {notice}
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-800 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'password' ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-stone-700 mb-1.5">Tên đăng nhập</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ví dụ: admin"
                  autoComplete="username"
                  className="w-full min-h-[48px] px-4 rounded-xl border border-stone-300 bg-white text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:border-red-600"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-stone-700 mb-1.5">Mật khẩu</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu"
                  autoComplete="current-password"
                  className="w-full min-h-[48px] px-4 rounded-xl border border-stone-300 bg-white text-base text-stone-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:border-red-600"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[50px] rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-5 h-5" />
                {busy ? 'Đang đăng nhập...' : 'Vào hệ thống'}
              </button>
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => setShowResetModal(true)}
                  className="text-xs font-semibold text-[#9B1C1C] hover:underline cursor-pointer"
                >
                  Quên mật khẩu Admin? Đặt lại về 123456
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-3 py-3 rounded-xl bg-stone-50 border border-stone-200 min-h-[56px]">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className={`w-4 h-4 rounded-full transition-colors ${
                      idx < pin.length ? 'bg-red-700' : 'bg-stone-300'
                    }`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => appendDigit(d)}
                    className="min-h-[56px] rounded-xl bg-stone-100 hover:bg-amber-100 active:scale-[0.98] text-2xl font-bold text-stone-900 transition cursor-pointer"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setPin((p) => p.slice(0, -1))}
                  className="min-h-[56px] rounded-xl bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-700 cursor-pointer"
                  aria-label="Xóa số"
                >
                  <Delete className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={() => appendDigit('0')}
                  className="min-h-[56px] rounded-xl bg-stone-100 hover:bg-amber-100 active:scale-[0.98] text-2xl font-bold text-stone-900 transition cursor-pointer"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => handlePinSubmit()}
                  disabled={busy}
                  className="min-h-[56px] rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white text-base font-bold cursor-pointer"
                >
                  OK
                </button>
              </div>
            </div>
          )}

          {/* Gợi ý tài khoản nhanh để thử 4 vai trò */}
          <div className="mt-6 pt-4 border-t border-stone-200">
            <p className="text-xs font-semibold text-stone-500 mb-2">
              Tài khoản mẫu (chạm để điền nhanh):
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Admin', u: 'admin', p: '123456' },
                { label: 'Thu ngân', u: 'thungan', p: '3333' },
                { label: 'Phục vụ', u: 'phucvu', p: '1111' },
                { label: 'Bếp', u: 'bep', p: '2222' },
              ].map((acc) => (
                <button
                  key={acc.u}
                  type="button"
                  onClick={() => {
                    setMode('password');
                    setUsername(acc.u);
                    setPassword(acc.p);
                    setError('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-semibold text-amber-950 transition-colors cursor-pointer"
                >
                  {acc.label}: <span className="font-mono">{acc.u}/{acc.p}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-amber-200 space-y-4">
            <h3 className="text-lg font-extrabold text-stone-900">Đặt lại mật khẩu Admin về 123456?</h3>
            <p className="text-sm text-stone-600 leading-relaxed">
              {syncMode === 'firebase' && firebaseUser ? (
                <>
                  Đang kết nối Firebase Cloud bằng tài khoản Google <strong>{firebaseUser.email}</strong>. Hệ thống sẽ đặt lại tài khoản <strong>admin</strong> về mật khẩu <strong>123456</strong> (PIN <strong>123456</strong>) và mở khóa trên đám mây.
                </>
              ) : (
                <>
                  Đang ở chế độ <strong>Demo trên máy này</strong>. Thao tác sẽ đặt lại tài khoản <strong>admin</strong> trên trình duyệt này về <strong>123456</strong> (nếu dùng Firebase Cloud, hãy bấm &quot;Kết nối Firebase Cloud (Google)&quot; trước rồi đặt lại).
                </>
              )}
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmResetAdmin}
                className="flex-[1.5] min-h-[44px] rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Đang đặt lại...' : 'Xác nhận đặt lại'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/** Hộp thoại bắt buộc đổi mật khẩu ở lần đăng nhập đầu của admin mặc định */
export const ForceChangePasswordModal: React.FC = () => {
  const { currentUser, changeOwnPassword, logoutStaff } = usePOS();
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [newPin, setNewPin] = useState('');
  const [error, setError] = useState('');

  if (!currentUser?.mustChangePassword) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.trim().length < 6) {
      setError('Mật khẩu mới nên dài ít nhất 6 ký tự.');
      return;
    }
    if (newPass === '123456') {
      setError('Vui lòng chọn mật khẩu khác mật khẩu mặc định 123456.');
      return;
    }
    if (newPass !== confirmPass) {
      setError('Xác nhận mật khẩu chưa khớp.');
      return;
    }
    if (newPin && !/^\d{4,6}$/.test(newPin)) {
      setError('Mã PIN phải gồm 4 đến 6 chữ số.');
      return;
    }
    const res = await changeOwnPassword(newPass, newPin || undefined);
    if (!res.ok) setError(res.error || 'Không thể đổi mật khẩu.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-amber-300">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-stone-900">Đổi mật khẩu lần đầu</h3>
            <p className="text-xs text-stone-500">Bảo mật tài khoản {currentUser.username}</p>
          </div>
        </div>
        <p className="text-sm text-stone-600 mb-4">
          Để bảo vệ doanh thu quán, vui lòng đổi mật khẩu mặc định <strong>123456</strong> trước khi sử dụng.
        </p>
        {error && (
          <div className="mb-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-800">
            {error}
          </div>
        )}
        <form onSubmit={submit} className="space-y-3">
          <input
            type="password"
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            placeholder="Mật khẩu mới (ít nhất 6 ký tự)"
            className="w-full min-h-[46px] px-3.5 rounded-xl border border-stone-300 text-base focus:outline-none focus:ring-2 focus:ring-red-600"
          />
          <input
            type="password"
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
            placeholder="Nhập lại mật khẩu mới"
            className="w-full min-h-[46px] px-3.5 rounded-xl border border-stone-300 text-base focus:outline-none focus:ring-2 focus:ring-red-600"
          />
          <input
            type="text"
            inputMode="numeric"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="Mã PIN nhanh mới 4–6 số (không bắt buộc)"
            className="w-full min-h-[46px] px-3.5 rounded-xl border border-stone-300 text-base focus:outline-none focus:ring-2 focus:ring-red-600"
          />
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={logoutStaff}
              className="flex-1 min-h-[46px] rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold cursor-pointer"
            >
              Đăng xuất
            </button>
            <button
              type="submit"
              className="flex-[2] min-h-[46px] rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white font-bold cursor-pointer"
            >
              Lưu mật khẩu mới
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
