// Màn hình bếp (KDS) độ tương phản cao, chữ rất lớn, tự cập nhật realtime, chuông báo & cảnh báo gọi thêm/sửa/hủy
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  Clock,
  Printer,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { usePOS } from '../store/POSContext';
import { formatTimeVN, getElapsedMinutes } from '../utils/format';
import { playAddOnSound } from '../utils/sound';

export const KitchenView: React.FC = () => {
  const {
    orders,
    kitchenAlerts,
    soundEnabled,
    setSoundEnabled,
    toggleItemDone,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    triggerPrint,
  } = usePOS();

  const [onlyPending, setOnlyPending] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(t);
  }, []);

  const unreadAlerts = useMemo(
    () => kitchenAlerts.filter((a) => !a.acknowledged),
    [kitchenAlerts],
  );

  // Sắp xếp bàn có đợt chưa làm cũ nhất lên trên
  const activeTickets = useMemo(() => {
    return orders
      .filter((o) => o.status === 'open')
      .map((order) => {
        const pendingItems = order.batches.flatMap((b) =>
          b.items.filter((i) => !i.cancelled && !i.done),
        );
        const oldestPendingSentAt = order.batches
          .filter((b) => b.items.some((i) => !i.cancelled && !i.done))
          .map((b) => b.sentAt)
          .sort()[0];
        const hasAddOnPending = order.batches.some(
          (b) => b.type === 'add_on' && b.items.some((i) => !i.cancelled && !i.done),
        );
        return {
          order,
          pendingCount: pendingItems.length,
          oldestSentAt: oldestPendingSentAt || order.createdAt,
          waitMinutes: getElapsedMinutes(oldestPendingSentAt || order.createdAt, nowMs),
          hasAddOnPending,
        };
      })
      .filter((t) => (onlyPending ? t.pendingCount > 0 : true))
      .sort((a, b) => new Date(a.oldestSentAt).getTime() - new Date(b.oldestSentAt).getTime());
  }, [orders, onlyPending, nowMs]);

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#141110] text-stone-100 px-3 sm:px-6 py-4 pb-24 md:pb-10">
      {/* Thanh điều khiển bếp */}
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-stone-800">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-amber-400 tracking-tight">
            Màn hình bếp
          </h1>
          <p className="text-sm text-stone-400 mt-0.5 tabular-nums">
            {activeTickets.length} bàn đang hiển thị · tự cập nhật realtime
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyPending((p) => !p)}
            className={`min-h-[44px] px-4 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
              onlyPending
                ? 'bg-amber-400 text-red-950'
                : 'bg-stone-800 text-stone-200 hover:bg-stone-700'
            }`}
          >
            {onlyPending ? 'Đang lọc: Chỉ món chưa làm' : 'Hiện tất cả món'}
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`min-h-[44px] px-3.5 rounded-xl text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              soundEnabled ? 'bg-emerald-700 text-white' : 'bg-stone-800 text-stone-400'
            }`}
          >
            {soundEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
            <span>{soundEnabled ? 'Chuông BẬT' : 'Chuông TẮT'}</span>
          </button>

          <button
            type="button"
            onClick={() => playAddOnSound()}
            className="min-h-[44px] px-3.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>Thử chuông</span>
          </button>
        </div>
      </div>

      {/* Khu vực thông báo đỏ / gọi thêm chưa xác nhận */}
      {unreadAlerts.length > 0 && (
        <div className="max-w-7xl mx-auto mb-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-amber-300">
              Thông báo mới ({unreadAlerts.length})
            </span>
            <button
              type="button"
              onClick={acknowledgeAllAlerts}
              className="text-xs font-bold text-stone-300 hover:text-white underline cursor-pointer"
            >
              Đánh dấu đã xem tất cả
            </button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {unreadAlerts.slice(0, 6).map((a) => {
              const isCritical = a.type === 'cancel_item' || a.type === 'edit_item';
              const isAddOn = a.type === 'add_on';
              return (
                <div
                  key={a.id}
                  className={`rounded-xl p-3 flex items-start justify-between gap-2 border-2 animate-urgent ${
                    isCritical
                      ? 'bg-red-950 border-red-500 text-red-100'
                      : isAddOn
                        ? 'bg-amber-950 border-amber-400 text-amber-100'
                        : 'bg-sky-950 border-sky-400 text-sky-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{a.message}</span>
                    </div>
                    <div className="text-xs opacity-80 mt-0.5">
                      {formatTimeVN(a.createdAt)} · {a.staffName}
                      {a.reason ? ` · Lý do: ${a.reason}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => acknowledgeAlert(a.id)}
                    className="p-1.5 rounded-lg bg-black/30 hover:bg-black/50 shrink-0 cursor-pointer"
                    aria-label="Đã xem"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Lưới thẻ đơn hàng của từng bàn */}
      <div className="max-w-7xl mx-auto">
        {activeTickets.length === 0 ? (
          <div className="rounded-2xl bg-stone-900 border border-stone-800 p-14 text-center">
            <p className="text-2xl font-bold text-stone-300">Bếp đang trống — chưa có món chờ</p>
            <p className="text-sm text-stone-500 mt-2">
              Đơn hàng mới từ điện thoại phục vụ sẽ hiện ngay tại đây kèm chuông báo.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            {activeTickets.map(({ order, waitMinutes, hasAddOnPending }) => {
              const urgencyClass =
                waitMinutes >= 20
                  ? 'border-red-500 bg-red-950/30'
                  : waitMinutes >= 10
                    ? 'border-amber-400 bg-amber-950/20'
                    : 'border-stone-700 bg-[#1E1A18]';
              const timerClass =
                waitMinutes >= 20
                  ? 'text-red-400'
                  : waitMinutes >= 10
                    ? 'text-amber-300'
                    : 'text-emerald-300';

              return (
                <div
                  key={order.id}
                  className={`rounded-2xl border-2 overflow-hidden shadow-lg ${urgencyClass}`}
                >
                  {/* Đầu thẻ bàn */}
                  <div className="px-4 py-3 bg-black/40 border-b border-stone-800 flex items-start justify-between gap-2">
                    <div>
                      <div className="text-2xl font-extrabold text-white leading-tight">
                        {order.tableName}
                      </div>
                      <div className="text-xs text-stone-400 mt-0.5 tabular-nums">
                        Mã {order.code} · {order.staffName}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={`text-lg font-extrabold flex items-center gap-1 justify-end tabular-nums ${timerClass}`}>
                        <Clock className="w-5 h-5" />
                        {waitMinutes}p
                      </div>
                      <div className="text-xs text-stone-400 tabular-nums">
                        Vào {formatTimeVN(order.createdAt)}
                      </div>
                    </div>
                  </div>

                  {hasAddOnPending && (
                    <div className="px-4 py-2 bg-amber-400 text-red-950 font-extrabold text-sm tracking-wide animate-urgent">
                      🔔 GỌI THÊM – {order.tableName}
                    </div>
                  )}

                  {order.note && (
                    <div className="px-4 py-2 bg-stone-900 border-b border-stone-800 text-sm text-amber-200 font-semibold">
                      Ghi chú bàn: {order.note}
                    </div>
                  )}

                  {/* Các đợt gọi món tách riêng */}
                  <div className="divide-y divide-stone-800">
                    {order.batches.map((batch) => {
                      const items = onlyPending
                        ? batch.items.filter((i) => !i.cancelled && !i.done)
                        : batch.items;
                      if (items.length === 0) return null;
                      const pendingInBatch = batch.items.filter((i) => !i.cancelled && !i.done).length;
                      return (
                        <div key={batch.id} className="p-3">
                          <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                            <span
                              className={`font-extrabold uppercase ${
                                batch.type === 'add_on' ? 'text-amber-300' : 'text-stone-300'
                              }`}
                            >
                              Đợt {batch.batchNumber}{' '}
                              {batch.type === 'add_on' ? '— GỌI THÊM' : '— GỌI MỚI'} ·{' '}
                              {formatTimeVN(batch.sentAt)} ({pendingInBatch} chờ)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                triggerPrint({
                                  kind: 'kitchen_batch',
                                  order,
                                  batch,
                                  printedAt: new Date().toISOString(),
                                })
                              }
                              className="text-stone-400 hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              In 80mm
                            </button>
                          </div>

                          <div className="space-y-2">
                            {items.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                disabled={item.cancelled}
                                onClick={() => toggleItemDone(order.id, batch.id, item.id)}
                                className={`w-full text-left rounded-xl p-3 flex items-start gap-3 transition active:scale-[0.99] cursor-pointer ${
                                  item.cancelled
                                    ? 'bg-red-950/50 border border-red-700 opacity-70 cursor-not-allowed'
                                    : item.done
                                      ? 'bg-stone-800/60 text-stone-400'
                                      : 'bg-stone-800 hover:bg-stone-700 text-white'
                                }`}
                              >
                                <div className="mt-0.5 shrink-0">
                                  {item.done ? (
                                    <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                                      <Check className="w-5 h-5 stroke-[3]" />
                                    </div>
                                  ) : (
                                    <Square className="w-8 h-8 text-amber-300" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`text-lg sm:text-xl font-extrabold leading-snug ${
                                      item.done || item.cancelled ? 'line-through' : ''
                                    }`}
                                  >
                                    <span className="text-amber-300 mr-1.5 tabular-nums">
                                      {item.quantity}×
                                    </span>
                                    {item.name}
                                  </div>
                                  {item.comboDetails && item.comboDetails.length > 0 && (
                                    <div className="text-xs text-stone-300 mt-1 space-y-0.5">
                                      {item.comboDetails.map((d, idx) => (
                                        <div key={idx}>• {d}</div>
                                      ))}
                                    </div>
                                  )}
                                  {item.note && (
                                    <div className="text-sm font-bold text-amber-300 mt-1">
                                      → {item.note}
                                    </div>
                                  )}
                                  {item.cancelled && (
                                    <div className="text-xs font-bold text-red-400 mt-1">
                                      ĐÃ HỦY: {item.cancelReason}
                                    </div>
                                  )}
                                  {item.done && item.doneAt && (
                                    <div className="text-xs text-emerald-400 mt-1 tabular-nums">
                                      Xong lúc {formatTimeVN(item.doneAt)} (chạm để hoàn tác)
                                    </div>
                                  )}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
