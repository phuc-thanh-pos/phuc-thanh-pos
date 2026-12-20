// Vùng render ẩn trên màn hình, đưa thẳng ra document.body bằng Portal để in nhiệt (58mm / 80mm) chính xác không bị trang trắng
import React from 'react';
import { createPortal } from 'react-dom';
import { usePOS } from '../store/POSContext';
import { calculateOrderTotals, formatDateTimeVN, formatTimeVN, formatVND } from '../utils/format';

// Định dạng đơn giá gọn cho bill nhiệt mà không làm tròn sai các mức giá lẻ (vd 12.500đ -> 12,5K)
function formatUnitPriceShort(price: number, currency: string): string {
  if (price >= 1000) {
    const thousands = price / 1000;
    if (Number.isInteger(thousands)) return `${thousands}K`;
    return `${thousands.toFixed(1).replace('.', ',').replace(/,0$/, '')}K`;
  }
  return formatVND(price, currency);
}

export const PrintArea: React.FC = () => {
  const { printPayload, settings } = usePOS();

  if (typeof document === 'undefined') return null;

  if (!printPayload) {
    return createPortal(<div id="print-receipt-root" aria-hidden="true" />, document.body);
  }

  const { kind, order, batch, printedAt, paperWidthOverride, settingsOverride, isTest } = printPayload;
  const activeSettings = settingsOverride ? { ...settings, ...settingsOverride } : settings;
  const activePaperWidth = paperWidthOverride || activeSettings.paperWidth;
  const paperClass = activePaperWidth === '58' ? 'paper-58' : 'paper-80';

  if (kind === 'kitchen_batch' && batch) {
    return createPortal(
      <div id="print-receipt-root" className={paperClass}>
        <div style={{ textAlign: 'center', borderBottom: '1px dashed #000', paddingBottom: 6, marginBottom: 6 }}>
          <div style={{ fontWeight: 800, fontSize: 14 }}>PHIẾU BẾP — ĐỢT {batch.batchNumber}</div>
          <div style={{ fontWeight: 700, fontSize: 13 }}>
            {batch.type === 'add_on' ? '★ GỌI THÊM ★' : 'ĐƠN MỚI'}
          </div>
          <div style={{ fontSize: 16, fontWeight: 800, marginTop: 4 }}>{order.tableName}</div>
        </div>
        <div style={{ fontSize: 11, marginBottom: 6 }}>
          <div>Giờ gửi: {formatTimeVN(batch.sentAt)} — {formatDateTimeVN(batch.sentAt).split(' ')[1] || ''}</div>
          <div>Nhân viên: {batch.staffName}</div>
          <div>Mã bill: {order.code}</div>
          {order.note && <div><strong>Ghi chú bàn: {order.note}</strong></div>}
        </div>
        <div style={{ borderTop: '1px dashed #000', borderBottom: '1px dashed #000', padding: '6px 0' }}>
          {batch.items
            .filter((i) => !i.cancelled)
            .map((it) => (
              <div key={it.id} style={{ marginBottom: 6 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>
                  {it.quantity} x {it.name}
                </div>
                {it.comboDetails && it.comboDetails.length > 0 && (
                  <div style={{ paddingLeft: 10, fontSize: 10 }}>
                    {it.comboDetails.map((d, idx) => (
                      <div key={idx}>• {d}</div>
                    ))}
                  </div>
                )}
                {it.note && (
                  <div style={{ paddingLeft: 10, fontWeight: 700 }}>→ {it.note}</div>
                )}
              </div>
            ))}
        </div>
        <div style={{ textAlign: 'center', marginTop: 6, fontSize: 10 }}>In lúc: {formatDateTimeVN(printedAt)}</div>
      </div>,
      document.body,
    );
  }

  // Gộp món cùng tên + đơn giá cho hóa đơn khách hàng
  const activeItems: { name: string; qty: number; price: number; note?: string }[] = [];
  for (const b of order.batches) {
    for (const it of b.items) {
      if (it.cancelled) continue;
      const existing = activeItems.find((x) => x.name === it.name && x.price === it.unitPrice);
      if (existing) existing.qty += it.quantity;
      else activeItems.push({ name: it.name, qty: it.quantity, price: it.unitPrice, note: it.note });
    }
  }
  const totals = calculateOrderTotals({
    batches: order.batches,
    discountType: order.discountType,
    discountValue: order.discountValue,
    surchargePercent: order.surchargePercent,
  });

  return createPortal(
    <div id="print-receipt-root" className={paperClass}>
      <div style={{ textAlign: 'center', borderBottom: '1px dashed #000', paddingBottom: 6, marginBottom: 6 }}>
        {activeSettings.logoUrl && (
          <img
            src={activeSettings.logoUrl}
            alt="Logo"
            referrerPolicy="no-referrer"
            style={{ width: 44, height: 44, objectFit: 'contain', margin: '0 auto 4px' }}
          />
        )}
        <div style={{ fontWeight: 800, fontSize: 14, textTransform: 'uppercase' }}>{activeSettings.name}</div>
        {activeSettings.slogan && <div style={{ fontSize: 10 }}>{activeSettings.slogan}</div>}
        <div style={{ fontSize: 10 }}>{activeSettings.address}</div>
        <div style={{ fontSize: 10 }}>SĐT: {activeSettings.phone}</div>
      </div>

      <div style={{ textAlign: 'center', fontWeight: 800, fontSize: 12, margin: '6px 0' }}>
        {isTest
          ? `PHIẾU IN THỬ — KHỔ ${activePaperWidth}MM`
          : kind === 'provisional'
            ? 'PHIẾU TẠM TÍNH – CHƯA PHẢI HÓA ĐƠN'
            : 'HÓA ĐƠN THANH TOÁN'}
      </div>

      <div style={{ fontSize: 10, marginBottom: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Bàn: <strong>{order.tableName}</strong></span>
          <span>Số khách: {order.guestCount || '-'}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Mã: {order.code}</span>
          <span>NV: {order.staffName}</span>
        </div>
        <div>Giờ vào: {formatDateTimeVN(order.createdAt)}</div>
        <div>Giờ in: {formatDateTimeVN(printedAt)}</div>
      </div>

      <table style={{ borderTop: '1px dashed #000', borderBottom: '1px dashed #000', fontSize: 10 }}>
        <thead>
          <tr>
            <th style={{ textAlign: 'left', padding: '4px 0' }}>STT</th>
            <th style={{ textAlign: 'left', padding: '4px 2px' }}>Tên món</th>
            <th style={{ textAlign: 'right', padding: '4px 2px' }}>SL</th>
            <th style={{ textAlign: 'right', padding: '4px 2px' }}>ĐG</th>
            <th style={{ textAlign: 'right', padding: '4px 0' }}>TT</th>
          </tr>
        </thead>
        <tbody>
          {activeItems.map((it, idx) => (
            <tr key={idx} style={{ borderTop: '1px dotted #ccc' }}>
              <td style={{ padding: '3px 0', verticalAlign: 'top' }}>{idx + 1}</td>
              <td style={{ padding: '3px 2px', verticalAlign: 'top' }}>{it.name}</td>
              <td style={{ padding: '3px 2px', textAlign: 'right', verticalAlign: 'top' }}>{it.qty}</td>
              <td style={{ padding: '3px 2px', textAlign: 'right', verticalAlign: 'top' }}>
                {formatUnitPriceShort(it.price, activeSettings.currency)}
              </td>
              <td style={{ padding: '3px 0', textAlign: 'right', verticalAlign: 'top' }}>
                {formatVND(it.qty * it.price, activeSettings.currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div style={{ marginTop: 6, fontSize: 11 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Tạm tính:</span>
          <span>{formatVND(totals.subtotal, activeSettings.currency)}</span>
        </div>
        {totals.discountAmount > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>
              Giảm giá {order.discountType === 'percent' ? `(${order.discountValue}%)` : ''}:
            </span>
            <span>-{formatVND(totals.discountAmount, activeSettings.currency)}</span>
          </div>
        )}
        {totals.surchargeAmount > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Phụ thu ({order.surchargePercent}%):</span>
            <span>+{formatVND(totals.surchargeAmount, activeSettings.currency)}</span>
          </div>
        )}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontWeight: 800,
            fontSize: 14,
            borderTop: '1px dashed #000',
            paddingTop: 4,
            marginTop: 4,
          }}
        >
          <span>TỔNG CỘNG:</span>
          <span>{formatVND(totals.total, activeSettings.currency)}</span>
        </div>
      </div>

      {kind === 'receipt' && order.payments.length > 0 && (
        <div style={{ marginTop: 4, fontSize: 10 }}>
          {order.payments.map((p, idx) => (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>
                {p.method === 'cash' ? 'Tiền mặt' : p.method === 'transfer' ? 'Chuyển khoản' : 'Thẻ'}:
              </span>
              <span>{formatVND(p.amount, activeSettings.currency)}</span>
            </div>
          ))}
        </div>
      )}

      {activeSettings.qrCodeUrl && (
        <div style={{ textAlign: 'center', marginTop: 8 }}>
          <img
            src={activeSettings.qrCodeUrl}
            alt="QR chuyển khoản"
            referrerPolicy="no-referrer"
            style={{ width: 120, height: 120, objectFit: 'contain', margin: '0 auto' }}
          />
          <div style={{ fontSize: 9, marginTop: 2 }}>Quét mã QR để chuyển khoản</div>
        </div>
      )}

      <div style={{ textAlign: 'center', marginTop: 8, fontSize: 10, borderTop: '1px dashed #000', paddingTop: 6 }}>
        {isTest
          ? 'Kết nối máy in nhiệt thành công! Chữ rõ, căn lề chuẩn.'
          : activeSettings.thankYouNote}
      </div>
    </div>,
    document.body,
  );
};
