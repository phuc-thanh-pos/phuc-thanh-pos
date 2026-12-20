// Các hàm tiện ích định dạng tiền tệ VNĐ, ngày giờ Asia/Ho_Chi_Minh, bỏ dấu tiếng Việt và mã hóa mật khẩu

export const VN_TZ = 'Asia/Ho_Chi_Minh';

/** Định dạng tiền VNĐ theo yêu cầu: 109.000đ */
export function formatVND(amount: number, suffix = 'đ'): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString('vi-VN')}${suffix}`;
}

/** Định dạng rút gọn cho biểu đồ */
export function formatVNDShort(amount: number): string {
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(amount >= 10_000_000 ? 0 : 1).replace('.', ',')}tr`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}K`;
  }
  return `${Math.round(amount)}đ`;
}

/** Định dạng giờ HH:mm theo múi giờ Việt Nam */
export function formatTimeVN(iso?: string | number | Date): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('vi-VN', {
    timeZone: VN_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/** Định dạng ngày dd/MM/yyyy theo múi giờ Việt Nam */
export function formatDateVN(iso?: string | number | Date): string {
  if (!iso) return '--/--/----';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--/--/----';
  return d.toLocaleDateString('vi-VN', {
    timeZone: VN_TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/** Định dạng ngày giờ đầy đủ HH:mm dd/MM/yyyy */
export function formatDateTimeVN(iso?: string | number | Date): string {
  if (!iso) return '--:-- --/--/----';
  return `${formatTimeVN(iso)} ${formatDateVN(iso)}`;
}

/** Lấy khóa ngày YYYY-MM-DD theo múi giờ Asia/Ho_Chi_Minh */
export function getDateKeyVN(iso?: string | number | Date): string {
  const d = iso ? new Date(iso) : new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${day}`;
}

/** Chuyển chuỗi ISO sang giá trị input datetime-local theo giờ Việt Nam */
export function toDatetimeLocalVN(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

/** Chuyển giá trị datetime-local (giờ VN +07:00) sang ISO UTC */
export function fromDatetimeLocalVN(value: string): string {
  if (!value) return new Date().toISOString();
  const d = new Date(`${value}:00+07:00`);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

/** Lấy số giờ (0-23) theo múi giờ Việt Nam */
export function getHourVN(iso: string): number {
  const d = new Date(iso);
  const h = new Intl.DateTimeFormat('en-GB', {
    timeZone: VN_TZ,
    hour: '2-digit',
    hour12: false,
  }).format(d);
  const num = Number(h);
  return num === 24 ? 0 : num;
}

/** Tính số phút đã trôi qua */
export function getElapsedMinutes(iso?: string, nowMs = Date.now()): number {
  if (!iso) return 0;
  const start = new Date(iso).getTime();
  if (Number.isNaN(start)) return 0;
  return Math.max(0, Math.floor((nowMs - start) / 60000));
}

/** Định dạng thời gian ngồi: 45p hoặc 1g 20p */
export function formatElapsed(minutes: number): string {
  if (minutes < 1) return 'Vừa vào';
  if (minutes < 60) return `${minutes} phút`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}g ${m}p` : `${h} giờ`;
}

/** Bỏ dấu tiếng Việt để tìm kiếm không dấu: "bo tang" -> "bo tang" */
export function normalizeVietnamese(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tạo ID ngắn an toàn cho Firestore document ID */
export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/** Tạo mã bill dễ đọc theo ngày */
export function makeOrderCode(): string {
  const key = getDateKeyVN().replace(/-/g, '').slice(2);
  const rand = Math.floor(100 + Math.random() * 900);
  return `PT${key}-${rand}`;
}

/** Mã hóa mật khẩu / PIN (SHA-256 fallback nhẹ) */
export async function hashSecret(secret: string): Promise<string> {
  const text = `phucthanh_pos_v1:${secret.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback đồng bộ đơn giản nếu môi trường không có Web Crypto
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash << 5) - hash + text.charCodeAt(i);
    hash |= 0;
  }
  return `fb_${Math.abs(hash).toString(16)}`;
}

// Khóa xáo trộn nội bộ để không lưu mật khẩu dạng văn bản thuần trực tiếp trong JSON/Firestore.
// Lưu ý bảo mật: đây là cơ chế khôi phục nội bộ cho tài khoản chỉ-xem botnguyen, không phải mã hóa zero-knowledge.
const RECOVERY_KEY = 'PhucThanhPOS#VaultKey2026!';

export function encodeRecoverySecret(secret: string): string {
  const clean = secret.trim();
  if (!clean) return '';
  const bytes = new TextEncoder().encode(clean);
  const keyBytes = new TextEncoder().encode(RECOVERY_KEY);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[i] ^ keyBytes[i % keyBytes.length];
  }
  let binary = '';
  for (let i = 0; i < out.length; i++) {
    binary += String.fromCharCode(out[i]);
  }
  return `v1:${btoa(binary)}`;
}

export function decodeRecoverySecret(encoded?: string): string | null {
  if (!encoded || !encoded.startsWith('v1:')) return null;
  try {
    const binary = atob(encoded.slice(3));
    const keyBytes = new TextEncoder().encode(RECOVERY_KEY);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i) ^ keyBytes[i % keyBytes.length];
    }
    return new TextDecoder().decode(out);
  } catch {
    return null;
  }
}

/** Tính lại tổng tiền đơn hàng */
export function calculateOrderTotals(params: {
  batches: { items: { quantity: number; unitPrice: number; cancelled?: boolean }[] }[];
  discountType: 'percent' | 'amount';
  discountValue: number;
  surchargePercent: number;
}): { subtotal: number; discountAmount: number; surchargeAmount: number; total: number; cancelledItemsCount: number } {
  let subtotal = 0;
  let cancelledItemsCount = 0;
  for (const batch of params.batches) {
    for (const item of batch.items) {
      if (item.cancelled) {
        cancelledItemsCount += item.quantity;
        continue;
      }
      subtotal += item.quantity * item.unitPrice;
    }
  }
  const discountAmount =
    params.discountType === 'percent'
      ? Math.round((subtotal * Math.min(100, Math.max(0, params.discountValue))) / 100)
      : Math.min(subtotal, Math.max(0, Math.round(params.discountValue)));
  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const surchargeAmount =
    params.surchargePercent > 0 ? Math.round((afterDiscount * params.surchargePercent) / 100) : 0;
  const total = afterDiscount + surchargeAmount;
  return { subtotal, discountAmount, surchargeAmount, total, cancelledItemsCount };
}

/** Xuất file CSV có BOM UTF-8 để Excel hiển thị chuẩn tiếng Việt */
export function exportCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (v: string | number) => {
    const s = String(v ?? '');
    if (/[",\n;]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Nén ảnh tải lên trình duyệt để lưu gọn nhẹ (logo, QR, ảnh món) */
export function compressImageFile(file: File, maxSize = 480, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/** Lấy ngày Thứ 2 của tuần chứa ngày truyền vào */
export function getMondayOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}
