// Màn hình Báo cáo doanh thu (Hôm nay / Tuần / Tháng / Tùy chọn ngày) sử dụng Recharts, xuất CSV và Chốt ca
import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarCheck, Download, Printer } from 'lucide-react';
import { usePOS } from '../store/POSContext';
import type { Order } from '../types/pos';
import {
  exportCSV,
  formatDateVN,
  formatVND,
  formatVNDShort,
  getDateKeyVN,
  getHourVN,
  getMondayOfWeek,
} from '../utils/format';

const CHART_COLORS = ['#9B1C1C', '#D97706', '#0284C7', '#15803D', '#7C3AED', '#DC2626'];

function calcDiscountAmount(o: Order): number {
  return o.discountType === 'percent'
    ? Math.round((o.subtotal * o.discountValue) / 100)
    : o.discountValue;
}

function summarizeOrders(list: Order[]) {
  let revenue = 0;
  let guests = 0;
  let discounts = 0;
  let cancelledItems = 0;
  let cash = 0;
  let transfer = 0;
  let card = 0;
  const itemMap = new Map<string, { name: string; qty: number; revenue: number; catId: string }>();
  const staffMap = new Map<string, { name: string; revenue: number; bills: number }>();

  for (const o of list) {
    revenue += o.total;
    guests += o.guestCount || 0;
    discounts += calcDiscountAmount(o);
    cancelledItems += o.cancelledItemsCount || 0;

    for (const p of o.payments) {
      if (p.method === 'cash') cash += p.amount;
      else if (p.method === 'transfer') transfer += p.amount;
      else if (p.method === 'card') card += p.amount;
    }

    const st = staffMap.get(o.staffName) || { name: o.staffName, revenue: 0, bills: 0 };
    st.revenue += o.total;
    st.bills += 1;
    staffMap.set(o.staffName, st);

    for (const b of o.batches) {
      for (const it of b.items) {
        if (it.cancelled) continue;
        const cur = itemMap.get(it.name) || {
          name: it.name,
          qty: 0,
          revenue: 0,
          catId: it.categoryId || 'khac',
        };
        cur.qty += it.quantity;
        cur.revenue += it.quantity * it.unitPrice;
        itemMap.set(it.name, cur);
      }
    }
  }

  const avgBill = list.length > 0 ? Math.round(revenue / list.length) : 0;
  const topItems = Array.from(itemMap.values()).sort((a, b) => b.qty - a.qty).slice(0, 10);
  const byStaff = Array.from(staffMap.values()).sort((a, b) => b.revenue - a.revenue);
  const byPayment = [
    { name: 'Tiền mặt', value: cash },
    { name: 'Chuyển khoản', value: transfer },
    { name: 'Thẻ', value: card },
  ].filter((x) => x.value > 0);

  return {
    revenue,
    billCount: list.length,
    guests,
    avgBill,
    discounts,
    cancelledItems,
    cash,
    transfer,
    card,
    topItems,
    byStaff,
    byPayment,
    itemMap,
  };
}

