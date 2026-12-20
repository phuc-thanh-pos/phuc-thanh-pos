// Màn hình Sơ đồ bàn: hiển thị lưới bàn trực quan, màu trạng thái, tổng tiền, món chờ bếp, thời gian ngồi
import React, { useEffect, useMemo, useState } from 'react';
import { Clock, ChefHat, Printer, Search, Users, UtensilsCrossed } from 'lucide-react';
import { usePOS } from '../store/POSContext';
import type { TableInfo, TableStatus } from '../types/pos';
import { formatElapsed, formatVND, getElapsedMinutes, normalizeVietnamese } from '../utils/format';

interface TablesViewProps {
  onSelectTable: (tableId: string) => void;
}

const STATUS_META: Record<TableStatus, { label: string; cardClass: string; textClass: string }> = {
  empty: {
    label: 'Trống',
    cardClass: 'bg-white border-stone-200 hover:border-amber-400',
    textClass: 'text-stone-500',
  },
  serving: {
    label: 'Đang phục vụ',
    cardClass: 'bg-amber-50 border-amber-400 hover:border-amber-500',
    textClass: 'text-amber-800',
  },
  waiting_kitchen: {
    label: 'Chờ bếp',
    cardClass: 'bg-red-50 border-red-500 animate-urgent hover:border-red-600',
    textClass: 'text-red-800',
  },
  provisional_printed: {
    label: 'Đã in tạm tính',
    cardClass: 'bg-sky-50 border-sky-500 hover:border-sky-600',
    textClass: 'text-sky-800',
  },
};

