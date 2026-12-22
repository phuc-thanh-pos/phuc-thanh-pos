// WebUSB + ESC/POS raster cho máy in 80mm (iPOS iTP86)
const usb = () => (navigator as any).usb;
let device: any = null;
let endpoint = 0;

export const usbSupported = () => !!usb();
export const printerReady = () => !!device?.opened;

async function open(d: any) {
  await d.open();
  if (!d.configuration) await d.selectConfiguration(1);
  const ifaces = [...d.configuration.interfaces].sort(
    (a: any) => (a.alternates[0].interfaceClass === 7 ? -1 : 1));
  for (const i of ifaces) {
    const out = i.alternates[0].endpoints.find((e: any) => e.direction === 'out' && e.type === 'bulk');
    if (!out) continue;
    try {
      await d.claimInterface(i.interfaceNumber);
    } catch (e) {
      await d.close();
      throw new Error('Không claim được máy in: Android (driver kernel) hoặc app khác đang giữ cổng USB. ' + e);
    }
    device = d;
    endpoint = out.endpointNumber;
    return;
  }
  await d.close();
  throw new Error('Thiết bị này không có cổng gửi dữ liệu (không phải máy in?).');
}

/** Lần đầu: bắt buộc gọi từ thao tác bấm nút */
export async function requestPrinter() {
  await open(await usb().requestDevice({ filters: [] }));
}

export async function reconnectPrinter(): Promise<boolean> {
  if (printerReady()) return true;
  const list = await usb().getDevices();
  for (const d of list) {
    try { await open(d); return true; } catch (e) { console.warn(e); }
  }
  return false;
}

export async function printCanvas(canvas: HTMLCanvasElement, cut: boolean) {
  if (!(await reconnectPrinter())) throw new Error('Chưa kết nối máy in USB.');
  const w = canvas.width, h = canvas.height, rowBytes = w / 8;
  const px = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const send = async (bytes: Uint8Array) => {
    const r = await device.transferOut(endpoint, bytes);
    if (r.status !== 'ok') throw new Error('Lỗi truyền USB: ' + r.status);
  };
  try {
    await send(new Uint8Array([0x1b, 0x40]));
    // Cắt ảnh thành dải 128 dòng để không tràn bộ đệm máy in / RAM
    for (let top = 0; top < h; top += 128) {
      const rows = Math.min(128, h - top);
      const buf = new Uint8Array(8 + rowBytes * rows);
      buf.set([0x1d, 0x76, 0x30, 0, rowBytes & 255, rowBytes >> 8, rows & 255, rows >> 8]);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < w; x++) {
          const p = ((top + y) * w + x) * 4;
          if (px[p] * 0.299 + px[p + 1] * 0.587 + px[p + 2] * 0.114 < 160) {
            buf[8 + y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
          }
        }
      }
      await send(buf);
    }
    await send(new Uint8Array(cut ? [0x1b, 0x64, 3, 0x1d, 0x56, 0x42, 0] : [0x1b, 0x64, 5]));
  } catch (e) {
    try { await device.close(); } catch { /* đã rút cáp */ }
    device = null;
    throw e;
  }
}