export const ReportsView: React.FC = () => {
  const { orders, categories, settings, shiftCloses, saveShiftClose } = usePOS();
  const [tab, setTab] = useState<'today' | 'week' | 'month' | 'custom'>('today');
  const [weekRefDate, setWeekRefDate] = useState(() => getDateKeyVN());
  const [monthVal, setMonthVal] = useState(() => getDateKeyVN().slice(0, 7));
  const [fromDate, setFromDate] = useState(() => getDateKeyVN());
  const [toDate, setToDate] = useState(() => getDateKeyVN());
  const [shiftNote, setShiftNote] = useState('');

  const paidOrders = useMemo(() => orders.filter((o) => o.status === 'paid'), [orders]);
  const todayKey = getDateKeyVN();

  // Khoảng dữ liệu đang xem + kỳ trước để so sánh
  const report = useMemo(() => {
    const orderDateKey = (o: Order) => getDateKeyVN(o.closedAt || o.createdAt);

    if (tab === 'today') {
      const current = paidOrders.filter((o) => orderDateKey(o) === todayKey);
      const sum = summarizeOrders(current);
      const hourly = Array.from({ length: 24 }, (_, h) => ({
        label: `${h}h`,
        revenue: 0,
      }));
      for (const o of current) {
        const h = getHourVN(o.closedAt || o.createdAt);
        hourly[h].revenue += o.total;
      }
      const activeHours = hourly.filter((x, idx) => x.revenue > 0 || (idx >= 9 && idx <= 23));
      return {
        label: `Hôm nay (${formatDateVN(todayKey)})`,
        orders: current,
        sum,
        prevRevenue: null as number | null,
        chartData: activeHours,
        peakDay: null as { label: string; revenue: number } | null,
        lowDay: null as { label: string; revenue: number } | null,
      };
    }

    if (tab === 'week') {
      const monday = getMondayOfWeek(new Date(`${weekRefDate}T12:00:00+07:00`));
      const dayKeys: string[] = [];
      const dayLabels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
      for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(d.getDate() + i);
        dayKeys.push(getDateKeyVN(d));
      }
      const prevKeys: string[] = dayKeys.map((k) => {
        const d = new Date(`${k}T12:00:00+07:00`);
        d.setDate(d.getDate() - 7);
        return getDateKeyVN(d);
      });
      const current = paidOrders.filter((o) => dayKeys.includes(orderDateKey(o)));
      const prev = paidOrders.filter((o) => prevKeys.includes(orderDateKey(o)));
      const chartData = dayKeys.map((k, idx) => ({
        label: `${dayLabels[idx]} ${k.slice(8)}/${k.slice(5, 7)}`,
        revenue: current.filter((o) => orderDateKey(o) === k).reduce((s, o) => s + o.total, 0),
      }));
      const sortedDays = [...chartData].sort((a, b) => b.revenue - a.revenue);
      return {
        label: `Tuần ${dayKeys[0].slice(8)}/${dayKeys[0].slice(5, 7)} – ${dayKeys[6].slice(8)}/${dayKeys[6].slice(5, 7)}`,
        orders: current,
        sum: summarizeOrders(current),
        prevRevenue: prev.reduce((s, o) => s + o.total, 0),
        chartData,
        peakDay: sortedDays[0],
        lowDay: sortedDays[sortedDays.length - 1],
      };
    }

    if (tab === 'month') {
      const [y, m] = monthVal.split('-').map(Number);
      const daysInMonth = new Date(y, m, 0).getDate();
      const current = paidOrders.filter((o) => orderDateKey(o).startsWith(monthVal));
      const prevDate = new Date(y, m - 2, 1);
      const prevPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
      const prev = paidOrders.filter((o) => orderDateKey(o).startsWith(prevPrefix));
      const chartData = Array.from({ length: daysInMonth }, (_, i) => {
        const dStr = String(i + 1).padStart(2, '0');
        const key = `${monthVal}-${dStr}`;
        return {
          label: dStr,
          revenue: current.filter((o) => orderDateKey(o) === key).reduce((s, o) => s + o.total, 0),
        };
      });
      return {
        label: `Tháng ${m}/${y}`,
        orders: current,
        sum: summarizeOrders(current),
        prevRevenue: prev.reduce((s, o) => s + o.total, 0),
        chartData,
        peakDay: null,
        lowDay: null,
      };
    }

    // Khoảng ngày tùy chọn
    const current = paidOrders.filter((o) => {
      const k = orderDateKey(o);
      return k >= fromDate && k <= toDate;
    });
    const map = new Map<string, number>();
    for (const o of current) {
      const k = orderDateKey(o);
      map.set(k, (map.get(k) || 0) + o.total);
    }
    const chartData = Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, revenue]) => ({ label: `${k.slice(8)}/${k.slice(5, 7)}`, revenue }));

    return {
      label: `Từ ${formatDateVN(fromDate)} đến ${formatDateVN(toDate)}`,
      orders: current,
      sum: summarizeOrders(current),
      prevRevenue: null,
      chartData,
      peakDay: null,
      lowDay: null,
    };
  }, [paidOrders, tab, todayKey, weekRefDate, monthVal, fromDate, toDate]);

  // Doanh thu theo nhóm món
  const byCategory = useMemo(() => {
    const catName = new Map(categories.map((c) => [c.id, c.name]));
    const totals = new Map<string, number>();
    report.sum.itemMap.forEach((v) => {
      const name = catName.get(v.catId) || 'Món khác / Tự do';
      totals.set(name, (totals.get(name) || 0) + v.revenue);
    });
    return Array.from(totals.entries())
      .map(([name, revenue]) => ({ name, revenue }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [report.sum.itemMap, categories]);

  const comparePct = useMemo(() => {
    if (report.prevRevenue === null) return null;
    if (report.prevRevenue === 0) return report.sum.revenue > 0 ? 100 : 0;
    return Math.round(((report.sum.revenue - report.prevRevenue) / report.prevRevenue) * 100);
  }, [report.prevRevenue, report.sum.revenue]);

  const handleExport = () => {
    const headers = ['Mã bill', 'Bàn', 'Nhân viên', 'Ngày đóng', 'Khách', 'Tạm tính', 'Tổng tiền'];
    const rows = report.orders.map((o) => [
      o.code,
      o.tableName,
      o.staffName,
      formatDateVN(o.closedAt || o.createdAt),
      o.guestCount || 0,
      o.subtotal,
      o.total,
    ]);
    exportCSV(`BaoCao_${tab}_${todayKey}.csv`, headers, rows);
  };

  const handleShiftClose = async () => {
    const todayOrders = paidOrders.filter((o) => getDateKeyVN(o.closedAt || o.createdAt) === todayKey);
    const s = summarizeOrders(todayOrders);
    await saveShiftClose({
      dateKey: todayKey,
      billCount: s.billCount,
      totalRevenue: s.revenue,
      cashTotal: s.cash,
      transferTotal: s.transfer,
      cardTotal: s.card,
      note: shiftNote.trim(),
    });
    setShiftNote('');
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-10 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">Báo cáo doanh thu</h1>
          <p className="text-sm text-stone-600 mt-1">{report.label}</p>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <button
            type="button"
            onClick={handleExport}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Xuất Excel/CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] px-4 rounded-xl bg-white border border-stone-300 hover:bg-stone-100 text-stone-800 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            In báo cáo
          </button>
        </div>
      </div>

      {/* Tab thời gian */}
      <div className="flex flex-wrap items-center gap-2 no-print">
        <div className="flex gap-1 p-1 bg-stone-200/70 rounded-xl">
          {(
            [
              { k: 'today', l: 'Hôm nay' },
              { k: 'week', l: 'Tuần' },
              { k: 'month', l: 'Tháng' },
              { k: 'custom', l: 'Tùy chọn' },
            ] as const
          ).map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setTab(t.k)}
              className={`min-h-[40px] px-4 rounded-lg text-sm font-bold cursor-pointer ${
                tab === t.k ? 'bg-white text-red-800 shadow-sm' : 'text-stone-700'
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>

        {tab === 'week' && (
          <input
            type="date"
            value={weekRefDate}
            onChange={(e) => setWeekRefDate(e.target.value)}
            className="min-h-[40px] px-3 rounded-xl bg-white border border-stone-300 text-sm"
          />
        )}
        {tab === 'month' && (
          <input
            type="month"
            value={monthVal}
            onChange={(e) => setMonthVal(e.target.value)}
            className="min-h-[40px] px-3 rounded-xl bg-white border border-stone-300 text-sm"
          />
        )}
        {tab === 'custom' && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="min-h-[40px] px-3 rounded-xl bg-white border border-stone-300 text-sm"
            />
            <span className="text-stone-500">→</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="min-h-[40px] px-3 rounded-xl bg-white border border-stone-300 text-sm"
            />
          </div>
        )}
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[#9B1C1C] text-white p-4">
          <div className="text-xs text-amber-200 font-semibold">Tổng doanh thu</div>
          <div className="text-2xl sm:text-3xl font-extrabold mt-1 tabular-nums">
            {formatVND(report.sum.revenue, settings.currency)}
          </div>
          {comparePct !== null && (
            <div className="text-xs mt-1 text-amber-100">
              {comparePct >= 0 ? `Tăng +${comparePct}%` : `Giảm ${comparePct}%`} so với kỳ trước
            </div>
          )}
        </div>
        <div className="rounded-2xl bg-white border border-stone-200 p-4">
          <div className="text-xs text-stone-500 font-semibold">Số bill / Số khách</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-stone-900 mt-1 tabular-nums">
            {report.sum.billCount} <span className="text-lg font-bold text-stone-500">/ {report.sum.guests}</span>
          </div>
          <div className="text-xs text-stone-500 mt-1 tabular-nums">
            TB: {formatVND(report.sum.avgBill, settings.currency)}/bill
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-stone-200 p-4">
          <div className="text-xs text-stone-500 font-semibold">Tiền mặt / Chuyển khoản</div>
          <div className="text-lg font-extrabold text-stone-900 mt-1 tabular-nums">
            {formatVND(report.sum.cash, settings.currency)}
          </div>
          <div className="text-xs text-sky-700 font-semibold mt-1 tabular-nums">
            CK: {formatVND(report.sum.transfer, settings.currency)}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-stone-200 p-4">
          <div className="text-xs text-stone-500 font-semibold">Giảm giá / Món hủy</div>
          <div className="text-lg font-extrabold text-amber-800 mt-1 tabular-nums">
            {formatVND(report.sum.discounts, settings.currency)}
          </div>
          <div className="text-xs text-red-700 font-semibold mt-1 tabular-nums">
            Đã hủy: {report.sum.cancelledItems} phần
          </div>
        </div>
      </div>

      {report.peakDay && report.lowDay && (
        <div className="flex flex-wrap gap-4 text-sm bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
          <span>
            Ngày cao nhất: <strong>{report.peakDay.label}</strong> ({formatVND(report.peakDay.revenue, settings.currency)})
          </span>
          <span>
            Ngày thấp nhất: <strong>{report.lowDay.label}</strong> ({formatVND(report.lowDay.revenue, settings.currency)})
          </span>
        </div>
      )}

      {/* Biểu đồ doanh thu */}
      <div className="grid lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-2xl bg-white border border-stone-200 p-4">
          <h3 className="font-bold text-stone-900 mb-3">Biểu đồ doanh thu</h3>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tickFormatter={formatVNDShort} tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(value: unknown) => [
                    formatVND(Number(value) || 0, settings.currency),
                    'Doanh thu',
                  ]}
                />
                <Bar dataKey="revenue" fill="#9B1C1C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl bg-white border border-stone-200 p-4">
          <h3 className="font-bold text-stone-900 mb-3">Hình thức thanh toán</h3>
          {report.sum.byPayment.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-sm text-stone-500">
              Chưa có giao dịch thanh toán trong kỳ này.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={report.sum.byPayment}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label={({ name, percent }) =>
                      `${name ?? ''} ${Math.round(((percent as number) || 0) * 100)}%`
                    }
                  >
                    {report.sum.byPayment.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: unknown) => formatVND(Number(val) || 0, settings.currency)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Top món bán chạy + Doanh thu theo nhóm / nhân viên */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-stone-200 p-4">
          <h3 className="font-bold text-stone-900 mb-3">Top 10 món bán chạy</h3>
          {report.sum.topItems.length === 0 ? (
            <p className="text-sm text-stone-500">Chưa có dữ liệu bán hàng.</p>
          ) : (
            <div className="divide-y divide-stone-100 text-sm tabular-nums">
              {report.sum.topItems.map((it, idx) => (
                <div key={it.name} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0 truncate">
                    <span className="font-bold text-red-800 mr-1.5">{idx + 1}.</span>
                    <span className="font-medium text-stone-900">{it.name}</span>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="font-bold">{it.qty}</span>{' '}
                    <span className="text-xs text-stone-500">
                      ({formatVNDShort(it.revenue)})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-stone-200 p-4">
          <h3 className="font-bold text-stone-900 mb-3">Doanh thu theo nhóm món</h3>
          {byCategory.length === 0 ? (
            <p className="text-sm text-stone-500">Chưa có dữ liệu.</p>
          ) : (
            <div className="divide-y divide-stone-100 text-sm tabular-nums">
              {byCategory.map((c) => (
                <div key={c.name} className="py-2 flex items-center justify-between">
                  <span className="text-stone-800">{c.name}</span>
                  <strong className="text-[#9B1C1C]">{formatVND(c.revenue, settings.currency)}</strong>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-stone-200 p-4">
          <h3 className="font-bold text-stone-900 mb-3">Doanh thu theo nhân viên</h3>
          {report.sum.byStaff.length === 0 ? (
            <p className="text-sm text-stone-500">Chưa có dữ liệu.</p>
          ) : (
            <div className="divide-y divide-stone-100 text-sm tabular-nums">
              {report.sum.byStaff.map((s) => (
                <div key={s.name} className="py-2 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-stone-900">{s.name}</div>
                    <div className="text-xs text-stone-500">{s.bills} bill</div>
                  </div>
                  <strong className="text-[#9B1C1C]">{formatVND(s.revenue, settings.currency)}</strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Chốt ca / Chốt ngày */}
      <div className="rounded-2xl bg-white border border-stone-200 p-4 sm:p-5 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-red-700" />
            <h3 className="font-bold text-stone-900">Chốt ca / Chốt ngày hôm nay</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={shiftNote}
              onChange={(e) => setShiftNote(e.target.value)}
              placeholder="Ghi chú bàn giao két tiền..."
              className="min-h-[42px] px-3 rounded-xl border border-stone-300 text-sm"
            />
            <button
              type="button"
              onClick={handleShiftClose}
              className="min-h-[42px] px-4 rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white text-sm font-bold cursor-pointer"
            >
              Lưu chốt ca
            </button>
          </div>
        </div>
        {shiftCloses.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm tabular-nums">
              <thead className="text-stone-500 border-b border-stone-200">
                <tr>
                  <th className="text-left py-2">Ngày</th>
                  <th className="text-left py-2">Người chốt</th>
                  <th className="text-right py-2">Bill</th>
                  <th className="text-right py-2">Tiền mặt</th>
                  <th className="text-right py-2">Chuyển khoản</th>
                  <th className="text-right py-2">Tổng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {shiftCloses.slice(0, 8).map((sc) => (
                  <tr key={sc.id}>
                    <td className="py-2">{formatDateVN(sc.dateKey)}</td>
                    <td className="py-2">{sc.staffName}</td>
                    <td className="py-2 text-right">{sc.billCount}</td>
                    <td className="py-2 text-right">{formatVND(sc.cashTotal, settings.currency)}</td>
                    <td className="py-2 text-right">{formatVND(sc.transferTotal, settings.currency)}</td>
                    <td className="py-2 text-right font-bold text-[#9B1C1C]">
                      {formatVND(sc.totalRevenue, settings.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
