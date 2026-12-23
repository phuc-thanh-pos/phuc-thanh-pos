// Vùng render ẩn trên màn hình, đưa thẳng ra document.body bằng Portal để in nhiệt AirPrint (80mm / 58mm) chuẩn mẫu bảng kẻ ô iPOS
import React from 'react';
import { createPortal } from 'react-dom';
import { usePOS } from '../store/POSContext';
import { calculateOrderTotals } from '../utils/format';

function formatCommaNumber(amount: number): string {
  return Math.round(Number(amount) || 0).toLocaleString('en-US');
}

function formatDateShortVN(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function formatDateKitchenVN(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')} thg ${d.getMonth() + 1}, ${d.getFullYear()}`;
}

function formatTimeShortVN(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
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

const cellBorder: React.CSSProperties = {
  border: '1px solid #000',
  padding: '4px 5px',
  verticalAlign: 'middle',
};

export const PrintArea: React.FC = () => {
  const { printPayload, settings } = usePOS();

  if (typeof document === 'undefined') return null;

  if (!printPayload) {
    return createPortal(<div id="print-receipt-root" aria-hidden="true" />, document.body);
  }

  const { kind, order, batch, printedAt, paperWidthOverride, settingsOverride, isTest } = printPayload;
  const activeSettings = settingsOverride ? { ...settings, ...settingsOverride } : settings;
  const activePaperWidth = paperWidthOverride || activeSettings.paperWidth || '80';
  const paperClass = activePaperWidth === '58' ? 'paper-58' : 'paper-80';
  const autoCut = activeSettings.printerAutoCut !== false;
  const cur = activeSettings.currency || 'đ';

  if (kind === 'kitchen_batch' && batch) {
    const visibleItems = batch.items.filter((i) => !i.cancelled);
    const totalQty = visibleItems.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);

    return createPortal(
      <div
        id="print-receipt-root"
        className={paperClass}
        style={{ paddingBottom: autoCut ? '8mm' : '2mm', fontFamily: 'Roboto, Arial, sans-serif' }}
      >
        <div className="print-block" style={{ textAlign: 'center', marginBottom: 6 }}>
          <div style={{ fontWeight: 900, fontSize: activePaperWidth === '58' ? 14 : 16 }}>
            {isTest ? 'PHIẾU ĐẶT ĐỒ (IN THỬ)' : batch.type === 'add_on' ? 'PHIẾU ĐẶT ĐỒ (GỌI THÊM)' : 'PHIẾU ĐẶT ĐỒ'}
          </div>
          <div style={{ fontWeight: 900, fontSize: activePaperWidth === '58' ? 14 : 16, marginTop: 2 }}>
            {order.tableName.toUpperCase()}
          </div>
        </div>

        <div className="print-block" style={{ fontSize: activePaperWidth === '58' ? 10 : 12, fontWeight: 700, marginBottom: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Giờ : {formatTimeShortVN(batch.sentAt)}</span>
            <span>Ngày: {formatDateKitchenVN(batch.sentAt)}</span>
          </div>
          <div>Nhân viên: {batch.staffName}</div>
          <div>Số thứ tự: {batch.batchNumber} (SL : {totalQty})</div>
          {order.note && (
            <div style={{ marginTop: 2, fontWeight: 900 }}>Ghi chú bàn: {order.note}</div>
          )}
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: activePaperWidth === '58' ? 10 : 12 }}>
          <thead>
            <tr>
              <th style={{ ...cellBorder, textAlign: 'center', fontWeight: 900 }}>Tên món</th>
              <th style={{ ...cellBorder, textAlign: 'center', fontWeight: 900, width: 38 }}>SL</th>
              <th style={{ ...cellBorder, textAlign: 'center', fontWeight: 900, width: 52 }}>ĐVT</th>
            </tr>
          </thead>
          <tbody>
            {visibleItems.map((it) => (
              <tr key={it.id}>
                <td style={{ ...cellBorder, textAlign: 'left', fontWeight: 700 }}>
                  <div>{it.name}</div>
                  {it.comboDetails && it.comboDetails.length > 0 && (
                    <div style={{ paddingLeft: 10, fontSize: activePaperWidth === '58' ? 9 : 11 }}>
                      {it.comboDetails.map((d, idx) => (
                        <div key={idx}>- {d}</div>
                      ))}
                    </div>
                  )}
                  {it.note && (
                    <div style={{ paddingLeft: 10, fontWeight: 900 }}>→ {it.note}</div>
                  )}
                </td>
                <td style={{ ...cellBorder, textAlign: 'center', fontWeight: 800 }}>{it.quantity}</td>
                <td style={{ ...cellBorder, textAlign: 'center', fontWeight: 700 }}>
                  {guessUnitLabel(it.name, Boolean(it.comboDetails && it.comboDetails.length > 0))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="print-block" style={{ textAlign: 'center', marginTop: 8, fontSize: 10, fontWeight: 700 }}>
          Mã HĐ: #{order.code} — In lúc {formatTimeShortVN(printedAt)}
          {autoCut && <div style={{ marginTop: 10, fontSize: 9 }}>- - - - - ✂ - - - - -</div>}
        </div>
      </div>,
      document.body,
    );
  }

  // Gộp món cùng tên + đơn giá cho hóa đơn khách hàng
  const activeItems: { name: string; qty: number; price: number }[] = [];
  for (const b of order.batches) {
    for (const it of b.items) {
      if (it.cancelled) continue;
      const existing = activeItems.find((x) => x.name === it.name && x.price === it.unitPrice);
      if (existing) existing.qty += it.quantity;
      else activeItems.push({ name: it.name, qty: it.quantity, price: it.unitPrice });
    }
  }
  const totals = calculateOrderTotals({
    batches: order.batches,
    discountType: order.discountType,
    discountValue: order.discountValue,
    surchargePercent: order.surchargePercent,
  });

  const totalReceived = order.payments.reduce(
    (sum, p) => sum + (typeof p.received === 'number' && p.received > 0 ? p.received : p.amount),
    0,
  );
  const totalChange = order.payments.reduce((sum, p) => sum + (typeof p.change === 'number' ? p.change : 0), 0);

  return createPortal(
    <div
      id="print-receipt-root"
      className={paperClass}
      style={{ paddingBottom: autoCut ? '8mm' : '2mm', fontFamily: 'Roboto, Arial, sans-serif' }}
    >
      <div className="print-block" style={{ textAlign: 'center', marginBottom: 8 }}>
        <div style={{ fontWeight: 900, fontSize: activePaperWidth === '58' ? 13 : 15, textTransform: 'uppercase' }}>
          {activeSettings.name}
        </div>
        <div style={{ fontSize: activePaperWidth === '58' ? 9 : 11, fontWeight: 700, marginTop: 2 }}>
          Địa chỉ: {activeSettings.address}
        </div>
      </div>

      <div className="print-block" style={{ textAlign: 'center', marginBottom: 8 }}>
        <div style={{ fontWeight: 900, fontSize: activePaperWidth === '58' ? 13 : 16 }}>
          {isTest
            ? 'IN THỬ - HÓA ĐƠN THANH TOÁN'
            : kind === 'provisional'
              ? 'PHIẾU TẠM TÍNH – CHƯA PHẢI HÓA ĐƠN'
              : 'HÓA ĐƠN THANH TOÁN'}
        </div>
        <div style={{ fontWeight: 800, fontSize: activePaperWidth === '58' ? 11 : 13, marginTop: 2 }}>
          Số HĐ: {extractBillNumber(order.code)}
        </div>
      </div>

      <div
        className="print-block"
        style={{
          display: 'grid',
          gridTemplateColumns: '1.2fr 1fr',
          gap: '2px 6px',
          fontSize: activePaperWidth === '58' ? 9 : 11,
          fontWeight: 700,
          marginBottom: 6,
        }}
      >
        <div>Mã HĐ: #{order.code}</div>
        <div>TN: {order.staffName}</div>
        <div>Bàn: {order.tableName}</div>
        <div>Ngày: {formatDateShortVN(order.createdAt)}</div>
        <div>Giờ vào: {formatTimeShortVN(order.createdAt)}</div>
        <div>Giờ ra: {formatTimeShortVN(order.closedAt || printedAt)}</div>
      </div>

      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: activePaperWidth === '58' ? 9 : 11 }}>
        <thead>
          <tr>
            <th style={{ ...cellBorder, textAlign: 'center', fontWeight: 900, width: 28 }}>STT</th>
            <th style={{ ...cellBorder, textAlign: 'center', fontWeight: 900 }}>Tên món</th>
            <th style={{ ...cellBorder, textAlign: 'center', fontWeight: 900, width: 28 }}>SL</th>
            <th style={{ ...cellBorder, textAlign: 'center', fontWeight: 900, width: 58 }}>Đơn giá</th>
            <th style={{ ...cellBorder, textAlign: 'center', fontWeight: 900, width: 62 }}>
              Thành<br />tiền
            </th>
          </tr>
        </thead>
        <tbody>
          {activeItems.map((it, idx) => (
            <tr key={idx}>
              <td style={{ ...cellBorder, textAlign: 'center', fontWeight: 700 }}>{idx + 1}</td>
              <td
                style={{
                  ...cellBorder,
                  textAlign: 'left',
                  fontWeight: 700,
                  fontSize: activePaperWidth === '58' ? 11 : 13,
                  overflowWrap: 'anywhere',
                  wordBreak: 'break-word',
                }}
              >
                {it.name}
              </td>
              <td style={{ ...cellBorder, textAlign: 'center', fontWeight: 700 }}>{it.qty}</td>
              <td style={{ ...cellBorder, textAlign: 'right', fontWeight: 700 }}>{formatCommaNumber(it.price)}</td>
              <td style={{ ...cellBorder, textAlign: 'right', fontWeight: 700 }}>{formatCommaNumber(it.qty * it.price)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="print-block" style={{ marginTop: 8, fontSize: activePaperWidth === '58' ? 10 : 12, fontWeight: 700 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900 }}>
          <span>Thành tiền:</span>
          <span>{formatCommaNumber(totals.subtotal)} {cur}</span>
        </div>
        {totals.discountAmount > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Giảm giá{order.discountType === 'percent' ? ` (${order.discountValue}%)` : ''}:</span>
            <span>-{formatCommaNumber(totals.discountAmount)} {cur}</span>
          </div>
        )}
        {totals.surchargeAmount > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Phụ thu ({order.surchargePercent}%):</span>
            <span>+{formatCommaNumber(totals.surchargeAmount)} {cur}</span>
          </div>
        )}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontWeight: 900,
            fontSize: activePaperWidth === '58' ? 13 : 16,
            marginTop: 4,
          }}
        >
          <span>Tổng tiền:</span>
          <span>{formatCommaNumber(totals.total)} {cur}</span>
        </div>
      </div>

      {kind === 'receipt' && order.payments.length > 0 && (
        <div className="print-block" style={{ marginTop: 4, fontSize: activePaperWidth === '58' ? 10 : 11, fontWeight: 700 }}>
          {order.payments.map((p, idx) => (
            <div key={idx} style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>
                {p.method === 'cash' ? 'Thanh toán tiền mặt' : p.method === 'transfer' ? 'Chuyển khoản' : 'Thanh toán thẻ'}
              </span>
              <span>{formatCommaNumber(p.amount)} {cur}</span>
            </div>
          ))}
          {order.payments.some((p) => p.method === 'cash' || (typeof p.received === 'number' && p.received > 0)) && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Đã nhận</span>
                <span>{formatCommaNumber(totalReceived)} {cur}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Tiền thừa</span>
                <span>{formatCommaNumber(totalChange)} {cur}</span>
              </div>
            </>
          )}
        </div>
      )}

      {activeSettings.qrCodeUrl && !isTest && (
        <div className="print-block" style={{ textAlign: 'center', marginTop: 8 }}>
          <img
            src={activeSettings.qrCodeUrl}
            alt="QR chuyển khoản"
            referrerPolicy="no-referrer"
            style={{ width: activePaperWidth === '58' ? 104 : 128, height: activePaperWidth === '58' ? 104 : 128, objectFit: 'contain', margin: '0 auto' }}
          />
          <div style={{ fontSize: 9, marginTop: 2, fontWeight: 700 }}>Quét mã QR để chuyển khoản</div>
        </div>
      )}

      <div className="print-block" style={{ textAlign: 'center', marginTop: 10, fontSize: activePaperWidth === '58' ? 10 : 12, fontWeight: 900 }}>
        {isTest ? `In thử OK! (${activePaperWidth}mm)` : activeSettings.thankYouNote || 'Cảm ơn Quý Khách'}
        {activeSettings.phone && (
          <div style={{ fontSize: 10, fontWeight: 700, marginTop: 2 }}>Hotline: {activeSettings.phone}</div>
        )}
        {autoCut && <div style={{ marginTop: 10, fontSize: 9 }}>- - - - - ✂ - - - - -</div>}
      </div>
    </div>,
    document.body,
  );
};
