// Driver in nhiệt ESC/POS qua WebUSB API (không cần cài APK) tối ưu cho máy POS iPOS iAP200 (Android 7.1, RAM 1GB) + iPOS iTP86 (80mm/58mm USB)
import type { PaperWidth, PrintPayload, RestaurantSettings } from '../types/pos';
import { calculateOrderTotals, formatDateTimeVN, formatTimeVN, formatVND } from './format';

// Khai báo tối thiểu WebUSB API để không phụ thuộc package @types/w3c-web-usb
export interface WebUSBEndpoint {
  endpointNumber: number;
  direction: 'in' | 'out';
  type: 'bulk' | 'interrupt' | 'isochronous';
  packetSize: number;
}

export interface WebUSBAlternateInterface {
  alternateSetting: number;
  interfaceClass: number;
  interfaceSubclass: number;
  interfaceProtocol: number;
  endpoints: WebUSBEndpoint[];
}

export interface WebUSBInterface {
  interfaceNumber: number;
  alternate: WebUSBAlternateInterface;
  alternates: WebUSBAlternateInterface[];
  claimed: boolean;
}

export interface WebUSBConfiguration {
  configurationValue: number;
  interfaces: WebUSBInterface[];
}

export interface WebUSBDevice {
  vendorId: number;
  productId: number;
  productName?: string;
  manufacturerName?: string;
  serialNumber?: string;
  opened: boolean;
  configuration: WebUSBConfiguration | null;
  configurations: WebUSBConfiguration[];
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  selectAlternateInterface(interfaceNumber: number, alternateSetting: number): Promise<void>;
  transferOut(endpointNumber: number, data: BufferSource): Promise<{ bytesWritten: number; status: string }>;
}

export interface WebUSBNavigator extends Navigator {
  usb?: {
    getDevices(): Promise<WebUSBDevice[]>;
    requestDevice(options: { filters: Array<{ vendorId?: number; productId?: number; classCode?: number }> }): Promise<WebUSBDevice>;
    addEventListener(type: 'connect' | 'disconnect', listener: (ev: { device: WebUSBDevice }) => void): void;
    removeEventListener(type: 'connect' | 'disconnect', listener: (ev: { device: WebUSBDevice }) => void): void;
  };
}

export interface WebUSBEnvironmentInfo {
  supported: boolean;
  isSecureContext: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  androidVersion: string | null;
  androidMajor: number | null;
  chromeVersion: string | null;
  chromeMajor: number | null;
  isLegacyAndroidPos: boolean;
  warnings: string[];
}

export interface SavedUSBDeviceMeta {
  vendorId: number;
  productId: number;
  serialNumber?: string;
  productName?: string;
}

export interface ClaimedUSBHandle {
  device: WebUSBDevice;
  interfaceNumber: number;
  endpointNumber: number;
  deviceName: string;
}

const SAVED_USB_KEY = 'phucthanh_webusb_saved_printer';
const STATION_ENABLED_KEY = 'phucthanh_webusb_station_enabled';
const STATION_ID_KEY = 'phucthanh_webusb_station_id';