export const TablesView: React.FC<TablesViewProps> = ({ onSelectTable }) => {
  const { tables, orders, settings } = usePOS();
  const [filter, setFilter] = useState<'all' | TableStatus>('all');
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());

  // Cập nhật đồng hồ ngồi mỗi 30 giây
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);

  const orderMap = useMemo(() => {
    const m = new Map<string, (typeof orders)[number]>();
    for (const o of orders) {
      if (o.status === 'open') m.set(o.id, o);
    }
    return m;
  }, [orders]);

  const enriched = useMemo(() => {
    return [...tables]
      .sort((a, b) => a.order - b.order)
      .map((tbl) => {
        const order = tbl.currentOrderId ? orderMap.get(tbl.currentOrderId) : undefined;
        let pendingCount = 0;
        if (order) {
          for (const b of order.batches) {
            for (const it of b.items) {
              if (!it.cancelled && !it.done) pendingCount += it.quantity;
            }
          }
        }
        const status: TableStatus = order
          ? pendingCount > 0
            ? 'waiting_kitchen'
            : order.provisionalPrintedAt
              ? 'provisional_printed'
              : 'serving'
          : 'empty';
        return {
          table: tbl,
          order,
          status,
          pendingCount,
          elapsedMin: order ? getElapsedMinutes(order.createdAt, nowMs) : 0,
        };
      });
  }, [tables, orderMap, nowMs]);

  const areas = useMemo(() => {
    const set = new Set<string>();
    tables.forEach((t) => {
      if (t.area) set.add(t.area);
    });
    return Array.from(set);
  }, [tables]);

  const stats = useMemo(() => {
    let empty = 0;
    let serving = 0;
    let waiting = 0;
    let provisional = 0;
    let openRevenue = 0;
    for (const row of enriched) {
      if (row.status === 'empty') empty++;
      else if (row.status === 'serving') serving++;
      else if (row.status === 'waiting_kitchen') waiting++;
      else if (row.status === 'provisional_printed') provisional++;
      if (row.order) openRevenue += row.order.total;
    }
    return { empty, serving, waiting, provisional, openRevenue };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = normalizeVietnamese(search);
    return enriched.filter((row) => {
      if (filter !== 'all' && row.status !== filter) return false;
      if (areaFilter !== 'all' && (row.table.area || '') !== areaFilter) return false;
      if (q && !normalizeVietnamese(row.table.name).includes(q)) return false;
      return true;
    });
  }, [enriched, filter, areaFilter, search]);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-8">
      {/* Thanh tóm tắt trạng thái */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            Sơ đồ bàn
          </h1>
          <p className="text-sm text-stone-600 mt-1 tabular-nums">
            {tables.length} bàn · Đang tạm tính{' '}
            <strong className="text-red-800">{formatVND(stats.openRevenue, settings.currency)}</strong>
          </p>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm bàn (vd: ban 5, mang ve)"
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
          />
        </div>
      </div>

      {/* Bộ lọc trạng thái & khu vực */}
      <div className="flex flex-wrap items-center gap-2 mb-4 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { key: 'all', label: `Tất cả (${enriched.length})` },
            { key: 'waiting_kitchen', label: `Chờ bếp (${stats.waiting})` },
            { key: 'serving', label: `Đang phục vụ (${stats.serving})` },
            { key: 'provisional_printed', label: `Tạm tính (${stats.provisional})` },
            { key: 'empty', label: `Trống (${stats.empty})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`min-h-[40px] px-3.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              filter === tab.key
                ? 'bg-[#9B1C1C] text-white'
                : 'bg-white border border-stone-200 text-stone-700 hover:bg-amber-50'
            }`}
          >
            {tab.label}
          </button>
        ))}

        {areas.length > 1 && (
          <div className="flex items-center gap-1 ml-auto">
            <button
              type="button"
              onClick={() => setAreaFilter('all')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                areaFilter === 'all' ? 'bg-amber-200 text-red-950' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              Mọi khu
            </button>
            {areas.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAreaFilter(a)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  areaFilter === a ? 'bg-amber-200 text-red-950' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                {a}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Lưới bàn lớn, dễ chạm bằng ngón tay */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
        {filtered.map(({ table, order, status, pendingCount, elapsedMin }) => {
          const meta = STATUS_META[status];
          return (
            <button
              key={table.id}
              type="button"
              onClick={() => onSelectTable(table.id)}
              className={`group text-left rounded-2xl border-2 p-4 min-h-[132px] flex flex-col justify-between transition-all active:scale-[0.98] cursor-pointer ${meta.cardClass}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-lg sm:text-xl font-extrabold text-stone-900 leading-tight truncate">
                    {table.name}
                  </div>
                  <div className={`text-xs font-semibold mt-0.5 flex items-center gap-1 ${meta.textClass}`}>
                    {status === 'waiting_kitchen' && <ChefHat className="w-3.5 h-3.5 shrink-0" />}
                    {status === 'provisional_printed' && <Printer className="w-3.5 h-3.5 shrink-0" />}
                    {status === 'serving' && <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />}
                    <span>{meta.label}</span>
                  </div>
                </div>
                {order?.guestCount ? (
                  <span className="text-xs font-semibold text-stone-600 flex items-center gap-0.5 shrink-0 tabular-nums">
                    <Users className="w-3.5 h-3.5" />
                    {order.guestCount}
                  </span>
                ) : null}
              </div>

              {order ? (
                <div className="mt-3 pt-2.5 border-t border-black/10 space-y-1">
                  <div className="text-lg font-extrabold text-[#9B1C1C] tabular-nums">
                    {formatVND(order.total, settings.currency)}
                  </div>
                  <div className="flex items-center justify-between text-xs text-stone-700 tabular-nums">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatElapsed(elapsedMin)}
                    </span>
                    {pendingCount > 0 ? (
                      <span className="font-bold text-red-700">Chờ {pendingCount} món</span>
                    ) : (
                      <span className="text-emerald-700 font-semibold">Đủ món</span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-3 pt-2.5 border-t border-stone-100 text-xs text-stone-400">
                  {table.area || 'Chạm để mở bàn'}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="mt-10 rounded-2xl bg-white border border-stone-200 p-8 text-center text-stone-500">
          Không tìm thấy bàn phù hợp bộ lọc hiện tại.
        </div>
      )}
    </div>
  );
};

// Re-export type guard helper if needed
export type { TableInfo };
