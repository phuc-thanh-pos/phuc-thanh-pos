// Modal Xem trước / Chỉnh sửa hóa đơn / In nhiệt / Chia sẻ ảnh Zalo / Thanh toán đa hình thức
import React, { useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Edit3,
  Printer,
  QrCode,
  X,
} from 'lucide-react';
import { usePOS } from '../store/POSContext';
import type { Order, PaymentEntry, PaymentMethod } from '../types/pos';
import {
  calculateOrderTotals,
  formatDateTimeVN,
  formatVND,
  fromDatetimeLocalVN,
  toDatetimeLocalVN,
} from '../utils/format';

interface BillModalProps {
  order: Order;
  initialMode?: 'preview' | 'payment';
  onClose: () => void;
  onPaid?: () => void;
}

export const BillModal: React.FC<BillModalProps> = ({
  order: orderProp,
  initialMode = 'preview',
  onClose,
  onPaid,
}) => {
  const {
    orders,
    settings,
    currentUser,
    updateOrderMeta,
    markProvisionalPrinted,
    completePayment,
    triggerPrint,
    pushToast,
  } = usePOS();

  // Luôn lấy bản mới nhất từ store để cập nhật tức thì khi sửa
  const order = orders.find((o) => o.id === orderProp.id) || orderProp;

  const [mode, setMode] = useState<'preview' | 'edit' | 'payment'>(initialMode);
  const [discountType, setDiscountType] = useState<'percent' | 'amount'>(order.discountType);
  const [discountVal, setDiscountVal] = useState(String(order.discountValue || 0));
  const [surchargePct, setSurchargePct] = useState(String(order.surchargePercent || 0));
  const [guestCount, setGuestCount] = useState(String(order.guestCount || ''));
  const [note, setNote] = useState(order.note || '');
  const [startLocal, setStartLocal] = useState(toDatetimeLocalVN(order.createdAt));

  // Thanh toán
  const [payMethod, setPayMethod] = useState<PaymentMethod | 'split'>('cash');
  const [cashReceived, setCashReceived] = useState('');
  const [splitCash, setSplitCash] = useState('');
  const [splitTransfer, setSplitTransfer] = useState('');
  const [splitCard, setSplitCard] = useState('');

  const canPay = currentUser?.role === 'admin' || currentUser?.role === 'cashier';

  const activeItems = useMemo(() => {
    const arr: { name: string; qty: number; price: number }[] = [];
    for (const b of order.batches) {
      for (const it of b.items) {
        if (it.cancelled) continue;
        const exist = arr.find((x) => x.name === it.name && x.price === it.unitPrice);
        if (exist) exist.qty += it.quantity;
        else arr.push({ name: it.name, qty: it.quantity, price: it.unitPrice });
      }
    }
    return arr;
  }, [order.batches]);

  const totals = useMemo(
    () =>
      calculateOrderTotals({
        batches: order.batches,
        discountType: order.discountType,
        discountValue: order.discountValue,
        surchargePercent: order.surchargePercent,
      }),
    [order],
  );

  const cashReceivedNum = Number(cashReceived.replace(/\D/g, '')) || 0;
  const changeAmount = Math.max(0, cashReceivedNum - totals.total);

  const handleSaveBillMeta = async () => {
    await updateOrderMeta(
      order.id,
      {
        discountType,
        discountValue: Number(discountVal) || 0,
        surchargePercent: Number(surchargePct) || 0,
        guestCount: guestCount ? Number(guestCount) : undefined,
        note,
        createdAt: fromDatetimeLocalVN(startLocal),
      },
      'Cập nhật trên màn hình bill',
    );
    pushToast('Đã cập nhật thông tin hóa đơn.', 'success');
    setMode('preview');
  };

  const handlePrintProvisional = async () => {
    const updated = order.status === 'open' ? await markProvisionalPrinted(order.id) : order;
    triggerPrint({
      kind: order.status === 'paid' ? 'receipt' : 'provisional',
      order: updated || order,
      printedAt: new Date().toISOString(),
    });
  };

  const buildShareText = () => {
    const lines = [
      settings.name.toUpperCase(),
      settings.address,
      `Hotline: ${settings.phone}`,
      '------------------------',
      order.status === 'paid' ? 'HÓA ĐƠN THANH TOÁN' : 'PHIẾU TẠM TÍNH – CHƯA PHẢI HÓA ĐƠN',
      `Bàn: ${order.tableName} | Mã: ${order.code}`,
      `Giờ vào: ${formatDateTimeVN(order.createdAt)}`,
      '------------------------',
      ...activeItems.map(
        (it, i) =>
          `${i + 1}. ${it.name} (${it.qty} x ${formatVND(it.price, settings.currency)}) = ${formatVND(it.qty * it.price, settings.currency)}`,
      ),
      '------------------------',
      `Tạm tính: ${formatVND(totals.subtotal, settings.currency)}`,
    ];
    if (totals.discountAmount > 0) {
      lines.push(`Giảm giá: -${formatVND(totals.discountAmount, settings.currency)}`);
    }
    if (totals.surchargeAmount > 0) {
      lines.push(`Phụ thu: +${formatVND(totals.surchargeAmount, settings.currency)}`);
    }
    lines.push(`TỔNG CỘNG: ${formatVND(totals.total, settings.currency)}`);
    lines.push(settings.thankYouNote);
    return lines.join('\n');
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      pushToast('Đã chép nội dung hóa đơn để dán gửi Zalo.', 'success');
    } catch {
      pushToast('Không thể chép tự động trên trình duyệt này.', 'warning');
    }
  };

  // Tạo ảnh PNG phiếu tạm tính / hóa đơn để gửi khách qua Zalo
  const handleDownloadReceiptImage = () => {
    const width = 560;
    const lineH = 30;
    const summaryLines: { label: string; value: string; color?: string }[] = [
      { label: 'Tạm tính', value: formatVND(totals.subtotal, settings.currency) },
    ];
    if (totals.discountAmount > 0) {
      summaryLines.push({
        label: `Giảm giá${order.discountType === 'percent' ? ` (${order.discountValue}%)` : ''}`,
        value: `-${formatVND(totals.discountAmount, settings.currency)}`,
        color: '#9B1C1C',
      });
    }
    if (totals.surchargeAmount > 0) {
      summaryLines.push({
        label: `Phụ thu (${order.surchargePercent}%)`,
        value: `+${formatVND(totals.surchargeAmount, settings.currency)}`,
      });
    }
    const paymentLines =
      order.status === 'paid' && order.payments.length > 0
        ? order.payments.map((p) => ({
            label: p.method === 'cash' ? 'Tiền mặt' : p.method === 'transfer' ? 'Chuyển khoản' : 'Thẻ',
            value: formatVND(p.amount, settings.currency),
          }))
        : [];

    const height =
      300 +
      activeItems.length * lineH +
      summaryLines.length * 26 +
      (paymentLines.length > 0 ? paymentLines.length * 24 + 18 : 0) +
      140;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#9B1C1C';
    ctx.fillRect(0, 0, width, 12);

    ctx.fillStyle = '#1F1614';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(settings.name, width / 2, 54);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#5C4B44';
    ctx.fillText(settings.address, width / 2, 82);
    ctx.fillText(`Hotline: ${settings.phone}`, width / 2, 106);

    ctx.fillStyle = '#9B1C1C';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(
      order.status === 'paid' ? 'HÓA ĐƠN THANH TOÁN' : 'PHIẾU TẠM TÍNH – CHƯA PHẢI HÓA ĐƠN',
      width / 2,
      146,
    );

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1F1614';
    ctx.font = '16px sans-serif';
    ctx.fillText(`Bàn: ${order.tableName}   |   Mã: ${order.code}`, 28, 184);
    ctx.fillText(`Giờ vào: ${formatDateTimeVN(order.createdAt)}`, 28, 210);

    ctx.strokeStyle = '#D6D3D1';
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(28, 228);
    ctx.lineTo(width - 28, 228);
    ctx.stroke();
    ctx.setLineDash([]);

    let y = 258;
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('Món', 28, y);
    ctx.textAlign = 'right';
    ctx.fillText('SL', 370, y);
    ctx.fillText('Thành tiền', width - 28, y);
    y += 28;

    ctx.font = '15px sans-serif';
    for (const it of activeItems) {
      ctx.textAlign = 'left';
      ctx.fillText(it.name.slice(0, 28), 28, y);
      ctx.textAlign = 'right';
      ctx.fillText(String(it.qty), 370, y);
      ctx.fillText(formatVND(it.qty * it.price, settings.currency), width - 28, y);
      y += lineH;
    }

    ctx.strokeStyle = '#D6D3D1';
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(28, y);
    ctx.lineTo(width - 28, y);
    ctx.stroke();
    ctx.setLineDash([]);
    y += 26;

    ctx.font = '15px sans-serif';
    for (const row of summaryLines) {
      ctx.fillStyle = '#5C4B44';
      ctx.textAlign = 'left';
      ctx.fillText(row.label, 28, y);
      ctx.fillStyle = row.color || '#1F1614';
      ctx.textAlign = 'right';
      ctx.fillText(row.value, width - 28, y);
      y += 26;
    }

    y += 6;
    ctx.font = 'bold 24px sans-serif';
    ctx.fillStyle = '#9B1C1C';
    ctx.textAlign = 'left';
    ctx.fillText('TỔNG CỘNG', 28, y);
    ctx.textAlign = 'right';
    ctx.fillText(formatVND(totals.total, settings.currency), width - 28, y);

    if (paymentLines.length > 0) {
      y += 28;
      ctx.font = '14px sans-serif';
      for (const p of paymentLines) {
        ctx.fillStyle = '#5C4B44';
        ctx.textAlign = 'left';
        ctx.fillText(p.label, 28, y);
        ctx.fillStyle = '#1F1614';
        ctx.textAlign = 'right';
        ctx.fillText(p.value, width - 28, y);
        y += 24;
      }
    }

    y += 42;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5C4B44';
    ctx.font = '14px sans-serif';
    ctx.fillText(settings.thankYouNote.slice(0, 56), width / 2, y);

    const link = document.createElement('a');
    link.download = `Phieu_${order.code}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    pushToast('Đã tải ảnh phiếu tạm tính (gửi khách qua Zalo).', 'success');
  };

  const handleConfirmPayment = async () => {
    let entries: PaymentEntry[] = [];
    if (payMethod === 'split') {
      const c = Number(splitCash.replace(/\D/g, '')) || 0;
      const t = Number(splitTransfer.replace(/\D/g, '')) || 0;
      const card = Number(splitCard.replace(/\D/g, '')) || 0;
      if (c + t + card < totals.total) {
        pushToast('Tổng các khoản thanh toán chưa đủ tổng tiền bill.', 'warning');
        return;
      }
      if (c > 0) entries.push({ method: 'cash', amount: c });
      if (t > 0) entries.push({ method: 'transfer', amount: t });
      if (card > 0) entries.push({ method: 'card', amount: card });
    } else if (payMethod === 'cash') {
      entries = [
        {
          method: 'cash',
          amount: totals.total,
          received: cashReceivedNum || totals.total,
          change: changeAmount,
        },
      ];
    } else {
      entries = [{ method: payMethod, amount: totals.total }];
    }

    const paid = await completePayment(order.id, entries);
    if (paid) {
      triggerPrint({ kind: 'receipt', order: paid, printedAt: new Date().toISOString() });
      onPaid?.();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] rounded-2xl bg-white shadow-2xl flex flex-col overflow-hidden">
        {/* Đầu modal */}
        <div className="px-5 py-3.5 bg-[#7F1D1D] text-white flex items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-extrabold">
              {order.tableName} · {order.code}
            </h3>
            <p className="text-xs text-amber-200 tabular-nums">
              {order.status === 'paid' ? 'Đã thanh toán' : 'Đang mở'} · {formatVND(totals.total, settings.currency)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-lg hover:bg-white/10 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Thanh chuyển chế độ */}
        <div className="grid grid-cols-3 gap-1 p-1.5 bg-stone-100 border-b border-stone-200">
          <button
            type="button"
            onClick={() => setMode('preview')}
            className={`min-h-[40px] rounded-lg text-sm font-bold cursor-pointer ${
              mode === 'preview' ? 'bg-white text-red-800 shadow-sm' : 'text-stone-600'
            }`}
          >
            Xem phiếu
          </button>
          <button
            type="button"
            onClick={() => setMode('edit')}
            className={`min-h-[40px] rounded-lg text-sm font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
              mode === 'edit' ? 'bg-white text-red-800 shadow-sm' : 'text-stone-600'
            }`}
          >
            <Edit3 className="w-4 h-4" />
            Sửa bill
          </button>
          <button
            type="button"
            disabled={!canPay || order.status !== 'open'}
            onClick={() => setMode('payment')}
            className={`min-h-[40px] rounded-lg text-sm font-bold inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer ${
              mode === 'payment' ? 'bg-emerald-700 text-white shadow-sm' : 'text-stone-600'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            Thanh toán
          </button>
        </div>

        {/* Nội dung */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {mode === 'preview' && (
            <div className="max-w-md mx-auto rounded-xl border border-stone-300 bg-[#FFFCF7] p-5 font-sans text-sm text-stone-900">
              <div className="text-center border-b border-dashed border-stone-400 pb-3 mb-3">
                {settings.logoUrl && (
                  <img
                    src={settings.logoUrl}
                    alt="Logo quán"
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 object-contain mx-auto mb-1 rounded-lg"
                  />
                )}
                <div className="font-extrabold text-base uppercase text-[#9B1C1C]">
                  {settings.name}
                </div>
                {settings.slogan && <div className="text-xs text-stone-600">{settings.slogan}</div>}
                <div className="text-xs text-stone-600 mt-0.5">{settings.address}</div>
                <div className="text-xs text-stone-700 font-semibold">Hotline: {settings.phone}</div>
              </div>

              <div className="text-center font-extrabold text-xs tracking-wide mb-3">
                {order.status === 'paid'
                  ? 'HÓA ĐƠN THANH TOÁN'
                  : 'PHIẾU TẠM TÍNH – CHƯA PHẢI HÓA ĐƠN'}
              </div>

              <div className="text-xs space-y-0.5 mb-3 text-stone-700">
                <div className="flex justify-between">
                  <span>Bàn: <strong>{order.tableName}</strong></span>
                  <span>Số khách: {order.guestCount || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Mã bill: {order.code}</span>
                  <span>NV: {order.staffName}</span>
                </div>
                <div>Giờ vào: {formatDateTimeVN(order.createdAt)}</div>
              </div>

              <table className="w-full text-xs border-y border-dashed border-stone-400">
                <thead>
                  <tr className="text-stone-600">
                    <th className="text-left py-2">STT</th>
                    <th className="text-left py-2">Tên món</th>
                    <th className="text-right py-2">SL</th>
                    <th className="text-right py-2">ĐG</th>
                    <th className="text-right py-2">TT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 tabular-nums">
                  {activeItems.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-1.5">{idx + 1}</td>
                      <td className="py-1.5 pr-1 font-medium">{it.name}</td>
                      <td className="py-1.5 text-right">{it.qty}</td>
                      <td className="py-1.5 text-right">{Math.round(it.price / 1000)}K</td>
                      <td className="py-1.5 text-right font-semibold">
                        {formatVND(it.qty * it.price, settings.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-3 space-y-1 text-sm tabular-nums">
                <div className="flex justify-between">
                  <span>Tạm tính</span>
                  <span>{formatVND(totals.subtotal, settings.currency)}</span>
                </div>
                {totals.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>
                      Giảm giá {order.discountType === 'percent' ? `(${order.discountValue}%)` : ''}
                    </span>
                    <span>-{formatVND(totals.discountAmount, settings.currency)}</span>
                  </div>
                )}
                {totals.surchargeAmount > 0 && (
                  <div className="flex justify-between">
                    <span>Phụ thu ({order.surchargePercent}%)</span>
                    <span>+{formatVND(totals.surchargeAmount, settings.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-lg font-extrabold text-[#9B1C1C] border-t border-dashed border-stone-400 pt-2 mt-2">
                  <span>TỔNG CỘNG</span>
                  <span>{formatVND(totals.total, settings.currency)}</span>
                </div>
              </div>

              {settings.qrCodeUrl && (
                <div className="mt-4 text-center">
                  <img
                    src={settings.qrCodeUrl}
                    alt="QR chuyển khoản"
                    referrerPolicy="no-referrer"
                    className="w-36 h-36 object-contain mx-auto rounded-lg border border-stone-200 bg-white p-1"
                  />
                  <div className="text-xs text-stone-500 mt-1">Quét mã QR để chuyển khoản</div>
                </div>
              )}

              <div className="mt-4 pt-2 border-t border-dashed border-stone-400 text-center text-xs text-stone-600">
                {settings.thankYouNote}
              </div>
            </div>
          )}

          {mode === 'edit' && (
            <div className="space-y-4 max-w-md mx-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Kiểu giảm giá</label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as 'percent' | 'amount')}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white"
                  >
                    <option value="amount">Giảm tiền (VNĐ)</option>
                    <option value="percent">Giảm theo %</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Giá trị giảm</label>
                  <input
                    type="number"
                    min={0}
                    value={discountVal}
                    onChange={(e) => setDiscountVal(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Phụ thu (%)</label>
                  <input
                    type="number"
                    min={0}
                    value={surchargePct}
                    onChange={(e) => setSurchargePct(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Số khách</label>
                  <input
                    type="number"
                    min={1}
                    value={guestCount}
                    onChange={(e) => setGuestCount(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Giờ vào</label>
                <input
                  type="datetime-local"
                  value={startLocal}
                  onChange={(e) => setStartLocal(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Ghi chú bill</label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300"
                />
              </div>

              <button
                type="button"
                onClick={handleSaveBillMeta}
                className="w-full min-h-[48px] rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white font-bold cursor-pointer"
              >
                Lưu chỉnh sửa bill (có ghi nhật ký)
              </button>
            </div>
          )}

          {mode === 'payment' && (
            <div className="space-y-4 max-w-md mx-auto">
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 text-center">
                <div className="text-xs font-bold text-amber-900">Số tiền cần thanh toán</div>
                <div className="text-3xl font-extrabold text-[#9B1C1C] tabular-nums mt-1">
                  {formatVND(totals.total, settings.currency)}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { key: 'cash', label: 'Tiền mặt', icon: Banknote },
                    { key: 'transfer', label: 'Chuyển khoản', icon: QrCode },
                    { key: 'card', label: 'Thẻ', icon: CreditCard },
                    { key: 'split', label: 'Chia nhiều', icon: Edit3 },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setPayMethod(m.key)}
                      className={`min-h-[54px] rounded-xl border-2 text-xs font-bold flex flex-col items-center justify-center gap-1 cursor-pointer ${
                        payMethod === m.key
                          ? 'bg-[#9B1C1C] border-[#9B1C1C] text-white'
                          : 'bg-white border-stone-200 text-stone-700'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {m.label}
                    </button>
                  );
                })}
              </div>

              {payMethod === 'cash' && (
                <div className="space-y-2.5">
                  <label className="block text-sm font-bold text-stone-700">Tiền khách đưa (VNĐ)</label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    placeholder={String(totals.total)}
                    className="w-full min-h-[50px] px-4 rounded-xl border border-stone-300 text-xl font-bold tabular-nums"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {[totals.total, Math.ceil(totals.total / 50000) * 50000, Math.ceil(totals.total / 100000) * 100000, 500000, 1000000]
                      .filter((v, i, a) => a.indexOf(v) === i && v >= totals.total)
                      .map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setCashReceived(String(v))}
                          className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-amber-100 text-xs font-bold tabular-nums cursor-pointer"
                        >
                          {formatVND(v, settings.currency)}
                        </button>
                      ))}
                  </div>
                  <div className="flex items-center justify-between pt-2 text-base font-bold">
                    <span>Tiền thối lại:</span>
                    <span className="text-emerald-700 text-xl tabular-nums">
                      {formatVND(changeAmount, settings.currency)}
                    </span>
                  </div>
                </div>
              )}

              {payMethod === 'transfer' && settings.qrCodeUrl && (
                <div className="text-center p-3 rounded-xl border border-stone-200 bg-stone-50">
                  <img
                    src={settings.qrCodeUrl}
                    alt="QR chuyển khoản"
                    referrerPolicy="no-referrer"
                    className="w-44 h-44 object-contain mx-auto rounded-lg"
                  />
                  <p className="text-xs text-stone-600 mt-1">Đưa khách quét mã QR chuyển khoản</p>
                </div>
              )}

              {payMethod === 'split' && (
                <div className="space-y-2.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    value={splitCash}
                    onChange={(e) => setSplitCash(e.target.value)}
                    placeholder="Tiền mặt (VNĐ)"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-stone-300 tabular-nums"
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    value={splitTransfer}
                    onChange={(e) => setSplitTransfer(e.target.value)}
                    placeholder="Chuyển khoản (VNĐ)"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-stone-300 tabular-nums"
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    value={splitCard}
                    onChange={(e) => setSplitCard(e.target.value)}
                    placeholder="Quẹt thẻ (VNĐ)"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-stone-300 tabular-nums"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={handleConfirmPayment}
                className="w-full min-h-[54px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-lg font-extrabold cursor-pointer"
              >
                Xác nhận thanh toán & Đóng bàn
              </button>
            </div>
          )}
        </div>

        {/* Chân modal: In nhiệt & Chia sẻ */}
        {mode === 'preview' && (
          <div className="px-4 py-3 border-t border-stone-200 bg-stone-50 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePrintProvisional}
              className="flex-1 min-h-[46px] px-3 rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white font-bold inline-flex items-center justify-center gap-1.5 text-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              In nhiệt ({settings.paperWidth}mm)
            </button>
            <button
              type="button"
              onClick={handleDownloadReceiptImage}
              className="min-h-[46px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-red-950 font-bold inline-flex items-center gap-1.5 text-sm cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Tải ảnh
            </button>
            <button
              type="button"
              onClick={handleCopyText}
              className="min-h-[46px] px-3.5 rounded-xl bg-stone-200 hover:bg-stone-300 text-stone-800 font-semibold inline-flex items-center gap-1.5 text-sm cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              Chép Zalo
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