export function getSavedUSBDeviceMeta(): SavedUSBDeviceMeta | null {
  try {
    const raw = localStorage.getItem(SAVED_USB_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedUSBDeviceMeta;
    if (typeof parsed.vendorId === 'number' && typeof parsed.productId === 'number') {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveUSBDeviceMeta(device: WebUSBDevice): void {
  try {
    const meta: SavedUSBDeviceMeta = {
      vendorId: device.vendorId,
      productId: device.productId,
      serialNumber: device.serialNumber,
      productName: device.productName || device.manufacturerName || 'Máy in nhiệt USB',
    };
    localStorage.setItem(SAVED_USB_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

export function clearSavedUSBDeviceMeta(): void {
  try {
    localStorage.removeItem(SAVED_USB_KEY);
  } catch {
    // ignore
  }
}

export function getLocalStationEnabled(): boolean {
  try {
    return localStorage.getItem(STATION_ENABLED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLocalStationEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(STATION_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export function getLocalStationId(): string {
  try {
    const existing = localStorage.getItem(STATION_ID_KEY);
    if (existing) return existing;
    const created = `pos_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    localStorage.setItem(STATION_ID_KEY, created);
    return created;
  } catch {
    return `pos_tmp_${Math.random().toString(36).slice(2, 6)}`;
  }
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Trình duyệt';
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) {
    const match = ua.match(/Android\s([\d.]+)/i);
    return match ? `Android ${match[1]}` : 'Android';
  }
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Macintosh/i.test(ua)) return 'Mac';
  return 'Web';
}

export function getWebUSBEnvironmentInfo(): WebUSBEnvironmentInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      isSecureContext: false,
      isIOS: false,
      isAndroid: false,
      androidVersion: null,
      androidMajor: null,
      chromeVersion: null,
      chromeMajor: null,
      isLegacyAndroidPos: false,
      warnings: ['Môi trường không phải trình duyệt.'],
    };
  }

  const nav = navigator as WebUSBNavigator;
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const androidMatch = ua.match(/Android\s([\d.]+)/i);
  const androidVersion = androidMatch ? androidMatch[1] : null;
  const androidMajor = androidVersion ? parseInt(androidVersion.split('.')[0], 10) : null;

  const chromeMatch = ua.match(/Chrome\/([\d.]+)/i);
  const chromeVersion = chromeMatch ? chromeMatch[1] : null;
  const chromeMajor = chromeVersion ? parseInt(chromeVersion.split('.')[0], 10) : null;

  const isSecureContext = window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const supported = Boolean(nav.usb);
  const isLegacyAndroidPos = isAndroid && ((androidMajor !== null && androidMajor <= 7) || (chromeMajor !== null && chromeMajor <= 119));

  const warnings: string[] = [];

  if (!isSecureContext) {
    warnings.push('WebUSB bắt buộc chạy trên HTTPS (hoặc localhost). Hiện trang đang chạy không bảo mật nên trình duyệt sẽ chặn navigator.usb.');
  }
  if (isIOS) {
    warnings.push('Safari trên iPhone/iPad không hỗ trợ WebUSB. Thiết bị này chỉ gửi lệnh vào Hàng đợi in (Print Queue) để máy POS iAP200 in ra.');
  } else if (!supported) {
    warnings.push('Trình duyệt hiện tại không hỗ trợ WebUSB (navigator.usb). Trên máy POS iPOS iAP200, hãy mở bằng Google Chrome (không dùng WebView mặc định hoặc Firefox).');
  }
  if (isAndroid && androidMajor !== null && androidMajor <= 7) {
    warnings.push(`Phát hiện Android ${androidVersion}: Google Chrome đã ngừng cập nhật sau bản Chrome 119 trên Android 7.x. WebUSB vẫn có mặt từ Chrome 61, nhưng có thể gặp lỗi driver kernel (usblp) chiếm cổng USB khi gọi claimInterface().`);
  }
  if (isAndroid && chromeMajor !== null && chromeMajor < 61) {
    warnings.push(`Phiên bản Chrome ${chromeVersion} quá cũ (WebUSB trên Android cần tối thiểu Chrome 61). Hãy cập nhật Chrome lên bản cao nhất hỗ trợ Android 7.1 (Chrome 119).`);
  }

  return {
    supported,
    isSecureContext,
    isIOS,
    isAndroid,
    androidVersion,
    androidMajor,
    chromeVersion,
    chromeMajor,
    isLegacyAndroidPos,
    warnings,
  };
}

export function describeUSBError(error: unknown): string {
  const raw = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  const lower = raw.toLowerCase();

  if (lower.includes('notfounderror') || lower.includes('no device selected')) {
    return 'Chưa chọn máy in USB nào trong hộp thoại trình duyệt.';
  }
  if (lower.includes('unable to claim interface') || lower.includes('claiminterface')) {
    return 'Cổng USB bị hệ điều hành Android / driver kernel (usblp) hoặc app iPOS chạy ngầm chiếm giữ (Unable to claim interface). Trên Android 7.1 không root, trình duyệt Chrome không gỡ được usblp — hãy tắt hẳn app iPOS chạy nền, rút cắm lại cáp USB, hoặc chuyển sang phương án cắm dây LAN cổng 9100.';
  }
  if (lower.includes('access denied') || lower.includes('securityerror')) {
    return 'Trình duyệt bị từ chối quyền truy cập USB (SecurityError). Kiểm tra quyền USB trên Android hoặc đảm bảo trang mở qua HTTPS và gọi từ thao tác bấm nút.';
  }
  if (lower.includes('networkerror') || lower.includes('device was disconnected') || lower.includes('transferout')) {
    return 'Mất kết nối USB với máy in (NetworkError). Kiểm tra cáp USB cắm chặt vào cổng USB Host của iAP200 và nguồn máy in iTP86 đã bật chưa.';
  }
  if (lower.includes('invalidstateerror')) {
    return 'Trạng thái thiết bị USB không hợp lệ (máy in có thể đã bị rút ra hoặc tab khác đang giữ cổng). Thử bấm Ngắt kết nối rồi Kết nối lại.';
  }
  return `Lỗi WebUSB: ${raw}`;
}

export function formatUSBDeviceName(device: WebUSBDevice): string {
  const name = [device.manufacturerName, device.productName].filter(Boolean).join(' ').trim();
  const vid = device.vendorId.toString(16).toUpperCase().padStart(4, '0');
  const pid = device.productId.toString(16).toUpperCase().padStart(4, '0');
  return name ? `${name} (${vid}:${pid})` : `Máy in USB (${vid}:${pid})`;
}

// Mở thiết bị, chọn configuration và dò đúng interface + bulk OUT endpoint (ưu tiên USB Printer Class 0x07)
export async function openAndClaimUSBPrinter(device: WebUSBDevice): Promise<ClaimedUSBHandle> {
  if (!device.opened) {
    await device.open();
  }

  if (!device.configuration) {
    const configVal = device.configurations?.[0]?.configurationValue ?? 1;
    await device.selectConfiguration(configVal);
  }

  const config = device.configuration;
  if (!config || !config.interfaces || config.interfaces.length === 0) {
    throw new Error('Thiết bị USB không khai báo interface hợp lệ.');
  }

  // Sắp xếp ưu tiên USB Printer Class (0x07) trước
  const candidates: Array<{ ifaceNum: number; altSetting: number; epNum: number; isPrinterClass: boolean }> = [];

  for (const iface of config.interfaces) {
    for (const alt of iface.alternates) {
      const outEp =
        alt.endpoints.find((ep) => ep.direction === 'out' && ep.type === 'bulk') ||
        alt.endpoints.find((ep) => ep.direction === 'out');
      if (outEp) {
        candidates.push({
          ifaceNum: iface.interfaceNumber,
          altSetting: alt.alternateSetting,
          epNum: outEp.endpointNumber,
          isPrinterClass: alt.interfaceClass === 0x07,
        });
      }
    }
  }

  if (candidates.length === 0) {
    throw new Error('Không tìm thấy endpoint OUT trên thiết bị USB này (có thể không phải máy in ESC/POS).');
  }

  candidates.sort((a, b) => Number(b.isPrinterClass) - Number(a.isPrinterClass));

  let lastErr: unknown = null;
  for (const c of candidates) {
    try {
      await device.claimInterface(c.ifaceNum);
      if (c.altSetting !== 0) {
        try {
          await device.selectAlternateInterface(c.ifaceNum, c.altSetting);
        } catch {
          // Một số máy in không cần selectAlternateInterface
        }
      }
      return {
        device,
        interfaceNumber: c.ifaceNum,
        endpointNumber: c.epNum,
        deviceName: formatUSBDeviceName(device),
      };
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr || new Error('Unable to claim interface');
}

export async function requestUSBPrinter(): Promise<ClaimedUSBHandle> {
  const nav = navigator as WebUSBNavigator;
  if (!nav.usb) {
    throw new Error('Trình duyệt không hỗ trợ WebUSB (navigator.usb).');
  }
  // filters rỗng để hiện tất cả thiết bị USB cắm vào (iTP86 có nhiều biến thể VID/PID khác nhau)
  const device = await nav.usb.requestDevice({ filters: [] });
  const handle = await openAndClaimUSBPrinter(device);
  saveUSBDeviceMeta(device);
  return handle;
}

export async function autoReconnectUSBPrinter(): Promise<ClaimedUSBHandle | null> {
  const nav = navigator as WebUSBNavigator;
  if (!nav.usb) return null;

  const devices = await nav.usb.getDevices();
  if (devices.length === 0) return null;

  const saved = getSavedUSBDeviceMeta();
  let target = devices[0];
  if (saved) {
    const exact = devices.find(
      (d) =>
        d.vendorId === saved.vendorId &&
        d.productId === saved.productId &&
        (!saved.serialNumber || d.serialNumber === saved.serialNumber),
    );
    const byVidPid = devices.find((d) => d.vendorId === saved.vendorId && d.productId === saved.productId);
    if (exact) target = exact;
    else if (byVidPid) target = byVidPid;
  }

  return openAndClaimUSBPrinter(target);
}

export async function closeUSBPrinter(handle: ClaimedUSBHandle | null): Promise<void> {
  if (!handle) return;
  try {
    await handle.device.releaseInterface(handle.interfaceNumber);
  } catch {
    // ignore
  }
  try {
    if (handle.device.opened) {
      await handle.device.close();
    }
  } catch {
    // ignore
  }
}

// ============================================================
// RENDER NỘI DUNG BILL TIẾNG VIỆT SANG CANVAS -> RASTER BITMAP
// ============================================================

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function loadImageOptional(url?: string, timeoutMs = 1500): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let done = false;
    const finish = (val: HTMLImageElement | null) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function formatCommaNumber(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  return n.toLocaleString('en-US');
}

function formatDateShortVN(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatDateKitchenVN(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = d.getMonth() + 1;
  const yyyy = d.getFullYear();
  return `${dd} thg ${mm}, ${yyyy}`;
}

function formatTimeShortVN(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mi}`;
}

function extractBillNumber(code: string): string {
  const digits = code.replace(/\D+/g, '');
  if (digits.length >= 4) return digits.slice(-6);
  return code;
}

function guessUnitLabel(name: string, hasCombo?: boolean): string {
  const lower = name.toLowerCase();
  if (hasCombo || lower.includes('lẩu') || lower.includes('lau') || lower.includes('gỏi') || lower.includes('goi') || lower.includes('combo') || lower.includes('bò nhúng')) {
    return 'PHAN';
  }
  if (lower.includes('lon') || lower.includes('bia') || lower.includes('pepsi') || lower.includes('coca') || lower.includes('sting')) {
    return 'LON';
  }
  if (lower.includes('chai') || lower.includes('nước suối') || lower.includes('suối')) {
    return 'CHAI';
  }
  if (lower.includes('ly') || lower.includes('trà') || lower.includes('nước')) {
    return 'LY';
  }
  return 'MON';
}

type DrawOp = (ctx: CanvasRenderingContext2D, y: number) => number;

// Tạo canvas bitmap sắc nét theo form mẫu iPOS (bảng kẻ ô đen liền nét, chuẩn 80mm = 576 dots / 58mm = 384 dots)
export async function renderReceiptToCanvas(
  payload: PrintPayload,
  settings: RestaurantSettings,
): Promise<HTMLCanvasElement> {
  const activeSettings = payload.settingsOverride ? { ...settings, ...payload.settingsOverride } : settings;
  const paperWidth: PaperWidth = payload.paperWidthOverride || activeSettings.paperWidth || '80';
  const width = paperWidth === '58' ? 384 : 576;
  const padX = paperWidth === '58' ? 6 : 12;
  const contentW = width - padX * 2;
  const fontFamily = '"Roboto", "Arial", "DejaVu Sans", sans-serif';
  const scale = paperWidth === '58' ? 0.78 : 1;

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = width;
  measureCanvas.height = 10;
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('Không thể khởi tạo Canvas 2D context.');

  const ops: DrawOp[] = [];
  const addLine = (
    text: string,
    opts: { size: number; weight?: string; align?: 'left' | 'center' | 'right'; gapAfter?: number; maxW?: number } = { size: 22 },
  ) => {
    const px = Math.round(opts.size * scale);
    const weight = opts.weight || '700';
    mctx.font = `${weight} ${px}px ${fontFamily}`;
    const wrapped = wrapText(mctx, text, opts.maxW ?? contentW);
    const lineH = Math.round(px * 1.25);
    ops.push((ctx, y) => {
      ctx.font = `${weight} ${px}px ${fontFamily}`;
      ctx.fillStyle = '#000000';
      ctx.textBaseline = 'top';
      ctx.textAlign = opts.align || 'left';
      const x = opts.align === 'center' ? width / 2 : opts.align === 'right' ? width - padX : padX;
      let cy = y;
      for (const ln of wrapped) {
        ctx.fillText(ln, x, cy);
        cy += lineH;
      }
      return cy + (opts.gapAfter ?? 2);
    });
  };

  const addPair = (
    left: string,
    right: string,
    opts: { size: number; weight?: string; gapAfter?: number; leftWeight?: string; rightWeight?: string } = { size: 21 },
  ) => {
    const px = Math.round(opts.size * scale);
    const lw = opts.leftWeight || opts.weight || '700';
    const rw = opts.rightWeight || opts.weight || '700';
    const lineH = Math.round(px * 1.28);
    ops.push((ctx, y) => {
      ctx.fillStyle = '#000000';
      ctx.textBaseline = 'top';
      ctx.font = `${lw} ${px}px ${fontFamily}`;
      ctx.textAlign = 'left';
      ctx.fillText(left, padX, y);
      ctx.font = `${rw} ${px}px ${fontFamily}`;
      ctx.textAlign = 'right';
      ctx.fillText(right, width - padX, y);
      return y + lineH + (opts.gapAfter ?? 2);
    });
  };

  const addMetaColumns = (left: string, right: string, size = 20, gapAfter = 2) => {
    const px = Math.round(size * scale);
    const lineH = Math.round(px * 1.28);
    const rightColX = padX + Math.round(contentW * 0.56);
    ops.push((ctx, y) => {
      ctx.fillStyle = '#000000';
      ctx.textBaseline = 'top';
      ctx.font = `700 ${px}px ${fontFamily}`;
      ctx.textAlign = 'left';
      ctx.fillText(left, padX, y);
      ctx.fillText(right, rightColX, y);
      return y + lineH + gapAfter;
    });
  };

  const addSpacer = (px: number) => {
    ops.push((_, y) => y + px);
  };

  const addImage = (img: HTMLImageElement, maxSize: number, caption?: string) => {
    const ratio = img.width > 0 && img.height > 0 ? Math.min(maxSize / img.width, maxSize / img.height) : 1;
    const drawW = Math.round((img.width || maxSize) * ratio);
    const drawH = Math.round((img.height || maxSize) * ratio);
    ops.push((ctx, y) => {
      const x = Math.round((width - drawW) / 2);
      ctx.drawImage(img, x, y, drawW, drawH);
      return y + drawH + 4;
    });
    if (caption) {
      addLine(caption, { size: 17, weight: '700', align: 'center', gapAfter: 4 });
    }
  };

  const drawBorderedRow = (
    cols: number[],
    cells: Array<{ lines: string[]; align: 'left' | 'center' | 'right'; weight?: string }>,
    opts: { px: number; padY: number; padXCell: number; drawTop: boolean; strokeW?: number },
  ) => {
    const lineH = Math.round(opts.px * 1.24);
    const maxLines = Math.max(1, ...cells.map((c) => c.lines.length));
    const rowH = maxLines * lineH + opts.padY * 2;
    const strokeW = opts.strokeW ?? 1.8;

    ops.push((ctx, y) => {
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = strokeW;
      ctx.setLineDash([]);

      // Viền ngang trên (chỉ vẽ ở dòng đầu / header)
      if (opts.drawTop) {
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(padX + contentW, y);
        ctx.stroke();
      }

      // Viền ngang dưới
      ctx.beginPath();
      ctx.moveTo(padX, y + rowH);
      ctx.lineTo(padX + contentW, y + rowH);
      ctx.stroke();

      // Viền dọc trái + giữa + phải
      let cx = padX;
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx, y + rowH);
      for (let i = 0; i < cols.length; i++) {
        cx += cols[i];
        ctx.moveTo(cx, y);
        ctx.lineTo(cx, y + rowH);
      }
      ctx.stroke();

      // Nội dung chữ từng ô
      cx = padX;
      ctx.fillStyle = '#000000';
      ctx.textBaseline = 'top';
      for (let i = 0; i < cols.length; i++) {
        const cell = cells[i];
        const colW = cols[i];
        ctx.font = `${cell.weight || '700'} ${opts.px}px ${fontFamily}`;
        ctx.textAlign = cell.align;
        const tx =
          cell.align === 'center'
            ? cx + colW / 2
            : cell.align === 'right'
              ? cx + colW - opts.padXCell
              : cx + opts.padXCell;
        const totalTextH = cell.lines.length * lineH;
        const startTextY = y + Math.round((rowH - totalTextH) / 2);
        cell.lines.forEach((ln, idx) => {
          ctx.fillText(ln, tx, startTextY + idx * lineH);
        });
        cx += colW;
      }

      return y + rowH;
    });
  };

  const { kind, order, batch, printedAt, isTest } = payload;

  if (kind === 'kitchen_batch' && batch) {
    // ============================================================
    // FORM PHIẾU ĐẶT ĐỒ (BẾP) — GIỐNG MẪU iPOS
    // ============================================================
    const visibleItems = batch.items.filter((i) => !i.cancelled);
    const totalQty = visibleItems.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);

    addSpacer(8);
    addLine(
      isTest ? 'PHIẾU ĐẶT ĐỒ (IN THỬ)' : batch.type === 'add_on' ? 'PHIẾU ĐẶT ĐỒ (GỌI THÊM)' : 'PHIẾU ĐẶT ĐỒ',
      { size: 28, weight: '900', align: 'center', gapAfter: 4 },
    );
    addLine(order.tableName.toUpperCase(), { size: 28, weight: '900', align: 'center', gapAfter: 8 });

    addPair(`Giờ : ${formatTimeShortVN(batch.sentAt)}`, `Ngày: ${formatDateKitchenVN(batch.sentAt)}`, {
      size: 21,
      weight: '700',
      gapAfter: 2,
    });
    addLine(`Nhân viên: ${batch.staffName}`, { size: 21, weight: '700', gapAfter: 2 });
    addLine(`Số thứ tự: ${batch.batchNumber} (SL : ${totalQty})`, { size: 21, weight: '700', gapAfter: 4 });
    if (order.note) {
      addLine(`Ghi chú bàn: ${order.note}`, { size: 21, weight: '900', gapAfter: 4 });
    }
    addSpacer(4);

    // Bảng 3 cột kẻ ô: Tên món | SL | ĐVT
    const colName = Math.round(contentW * 0.68);
    const colQty = Math.round(contentW * 0.13);
    const colUnit = contentW - colName - colQty;
    const cols = [colName, colQty, colUnit];
    const px = Math.round(21 * scale);
    const cellPadX = paperWidth === '58' ? 5 : 8;

    drawBorderedRow(
      cols,
      [
        { lines: ['Tên món'], align: 'center', weight: '900' },
        { lines: ['SL'], align: 'center', weight: '900' },
        { lines: ['ĐVT'], align: 'center', weight: '900' },
      ],
      { px, padY: Math.round(7 * scale), padXCell: cellPadX, drawTop: true },
    );

    for (const it of visibleItems) {
      mctx.font = `700 ${px}px ${fontFamily}`;
      const nameLines: string[] = [...wrapText(mctx, it.name, colName - cellPadX * 2)];
      if (it.comboDetails && it.comboDetails.length > 0) {
        for (const d of it.comboDetails) {
          nameLines.push(...wrapText(mctx, `  - ${d}`, colName - cellPadX * 2));
        }
      }
      if (it.note) {
        nameLines.push(...wrapText(mctx, `  → ${it.note}`, colName - cellPadX * 2));
      }

      const unitText = guessUnitLabel(it.name, Boolean(it.comboDetails && it.comboDetails.length > 0));
      drawBorderedRow(
        cols,
        [
          { lines: nameLines, align: 'left', weight: '700' },
          { lines: [String(it.quantity)], align: 'center', weight: '800' },
          { lines: [unitText], align: 'center', weight: '700' },
        ],
        { px, padY: Math.round(7 * scale), padXCell: cellPadX, drawTop: false },
      );
    }

    addSpacer(10);
    addLine(`Mã HĐ: #${order.code} — In lúc ${formatTimeShortVN(printedAt)}`, {
      size: 17,
      weight: '700',
      align: 'center',
      gapAfter: 4,
    });
    addSpacer(14);
  } else {
    // ============================================================
    // FORM HÓA ĐƠN THANH TOÁN / TẠM TÍNH — GIỐNG MẪU iPOS
    // ============================================================
    const qrImg = !isTest ? await loadImageOptional(activeSettings.qrCodeUrl) : null;

    addSpacer(8);
    addLine(activeSettings.name.toUpperCase(), { size: 26, weight: '900', align: 'center', gapAfter: 2 });
    addLine(`Địa chỉ: ${activeSettings.address}`, { size: 19, weight: '700', align: 'center', gapAfter: 10 });

    const titleText = isTest
      ? `IN THỬ - HÓA ĐƠN THANH TOÁN`
      : kind === 'provisional'
        ? 'PHIẾU TẠM TÍNH – CHƯA PHẢI HÓA ĐƠN'
        : 'HÓA ĐƠN THANH TOÁN';

    addLine(titleText, { size: 28, weight: '900', align: 'center', gapAfter: 2 });
    addLine(`Số HĐ: ${extractBillNumber(order.code)}`, { size: 22, weight: '800', align: 'center', gapAfter: 10 });

    addMetaColumns(`Mã HĐ: #${order.code}`, `TN: ${order.staffName}`, 20, 2);
    addMetaColumns(`Bàn: ${order.tableName}`, `Ngày: ${formatDateShortVN(order.createdAt)}`, 20, 2);
    addMetaColumns(
      `Giờ vào: ${formatTimeShortVN(order.createdAt)}`,
      `Giờ ra: ${formatTimeShortVN(order.closedAt || printedAt)}`,
      20,
      6,
    );

    // Gộp món giống nhau
    const activeItems: { name: string; qty: number; price: number }[] = [];
    for (const b of order.batches) {
      for (const it of b.items) {
        if (it.cancelled) continue;
        const found = activeItems.find((x) => x.name === it.name && x.price === it.unitPrice);
        if (found) found.qty += it.quantity;
        else activeItems.push({ name: it.name, qty: it.quantity, price: it.unitPrice });
      }
    }

    // Bảng 5 cột kẻ ô đen liền nét: STT | Tên món | SL | Đơn giá | Thành tiền
    const colStt = Math.round(contentW * 0.085);
    const colQty = Math.round(contentW * 0.085);
    const colPrice = Math.round(contentW * 0.19);
    const colTotal = Math.round(contentW * 0.21);
    const colName = contentW - colStt - colQty - colPrice - colTotal;
    const cols = [colStt, colName, colQty, colPrice, colTotal];
    const hdrPx = Math.round(19 * scale);
    const rowPx = Math.round(20 * scale);
    const cellPadX = paperWidth === '58' ? 4 : 6;

    drawBorderedRow(
      cols,
      [
        { lines: ['STT'], align: 'center', weight: '900' },
        { lines: ['Tên món'], align: 'center', weight: '900' },
        { lines: ['SL'], align: 'center', weight: '900' },
        { lines: ['Đơn giá'], align: 'center', weight: '900' },
        { lines: ['Thành', 'tiền'], align: 'center', weight: '900' },
      ],
      { px: hdrPx, padY: Math.round(6 * scale), padXCell: cellPadX, drawTop: true },
    );

    for (let i = 0; i < activeItems.length; i++) {
      const it = activeItems[i];
      mctx.font = `700 ${rowPx}px ${fontFamily}`;
      const nameLines = wrapText(mctx, it.name, colName - cellPadX * 2);
      drawBorderedRow(
        cols,
        [
          { lines: [String(i + 1)], align: 'center', weight: '700' },
          { lines: nameLines, align: 'left', weight: '700' },
          { lines: [String(it.qty)], align: 'center', weight: '700' },
          { lines: [formatCommaNumber(it.price)], align: 'right', weight: '700' },
          { lines: [formatCommaNumber(it.qty * it.price)], align: 'right', weight: '700' },
        ],
        { px: rowPx, padY: Math.round(6 * scale), padXCell: cellPadX, drawTop: false },
      );
    }

    addSpacer(8);

    const totals = calculateOrderTotals({
      batches: order.batches,
      discountType: order.discountType,
      discountValue: order.discountValue,
      surchargePercent: order.surchargePercent,
    });
    const cur = activeSettings.currency || 'đ';

    addPair('Thành tiền:', `${formatCommaNumber(totals.subtotal)} ${cur}`, {
      size: 22,
      weight: '900',
      gapAfter: 2,
    });
    if (totals.discountAmount > 0) {
      addPair(
        `Giảm giá${order.discountType === 'percent' ? ` (${order.discountValue}%)` : ''}:`,
        `-${formatCommaNumber(totals.discountAmount)} ${cur}`,
        { size: 21, weight: '700', gapAfter: 2 },
      );
    }
    if (totals.surchargeAmount > 0) {
      addPair(`Phụ thu (${order.surchargePercent}%):`, `+${formatCommaNumber(totals.surchargeAmount)} ${cur}`, {
        size: 21,
        weight: '700',
        gapAfter: 2,
      });
    }

    addSpacer(2);
    addPair('Tổng tiền:', `${formatCommaNumber(totals.total)} ${cur}`, {
      size: 28,
      weight: '900',
      gapAfter: 4,
    });

    if (kind === 'receipt' && order.payments.length > 0) {
      let totalReceived = 0;
      let totalChange = 0;
      let hasCashDetail = false;
      for (const p of order.payments) {
        const label =
          p.method === 'cash'
            ? 'Thanh toán tiền mặt'
            : p.method === 'transfer'
              ? 'Chuyển khoản'
              : 'Thanh toán thẻ';
        addPair(label, `${formatCommaNumber(p.amount)} ${cur}`, { size: 21, weight: '700', gapAfter: 2 });
        if (typeof p.received === 'number' && p.received > 0) {
          totalReceived += p.received;
          hasCashDetail = true;
        } else {
          totalReceived += p.amount;
        }
        if (typeof p.change === 'number' && p.change > 0) {
          totalChange += p.change;
        }
      }
      if (hasCashDetail || order.payments.some((p) => p.method === 'cash')) {
        addPair('Đã nhận', `${formatCommaNumber(totalReceived)} ${cur}`, { size: 21, weight: '700', gapAfter: 2 });
        addPair('Tiền thừa', `${formatCommaNumber(totalChange)} ${cur}`, { size: 21, weight: '700', gapAfter: 4 });
      }
    }

    if (qrImg) {
      addSpacer(8);
      addImage(qrImg, paperWidth === '58' ? 160 : 200, 'Quét mã QR để chuyển khoản');
    }

    addSpacer(14);
    addLine(
      isTest ? `In thử WebUSB OK! (${paperWidth}mm — iPOS iTP86)` : activeSettings.thankYouNote || 'Cảm ơn Quý Khách',
      { size: 22, weight: '900', align: 'center', gapAfter: 4 },
    );
    if (activeSettings.phone) {
      addLine(`Hotline: ${activeSettings.phone}`, { size: 18, weight: '700', align: 'center', gapAfter: 4 });
    }
    addSpacer(14);
  }

  // Tính tổng chiều cao trước khi tạo canvas chính (tiết kiệm RAM cho Android 7.1 1GB)
  let totalHeight = 0;
  mctx.save();
  for (const op of ops) {
    totalHeight = op(mctx, totalHeight);
  }
  mctx.restore();

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.max(32, Math.ceil(totalHeight));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không thể tạo Canvas để xuất ảnh in.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let y = 0;
  for (const op of ops) {
    y = op(ctx, y);
  }

  return canvas;
}

// Chuyển canvas sang chuỗi lệnh ESC/POS raster (GS v 0), cắt theo dải 128px để tránh tràn buffer 4MB của máy in & tiết kiệm RAM
export function encodeCanvasToEscPosRaster(
  canvas: HTMLCanvasElement,
  autoCut = true,
  threshold = 170,
): Uint8Array {
  const width = canvas.width;
  const height = canvas.height;
  const widthBytes = Math.ceil(width / 8);

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không đọc được dữ liệu pixel từ Canvas.');
  const imgData = ctx.getImageData(0, 0, width, height).data;

  const chunks: Uint8Array[] = [];

  // ESC @ - Khởi tạo máy in
  chunks.push(new Uint8Array([0x1b, 0x40]));

  const bandHeight = 128;
  for (let startY = 0; startY < height; startY += bandHeight) {
    const sliceH = Math.min(bandHeight, height - startY);
    const dataLen = widthBytes * sliceH;
    const band = new Uint8Array(8 + dataLen);

    // GS v 0 m xL xH yL yH
    band[0] = 0x1d;
    band[1] = 0x76;
    band[2] = 0x30;
    band[3] = 0x00;
    band[4] = widthBytes & 0xff;
    band[5] = (widthBytes >> 8) & 0xff;
    band[6] = sliceH & 0xff;
    band[7] = (sliceH >> 8) & 0xff;

    let offset = 8;
    for (let y = 0; y < sliceH; y++) {
      const py = startY + y;
      for (let xb = 0; xb < widthBytes; xb++) {
        let byte = 0;
        for (let bit = 0; bit < 8; bit++) {
          const px = xb * 8 + bit;
          if (px < width) {
            const idx = (py * width + px) * 4;
            const r = imgData[idx];
            const g = imgData[idx + 1];
            const b = imgData[idx + 2];
            const a = imgData[idx + 3];
            // Nền trắng trong suốt xử lý thành trắng
            const lum = a < 128 ? 255 : 0.299 * r + 0.587 * g + 0.114 * b;
            if (lum < threshold) {
              byte |= 0x80 >> bit;
            }
          }
        }
        band[offset++] = byte;
      }
    }

    chunks.push(band);
  }

  // Đẩy giấy ra & cắt giấy tự động
  chunks.push(new Uint8Array([0x1b, 0x64, autoCut ? 0x04 : 0x02]));
  if (autoCut) {
    // GS V 66 0 - Partial cut (chuẩn ESC/POS cho iPOS iTP86)
    chunks.push(new Uint8Array([0x1d, 0x56, 0x42, 0x00]));
  }

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const combined = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    combined.set(c, pos);
    pos += c.length;
  }
  return combined;
}

// Gửi dữ liệu theo gói 4KB qua USB endpoint OUT để an toàn cho Android 7.1 Chrome & iTP86
export async function sendEscPosViaUSB(
  handle: ClaimedUSBHandle,
  payload: Uint8Array,
  chunkSize = 4096,
): Promise<void> {
  if (!handle.device.opened) {
    await openAndClaimUSBPrinter(handle.device);
  }
  for (let offset = 0; offset < payload.length; offset += chunkSize) {
    const slice = payload.slice(offset, offset + chunkSize);
    const result = await handle.device.transferOut(handle.endpointNumber, slice);
    if (result.status !== 'ok') {
      throw new Error(`transferOut trả về trạng thái bất thường: ${result.status}`);
    }
  }
}

export async function printPayloadViaWebUSB(
  handle: ClaimedUSBHandle,
  payload: PrintPayload,
  settings: RestaurantSettings,
): Promise<void> {
  const activeSettings = payload.settingsOverride ? { ...settings, ...payload.settingsOverride } : settings;
  const autoCut = activeSettings.printerAutoCut !== false;
  const canvas = await renderReceiptToCanvas(payload, settings);
  try {
    const escPosBytes = encodeCanvasToEscPosRaster(canvas, autoCut);
    await sendEscPosViaUSB(handle, escPosBytes);
  } finally {
    // Giải phóng bộ nhớ canvas ngay cho thiết bị RAM 1GB
    canvas.width = 0;
    canvas.height = 0;
  }
}
