// Màn hình Lịch sử hóa đơn: tìm theo ngày, bàn, mã bill; xem lại, in lại; Admin mở lại bill đã thanh toán (có ghi nhật ký)
import React, { useMemo, useState } from 'react';
import { Eye, Printer, RotateCcw, Search, Trash2 } from 'lucide-react';
import { usePOS } from '../store/POSContext';
import type { Order } from '../types/pos';
import { formatDateTimeVN, formatVND, getDateKeyVN, normalizeVietnamese } from '../utils/format';
import { BillModal } from './BillModal';

export const OrderHistoryView: React.FC = () => {
  const { orders, settings, currentUser, triggerPrint, reopenPaidOrder, deleteOrder, pushToast } = usePOS();
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'cancelled'>('all');
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [reopenTarget, setReopenTarget] = useState<Order | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isAdmin = currentUser?.role === 'admin';

  const list = useMemo(() => {
    const q = normalizeVietnamese(search);
    return [...orders]
      .filter((o) => o.status !== 'open')
      .filter((o) => {
        if (statusFilter !== 'all' && o.status !== statusFilter) return false;
        if (dateFilter && getDateKeyVN(o.closedAt || o.createdAt) !== dateFilter) return false;
        if (q) {
          const hit =
            normalizeVietnamese(o.code).includes(q) ||
            normalizeVietnamese(o.tableName).includes(q) ||
            normalizeVietnamese(o.staffName).includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.closedAt || b.createdAt).getTime() -
          new Date(a.closedAt || a.createdAt).getTime(),
      );
  }, [orders, search, dateFilter, statusFilter]);

  const totalPaid = useMemo(
    () => list.filter((o) => o.status === 'paid').reduce((s, o) => s + o.total, 0),
    [list],
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">Lịch sử hóa đơn</h1>
          <p className="text-sm text-stone-600 mt-1 tabular-nums">
            {list.length} hóa đơn · Tổng đã thu:{' '}
            <strong className="text-red-800">{formatVND(totalPaid, settings.currency)}</strong>
          </p>
        </div>
      </div>

      {/* Bộ lọc */}
      <div className="grid sm:grid-cols-12 gap-2.5 mb-4">
        <div className="sm:col-span-5 relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã bill, tên bàn, nhân viên..."
            className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-white border border-stone-300 text-sm"
          />
        </div>
        <div className="sm:col-span-3">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-stone-300 text-sm"
          />
        </div>
        <div className="sm:col-span-4 flex gap-1 p-1 bg-stone-200/70 rounded-xl">
          {(
            [
              { k: 'all', l: 'Tất cả' },
              { k: 'paid', l: 'Đã thu' },
              { k: 'cancelled', l: 'Đã hủy' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.k}
              type="button"
              onClick={() => setStatusFilter(tab.k)}
              className={`flex-1 min-h-[36px] rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
                statusFilter === tab.k ? 'bg-white text-red-800 shadow-sm' : 'text-stone-700'
              }`}
            >
              {tab.l}
            </button>
          ))}
        </div>
      </div>

      {/* Bảng / Danh sách hóa đơn */}
      <div className="rounded-2xl bg-white border border-stone-200 overflow-hidden">
        {list.length === 0 ? (
          <div className="p-10 text-center text-stone-500">Chưa có hóa đơn phù hợp bộ lọc.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
                <tr>
                  <th className="text-left px-4 py-3 font-bold">Mã bill</th>
                  <th className="text-left px-4 py-3 font-bold">Bàn</th>
                  <th className="text-left px-4 py-3 font-bold">Giờ đóng</th>
                  <th className="text-left px-4 py-3 font-bold">Hình thức</th>
                  <th className="text-left px-4 py-3 font-bold">Trạng thái</th>
                  <th className="text-right px-4 py-3 font-bold">Tổng tiền</th>
                  <th className="text-right px-4 py-3 font-bold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {list.map((o) => {
                  const pmText = o.payments
                    .map((p) => (p.method === 'cash' ? 'Tiền mặt' : p.method === 'transfer' ? 'CK' : 'Thẻ'))
                    .join(' + ');
                  return (
                    <tr key={o.id} className="hover:bg-amber-50/40">
                      <td className="px-4 py-3 font-mono font-semibold text-stone-800 whitespace-nowrap">
                        {o.code}
                      </td>
                      <td className="px-4 py-3 font-bold text-stone-900 whitespace-nowrap">
                        {o.tableName}
                      </td>
                      <td className="px-4 py-3 text-stone-600 whitespace-nowrap">
                        {formatDateTimeVN(o.closedAt || o.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-stone-700 whitespace-nowrap">
                        {pmText || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {o.status === 'paid' ? (
                          <span className="font-semibold text-emerald-700">Đã thanh toán</span>
                        ) : (
                          <span className="font-semibold text-red-700">Đã hủy</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold text-[#9B1C1C] whitespace-nowrap">
                        {formatVND(o.total, settings.currency)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewingOrder(o)}
                            className="p-2 rounded-lg bg-stone-100 hover:bg-amber-100 text-stone-800 cursor-pointer"
                            title="Xem / Sửa bill"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              triggerPrint({
                                kind: 'receipt',
                                order: o,
                                printedAt: new Date().toISOString(),
                              })
                            }
                            className="p-2 rounded-lg bg-stone-100 hover:bg-sky-100 text-sky-900 cursor-pointer"
                            title="In lại"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {isAdmin && o.status === 'paid' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReopenTarget(o);
                                setReopenReason('');
                              }}
                              className="p-2 rounded-lg bg-amber-50 hover:bg-amber-200 text-amber-900 cursor-pointer"
                              title="Mở lại để sửa (Admin)"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          )}
                          {isAdmin && o.status !== 'open' && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(o)}
                              className="px-2.5 py-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="Xóa hóa đơn (Admin)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Xóa
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {viewingOrder && (
        <BillModal order={viewingOrder} initialMode="preview" onClose={() => setViewingOrder(null)} />
      )}

      {reopenTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-3">
            <h3 className="text-lg font-bold">Mở lại bill {reopenTarget.code}</h3>
            <p className="text-sm text-stone-600">Chỉ Admin được phép mở lại bill đã thanh toán (có ghi nhật ký).</p>
            <input
              type="text"
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Nhập lý do mở lại bill..."
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReopenTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-stone-100 font-semibold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!reopenReason.trim()) {
                    pushToast('Vui lòng nhập lý do.', 'warning');
                    return;
                  }
                  await reopenPaidOrder(reopenTarget.id, reopenReason.trim());
                  pushToast('Đã mở lại bill để chỉnh sửa.', 'success');
                  setReopenTarget(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#9B1C1C] text-white font-bold cursor-pointer"
              >
                Mở lại
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-3">
            <h3 className="text-lg font-bold text-red-800">Xác nhận xóa hóa đơn</h3>
            <p className="text-sm text-stone-700 leading-relaxed">
              Bạn sắp xóa hóa đơn <strong className="font-mono">{deleteTarget.code}</strong> với số tiền{' '}
              <strong className="text-[#9B1C1C] tabular-nums">
                {formatVND(deleteTarget.total, settings.currency)}
              </strong>.
            </p>
            <p className="text-sm font-bold text-red-700">Không thể khôi phục</p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-stone-100 font-semibold cursor-pointer disabled:opacity-60"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  const res = await deleteOrder(deleteTarget.id);
                  setDeleting(false);
                  if (!res.ok) {
                    pushToast(res.error || 'Xóa hóa đơn thất bại.', 'danger');
                    return;
                  }
                  pushToast(`Đã xóa hóa đơn ${deleteTarget.code}.`, 'success');
                  setDeleteTarget(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {deleting ? 'Đang xóa...' : 'Xóa hẳn'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
