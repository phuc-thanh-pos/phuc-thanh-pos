// Vẽ bill lên Canvas 576 điểm (80mm, 203dpi) để tiếng Việt không lỗi font
import type { PrintPayload, RestaurantSettings } from '../types/pos';
import { calculateOrderTotals, formatDateTimeVN, formatTimeVN, formatVND } from '../utils/format';

const W = 576;

function loadImg(src?: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    if (!src) return res(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const t = setTimeout(() => res(null), 4000);
    img.onload = () => { clearTimeout(t); res(img); };
    img.onerror = () => { clearTimeout(t); res(null); };
    img.src = src;
  });
}

export async function renderBill(p: PrintPayload, s: RestaurantSettings): Promise<HTMLCanvasElement> {
  const ops: ((c: CanvasRenderingContext2D) => void)[] = [];
  let y = 8;
  const m = document.createElement('canvas').getContext('2d')!;
  const font = (size: number, bold: boolean) => `${bold ? 'bold ' : ''}${size}px sans-serif`;

  const wrap = (text: string, max: number, f: string) => {
    m.font = f;
    const lines: string[] = [];
    let line = '';
    for (const word of String(text).split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && m.measureText(next).width > max) { lines.push(line); line = word; } else line = next;
    }
    return [...lines, line];
  };
  const put = (text: string, x: number, at: number, f: string, align: CanvasTextAlign) =>
    ops.push((c) => { c.font = f; c.textAlign = align; c.fillText(text, x, at); });
  const text = (str: string, size = 24, bold = false, center = false) => {
    for (const l of wrap(str, W - 8, font(size, bold))) {
      put(l, center ? W / 2 : 4, y, font(size, bold), center ? 'center' : 'left');
      y += size * 1.35;
    }
  };
  const pair = (a: string, b: string, size = 24, bold = false) => {
    put(a, 4, y, font(size, bold), 'left');
    put(b, W - 4, y, font(size, bold), 'right');
    y += size * 1.35;
  };
  const rule = () => {
    const at = y + 4;
    ops.push((c) => { for (let x = 0; x < W; x += 14) c.fillRect(x, at, 8, 2); });
    y += 14;
  };
  const image = (img: HTMLImageElement | null, size: number) => {
    if (!img) return;
    const at = y;
    ops.push((c) => c.drawImage(img, (W - size) / 2, at, size, size));
    y += size + 8;
  };
  const money = (n: number) => formatVND(n, s.currency);
  const { order, batch, kind } = p;

  if (kind === 'kitchen_batch' && batch) {
    text(`PHIẾU BẾP — ĐỢT ${batch.batchNumber}`, 32, true, true);
    text(batch.type === 'add_on' ? '★ GỌI THÊM ★' : 'ĐƠN MỚI', 28, true, true);
    text(order.tableName, 44, true, true);
    text(`Giờ gửi: ${formatTimeVN(batch.sentAt)} · NV: ${batch.staffName}`);
    text(`Mã bill: ${order.code}`);
    if (order.note) text(`Ghi chú bàn: ${order.note}`, 26, true);
    rule();
    for (const it of batch.items.filter((i) => !i.cancelled)) {
      text(`${it.quantity} x ${it.name}`, 32, true);
      it.comboDetails?.forEach((d) => text(`  • ${d}`, 22));
      if (it.note) text(`  → ${it.note}`, 26, true);
    }
    rule();
    text(`In lúc: ${formatDateTimeVN(p.printedAt)}`, 20, false, true);
  } else {
    image(await loadImg(s.logoUrl), 96);
    text(s.name.toUpperCase(), 32, true, true);
    if (s.slogan) text(s.slogan, 22, false, true);
    text(s.address, 22, false, true);
    text(`SĐT: ${s.phone}`, 24, true, true);
    rule();
    text(p.isTest ? 'PHIẾU IN THỬ' : kind === 'provisional' ? 'PHIẾU TẠM TÍNH – CHƯA PHẢI HÓA ĐƠN' : 'HÓA ĐƠN THANH TOÁN', 28, true, true);
    pair(`Bàn: ${order.tableName}`, `Khách: ${order.guestCount || '-'}`);
    pair(`Mã: ${order.code}`, `NV: ${order.staffName}`);
    text(`Giờ vào: ${formatDateTimeVN(order.createdAt)}`);
    text(`Giờ in: ${formatDateTimeVN(p.printedAt)}`);
    rule();
    const items = new Map<string, { name: string; qty: number; price: number }>();
    for (const b of order.batches) for (const it of b.items) {
      if (it.cancelled) continue;
      const key = `${it.name}|${it.unitPrice}`;
      const cur = items.get(key) || { name: it.name, qty: 0, price: it.unitPrice };
      cur.qty += it.quantity;
      items.set(key, cur);
    }
    let n = 0;
    for (const it of items.values()) {
      text(`${++n}. ${it.name}`, 25, true);
      pair(`    ${it.qty} x ${money(it.price)}`, money(it.qty * it.price), 23);
    }
    rule();
    const t = calculateOrderTotals(order);
    pair('Tạm tính:', money(t.subtotal));
    if (t.discountAmount > 0) pair('Giảm giá:', `-${money(t.discountAmount)}`);
    if (t.surchargeAmount > 0) pair(`Phụ thu (${order.surchargePercent}%):`, `+${money(t.surchargeAmount)}`);
    pair('TỔNG CỘNG:', money(t.total), 34, true);
    if (kind === 'receipt') for (const pm of order.payments)
      pair(`${pm.method === 'cash' ? 'Tiền mặt' : pm.method === 'transfer' ? 'Chuyển khoản' : 'Thẻ'}:`, money(pm.amount));
    const qr = await loadImg(s.qrCodeUrl);
    if (qr) { image(qr, 260); text('Quét mã QR để chuyển khoản', 20, false, true); }
    else if (s.qrCodeUrl) text('(Không tải được mã QR)', 20, false, true);
    rule();
    text(s.thankYouNote || '', 22, true, true);
  }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = Math.ceil(y + 8);
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, W, canvas.height);
  c.fillStyle = '#000';
  c.textBaseline = 'top';
  ops.forEach((op) => op(c));
  return canvas;
}
