// Màn hình chọn món / Order của bàn: tìm không dấu, 16 danh mục, chọn size, nhập thời giá, hàu +5/+10, ghi chú, gửi bếp & quản lý đợt đã gọi
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Ban,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  MessageSquare,
  Minus,
  Plus,
  PlusCircle,
  Printer,
  Scissors,
  Search,
  Send,
  ShoppingBag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { usePOS } from '../store/POSContext';
import type { CartItem, MenuItem, OrderItem } from '../types/pos';
import { formatTimeVN, formatVND, normalizeVietnamese, makeId } from '../utils/format';
import { BillModal } from './BillModal';

interface OrderViewProps {
  tableId: string;
  onBack: () => void;
  onSwitchTable: (nextTableId: string) => void;
}

const QUICK_NOTES = ['Ít cay', 'Không cay', 'Không hành', 'Ra trước', 'Mang về', 'Nhiều lá é', 'Chín kỹ'];

export const OrderView: React.FC<OrderViewProps> = ({ tableId, onBack, onSwitchTable }) => {
  const {
    tables,
    orders,
    categories,
    menuItems,
    settings,
    currentUser,
    sendOrderBatch,
    addCustomItemToOrder,
    editSentItem,
    cancelSentItem,
    updateOrderMeta,
    cancelOrder,
    transferTable,
    mergeTables,
    splitItemsToTable,
    markProvisionalPrinted,
    triggerPrint,
    pushToast,
  } = usePOS();

  const table = tables.find((t) => t.id === tableId);
  const currentOrder = useMemo(
    () =>
      table?.currentOrderId
        ? orders.find((o) => o.id === table.currentOrderId && o.status === 'open')
        : undefined,
    [table, orders],
  );

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.order - b.order),
    [categories],
  );

  const [tab, setTab] = useState<'menu' | 'ordered'>('menu');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [guestCount, setGuestCount] = useState<string>(
    currentOrder?.guestCount ? String(currentOrder.guestCount) : '',
  );
  const [tableNote, setTableNote] = useState<string>(currentOrder?.note || '');
  const [showCartDrawer, setShowCartDrawer] = useState(false);

  // Xóa giỏ tạm khi chuyển sang bàn khác để tránh nhầm món giữa hai bàn
  useEffect(() => {
    setCart([]);
    setShowCartDrawer(false);
  }, [tableId]);

  // Đồng bộ số khách và ghi chú bàn khi đổi bàn hoặc khi đơn hàng được cập nhật từ thiết bị khác
  useEffect(() => {
    setGuestCount(currentOrder?.guestCount ? String(currentOrder.guestCount) : '');
    setTableNote(currentOrder?.note || '');
  }, [tableId, currentOrder?.id, currentOrder?.guestCount, currentOrder?.note]);

  // Popup chọn mức giá (Lẩu)
  const [variantModalItem, setVariantModalItem] = useState<MenuItem | null>(null);
  // Popup nhập thời giá (Khô mực, Tôm dẻo)
  const [marketPriceItem, setMarketPriceItem] = useState<MenuItem | null>(null);
  const [marketPriceVal, setMarketPriceVal] = useState('');
  const [marketQty, setMarketQty] = useState(1);
  // Popup chọn số lượng nhanh cho món tính theo CON (hàu)
  const [pieceModalItem, setPieceModalItem] = useState<MenuItem | null>(null);
  const [pieceQty, setPieceQty] = useState(5);
  // Popup ghi chú cho món trong giỏ
  const [noteModalCartKey, setNoteModalCartKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  // Popup món tự do (thêm thẳng vào giỏ hoặc đơn)
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState(1);
  const [customNote, setCustomNote] = useState('');

  // Popup sửa / hủy món đã gửi bếp
  const [editSentTarget, setEditSentTarget] = useState<{
    batchId: string;
    item: OrderItem;
  } | null>(null);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState(1);
  const [editPrice, setEditPrice] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editReason, setEditReason] = useState('');

  const [cancelSentTarget, setCancelSentTarget] = useState<{
    batchId: string;
    item: OrderItem;
  } | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Popup hủy toàn bộ bàn
  const [showCancelOrderModal, setShowCancelOrderModal] = useState(false);
  const [cancelOrderReason, setCancelOrderReason] = useState('');

  // Popup đổi bàn / gộp bàn / tách món
  const [showTransferModal, setShowTransferModal] = useState<'transfer' | 'merge' | 'split' | null>(null);
  const [targetTableId, setTargetTableId] = useState('');
  const [selectedSplitIds, setSelectedSplitIds] = useState<string[]>([]);

  // Modal tạm tính / thanh toán
  const [billModalMode, setBillModalMode] = useState<'preview' | 'payment' | null>(null);

  const canPay = currentUser?.role === 'admin' || currentUser?.role === 'cashier';

  const filteredMenu = useMemo(() => {
    const q = normalizeVietnamese(search);
    return [...menuItems]
      .filter((m) => {
        if (selectedCat !== 'all' && m.categoryId !== selectedCat) return false;
        if (q) {
          const hitName = normalizeVietnamese(m.name).includes(q);
          const hitCombo = m.comboDetails?.some((d) => normalizeVietnamese(d).includes(q));
          if (!hitName && !hitCombo) return false;
        }
        return true;
      })
      .sort((a, b) => a.order - b.order);
  }, [menuItems, selectedCat, search]);

  const cartSummary = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const c of cart) {
      count += c.quantity;
      total += c.quantity * c.unitPrice;
    }
    return { count, total };
  }, [cart]);

  const orderedCount = useMemo(() => {
    if (!currentOrder) return 0;
    let c = 0;
    currentOrder.batches.forEach((b) => b.items.forEach((i) => !i.cancelled && (c += i.quantity)));
    return c;
  }, [currentOrder]);

  if (!table) {
    return (
      <div className="p-6 text-center">
        <p className="text-stone-600 mb-3">Không tìm thấy bàn này.</p>
        <button onClick={onBack} className="px-4 py-2 rounded-xl bg-red-700 text-white font-semibold cursor-pointer">
          Quay lại sơ đồ bàn
        </button>
      </div>
    );
  }

  const addToCart = (item: Omit<CartItem, 'key'>) => {
    const key = `${item.menuItemId || 'custom'}_${item.variantLabel || ''}_${item.unitPrice}_${item.note || ''}`;
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.key === key);
      if (idx >= 0) {
        return prev.map((x, i) => (i === idx ? { ...x, quantity: x.quantity + item.quantity } : x));
      }
      return [...prev, { ...item, key }];
    });
  };

  const getCartQtyForMenu = (menuItemId: string) =>
    cart.filter((c) => c.menuItemId === menuItemId).reduce((s, c) => s + c.quantity, 0);

  const handleTapDish = (item: MenuItem) => {
    if (item.outOfStock) {
      pushToast(`"${item.name}" đang tạm hết món.`, 'warning');
      return;
    }
    if (item.variants && item.variants.length > 0) {
      setVariantModalItem(item);
      return;
    }
    if (item.isMarketPrice) {
      setMarketPriceItem(item);
      setMarketPriceVal('');
      setMarketQty(1);
      return;
    }
    if (item.perPiece) {
      setPieceModalItem(item);
      setPieceQty(5);
      return;
    }
    addToCart({
      menuItemId: item.id,
      name: item.name,
      categoryId: item.categoryId,
      quantity: 1,
      unitPrice: item.price,
      comboDetails: item.comboDetails,
      unitLabel: item.unitLabel,
    });
  };

  const adjustDishQty = (item: MenuItem, delta: number) => {
    if (item.outOfStock) return;
    if (delta > 0) {
      handleTapDish(item);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.menuItemId === item.id);
      if (idx < 0) return prev;
      const target = prev[idx];
      if (target.quantity <= 1) return prev.filter((_, i) => i !== idx);
      return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity - 1 } : c));
    });
  };

  const adjustCartKeyQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  };

  const handleSendKitchen = async () => {
    if (cart.length === 0) return;
    const guests = guestCount ? Number(guestCount) : undefined;
    await sendOrderBatch(table.id, cart, {
      guestCount: Number.isFinite(guests) && (guests || 0) > 0 ? guests : undefined,
      note: tableNote.trim(),
    });
    setCart([]);
    setShowCartDrawer(false);
    setTab('ordered');
  };

  const openEditSent = (batchId: string, item: OrderItem) => {
    setEditSentTarget({ batchId, item });
    setEditName(item.name);
    setEditQty(item.quantity);
    setEditPrice(String(item.unitPrice));
    setEditNote(item.note || '');
    setEditReason('');
  };

  const handleConfirmEditSent = async () => {
    if (!currentOrder || !editSentTarget) return;
    if (!editReason.trim()) {
      pushToast('Vui lòng nhập lý do sửa món để báo bếp.', 'warning');
      return;
    }
    const priceNum = Number(editPrice.replace(/\D/g, ''));
    await editSentItem(
      currentOrder.id,
      editSentTarget.batchId,
      editSentTarget.item.id,
      { name: editName, quantity: editQty, unitPrice: priceNum, note: editNote },
      editReason.trim(),
    );
    setEditSentTarget(null);
  };

  const handleConfirmCancelSent = async () => {
    if (!currentOrder || !cancelSentTarget) return;
    if (!cancelReason.trim()) {
      pushToast('Bắt buộc nhập lý do hủy món.', 'warning');
      return;
    }
    await cancelSentItem(
      currentOrder.id,
      cancelSentTarget.batchId,
      cancelSentTarget.item.id,
      cancelReason.trim(),
    );
    setCancelSentTarget(null);
    setCancelReason('');
  };

  const handleSaveCustomItem = async (sendDirectly: boolean) => {
    const priceNum = Number(customPrice.replace(/\D/g, ''));
    if (!customName.trim() || priceNum <= 0) {
      pushToast('Vui lòng nhập tên món và đơn giá hợp lệ.', 'warning');
      return;
    }
    if (sendDirectly && currentOrder) {
      await addCustomItemToOrder(currentOrder.id, customName, customQty, priceNum, customNote);
    } else {
      addToCart({
        name: customName.trim(),
        quantity: customQty,
        unitPrice: priceNum,
        note: customNote.trim(),
        isCustom: true,
      });
    }
    setShowCustomModal(false);
    setCustomName('');
    setCustomPrice('');
    setCustomQty(1);
    setCustomNote('');
  };

  const handleQuickProvisionalPrint = async () => {
    if (!currentOrder) return;
    const updated = await markProvisionalPrinted(currentOrder.id);
    if (updated) {
      triggerPrint({ kind: 'provisional', order: updated, printedAt: new Date().toISOString() });
    }
  };

  const handleTableAction = async () => {
    if (!showTransferModal || !targetTableId) return;
    if (showTransferModal === 'transfer') {
      const res = await transferTable(table.id, targetTableId);
      if (res.ok) {
        setShowTransferModal(null);
        onSwitchTable(targetTableId);
      } else {
        pushToast(res.error || 'Không thể đổi bàn.', 'warning');
      }
    } else if (showTransferModal === 'merge') {
      const res = await mergeTables(table.id, targetTableId);
      if (res.ok) {
        setShowTransferModal(null);
        onSwitchTable(targetTableId);
      } else {
        pushToast(res.error || 'Không thể gộp bàn.', 'warning');
      }
    } else if (showTransferModal === 'split' && currentOrder) {
      const res = await splitItemsToTable(currentOrder.id, targetTableId, selectedSplitIds);
      if (res.ok) {
        setShowTransferModal(null);
        setSelectedSplitIds([]);
      } else {
        pushToast(res.error || 'Không thể tách món.', 'warning');
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-3 pb-36 md:pb-28">
      {/* Thanh tiêu đề bàn */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-stone-200 hover:bg-stone-100 flex items-center justify-center text-stone-700 cursor-pointer"
            aria-label="Quay lại"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold text-stone-900 leading-tight truncate">
              {table.name}
            </h1>
            <p className="text-xs text-stone-500 tabular-nums truncate">
              {currentOrder
                ? `${currentOrder.code} · Vào ${formatTimeVN(currentOrder.createdAt)} · ${formatVND(currentOrder.total, settings.currency)}`
                : 'Bàn trống — chọn món để mở bàn'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowCustomModal(true)}
            className="min-h-[40px] px-3 rounded-xl bg-white border border-stone-200 hover:bg-amber-50 text-xs sm:text-sm font-semibold text-stone-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 text-red-700" />
            <span>Món tự do</span>
          </button>

          {currentOrder && (
            <>
              <button
                type="button"
                onClick={() => setBillModalMode('preview')}
                className="min-h-[40px] px-3 rounded-xl bg-sky-50 border border-sky-300 hover:bg-sky-100 text-xs sm:text-sm font-semibold text-sky-900 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Tạm tính</span>
              </button>
              {canPay && (
                <button
                  type="button"
                  onClick={() => setBillModalMode('payment')}
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Thanh toán</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Chuyển tab Chọn món / Đã gọi trước đó */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-stone-200/70 rounded-xl mb-3 max-w-md">
        <button
          type="button"
          onClick={() => setTab('menu')}
          className={`min-h-[42px] rounded-lg text-sm font-bold transition-colors cursor-pointer ${
            tab === 'menu' ? 'bg-white text-red-800 shadow-sm' : 'text-stone-700'
          }`}
        >
          Chọn món ({filteredMenu.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('ordered')}
          className={`min-h-[42px] rounded-lg text-sm font-bold transition-colors cursor-pointer ${
            tab === 'ordered' ? 'bg-white text-red-800 shadow-sm' : 'text-stone-700'
          }`}
        >
          Đã gọi ({orderedCount})
        </button>
      </div>

      {tab === 'menu' ? (
        <div>
          {/* Tìm kiếm không dấu + số khách & ghi chú bàn */}
          <div className="grid sm:grid-cols-12 gap-2.5 mb-3">
            <div className="sm:col-span-6 relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm món không dấu (vd: bo tang, lau ga)"
                className="w-full min-h-[46px] pl-10 pr-9 rounded-xl bg-white border border-stone-300 text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-red-600"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="p-1.5 text-stone-400 hover:text-stone-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  aria-label="Xóa tìm kiếm"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="sm:col-span-2 relative">
              <Users className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                min={1}
                inputMode="numeric"
                value={guestCount}
                onChange={(e) => setGuestCount(e.target.value)}
                onBlur={() => {
                  if (currentOrder && guestCount !== String(currentOrder.guestCount || '')) {
                    updateOrderMeta(currentOrder.id, {
                      guestCount: guestCount ? Number(guestCount) : undefined,
                    });
                  }
                }}
                placeholder="Số khách"
                className="w-full min-h-[46px] pl-9 pr-3 rounded-xl bg-white border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
            <div className="sm:col-span-4 relative">
              <MessageSquare className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tableNote}
                onChange={(e) => setTableNote(e.target.value)}
                onBlur={() => {
                  if (currentOrder && tableNote !== (currentOrder.note || '')) {
                    updateOrderMeta(currentOrder.id, { note: tableNote });
                  }
                }}
                placeholder="Ghi chú chung bàn..."
                className="w-full min-h-[46px] pl-9 pr-3 rounded-xl bg-white border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
          </div>

          {/* Thanh danh mục cuộn ngang */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 mb-3">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={`min-h-[42px] px-4 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCat === 'all'
                  ? 'bg-[#9B1C1C] text-white'
                  : 'bg-white border border-stone-200 text-stone-700 hover:bg-amber-50'
              }`}
            >
              Tất cả
            </button>
            {sortedCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={`min-h-[42px] px-4 rounded-xl text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCat === cat.id
                    ? 'bg-[#9B1C1C] text-white'
                    : 'bg-white border border-stone-200 text-stone-700 hover:bg-amber-50'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Lưới thẻ món ăn */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredMenu.map((item) => {
              const qtyInCart = getCartQtyForMenu(item.id);
              const priceLabel = item.isMarketPrice
                ? 'Thời giá'
                : item.variants && item.variants.length > 0
                  ? `${Math.round(item.variants[0].price / 1000)}K–${Math.round(item.variants[item.variants.length - 1].price / 1000)}K`
                  : `${formatVND(item.price, settings.currency)}${item.perPiece ? '/con' : ''}`;
              return (
                <div
                  key={item.id}
                  onClick={() => handleTapDish(item)}
                  className={`rounded-2xl border p-3.5 flex flex-col justify-between transition select-none ${
                    item.outOfStock
                      ? 'bg-stone-100 border-stone-200 opacity-60 cursor-not-allowed'
                      : qtyInCart > 0
                        ? 'bg-amber-50/80 border-amber-500 cursor-pointer active:scale-[0.99]'
                        : 'bg-white border-stone-200 hover:border-amber-400 cursor-pointer active:scale-[0.99]'
                  }`}
                >
                  <div className="flex gap-3">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover shrink-0 border border-stone-200"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-base text-stone-900 leading-snug">
                        {item.name}
                      </div>
                      <div className="mt-1 text-sm font-extrabold text-[#9B1C1C] tabular-nums">
                        {priceLabel}
                      </div>
                      {item.outOfStock && (
                        <div className="text-xs font-bold text-red-700 mt-1">Hết món</div>
                      )}
                      {item.comboDetails && (
                        <div className="text-xs text-stone-500 mt-1 line-clamp-2">
                          {item.comboDetails.join(' · ')}
                        </div>
                      )}
                      {item.perPiece && !item.outOfStock && (
                        <div className="text-xs text-amber-800 mt-0.5">Chạm để chọn số con (+5, +10)</div>
                      )}
                    </div>
                  </div>

                  {!item.outOfStock && (
                    <div
                      className="mt-3 pt-2.5 border-t border-stone-100 flex items-center justify-between"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => adjustDishQty(item, -1)}
                        disabled={qtyInCart === 0}
                        className="min-h-[42px] min-w-[44px] rounded-xl bg-stone-100 hover:bg-stone-200 disabled:opacity-35 flex items-center justify-center text-stone-800 cursor-pointer"
                        aria-label={`Giảm ${item.name}`}
                      >
                        <Minus className="w-5 h-5" />
                      </button>
                      <span className="text-base font-extrabold text-stone-900 tabular-nums min-w-[32px] text-center">
                        {qtyInCart}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustDishQty(item, 1)}
                        className="min-h-[42px] min-w-[44px] rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] flex items-center justify-center text-white cursor-pointer"
                        aria-label={`Thêm ${item.name}`}
                      >
                        <Plus className="w-5 h-5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {filteredMenu.length === 0 && (
            <div className="mt-8 rounded-2xl bg-white border border-stone-200 p-8 text-center text-stone-500">
              Không tìm thấy món ăn nào khớp từ khóa "{search}".
            </div>
          )}
        </div>
      ) : (
        /* Tab ĐÃ GỌI TRƯỚC ĐÓ */
        <div className="space-y-4">
          {!currentOrder ? (
            <div className="rounded-2xl bg-white border border-stone-200 p-10 text-center">
              <p className="text-stone-600 mb-3">Bàn này chưa gửi món nào xuống bếp.</p>
              <button
                type="button"
                onClick={() => setTab('menu')}
                className="min-h-[44px] px-5 rounded-xl bg-[#9B1C1C] text-white font-bold cursor-pointer"
              >
                Chọn món ngay
              </button>
            </div>
          ) : (
            <>
              {/* Công cụ đổi bàn / gộp bàn / tách món / hủy bàn */}
              <div className="flex flex-wrap items-center gap-2 bg-white border border-stone-200 rounded-2xl p-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowTransferModal('transfer');
                    setTargetTableId('');
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-stone-100 hover:bg-amber-100 text-sm font-semibold text-stone-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  Đổi bàn
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowTransferModal('merge');
                    setTargetTableId('');
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-stone-100 hover:bg-amber-100 text-sm font-semibold text-stone-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  Gộp bàn
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowTransferModal('split');
                    setTargetTableId('');
                    setSelectedSplitIds([]);
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-stone-100 hover:bg-amber-100 text-sm font-semibold text-stone-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Scissors className="w-4 h-4" />
                  Tách/Chuyển món
                </button>
                <button
                  type="button"
                  onClick={handleQuickProvisionalPrint}
                  className="min-h-[40px] px-3 rounded-xl bg-sky-50 hover:bg-sky-100 text-sm font-semibold text-sky-900 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  In tạm tính
                </button>
                <button
                  type="button"
                  onClick={() => setShowCancelOrderModal(true)}
                  className="min-h-[40px] px-3 rounded-xl bg-red-50 hover:bg-red-100 text-sm font-semibold text-red-700 inline-flex items-center gap-1.5 ml-auto cursor-pointer"
                >
                  <Ban className="w-4 h-4" />
                  Hủy bàn
                </button>
              </div>

              {/* Danh sách từng đợt đã gửi bếp */}
              {currentOrder.batches.map((batch) => (
                <div
                  key={batch.id}
                  className="rounded-2xl bg-white border border-stone-200 overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                    <div className="font-bold text-stone-900">
                      Đợt {batch.batchNumber}{' '}
                      <span className="font-normal text-stone-500">
                        · {batch.type === 'add_on' ? 'Gọi thêm' : batch.type === 'edited' ? 'Chuyển từ bàn khác' : 'Gọi mới'} · {formatTimeVN(batch.sentAt)} · {batch.staffName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        triggerPrint({
                          kind: 'kitchen_batch',
                          order: currentOrder,
                          batch,
                          printedAt: new Date().toISOString(),
                        })
                      }
                      className="text-xs font-semibold text-red-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      In phiếu bếp
                    </button>
                  </div>

                  <div className="divide-y divide-stone-100">
                    {batch.items.map((item) => (
                      <div
                        key={item.id}
                        className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                          item.cancelled ? 'bg-red-50/40 opacity-60' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`font-bold text-base ${
                                item.cancelled ? 'line-through text-stone-500' : 'text-stone-900'
                              }`}
                            >
                              {item.quantity} × {item.name}
                            </span>
                            <span className="text-sm font-semibold text-[#9B1C1C] tabular-nums">
                              {formatVND(item.quantity * item.unitPrice, settings.currency)}
                            </span>
                          </div>
                          <div className="text-xs mt-1 flex items-center gap-2 flex-wrap">
                            {item.cancelled ? (
                              <span className="text-red-700 font-semibold">
                                Đã hủy ({item.cancelReason})
                              </span>
                            ) : item.done ? (
                              <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Bếp đã làm {item.doneAt ? `lúc ${formatTimeVN(item.doneAt)}` : ''}
                              </span>
                            ) : (
                              <span className="text-amber-700 font-semibold inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" />
                                Chưa làm
                              </span>
                            )}
                            {item.note && (
                              <span className="text-stone-600">· Ghi chú: {item.note}</span>
                            )}
                            {item.edited && !item.cancelled && (
                              <span className="text-sky-700">· Đã sửa ({item.editReason})</span>
                            )}
                          </div>
                        </div>

                        {!item.cancelled && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditSent(batch.id, item)}
                              className="min-h-[38px] px-3 rounded-lg bg-stone-100 hover:bg-amber-100 text-xs font-semibold text-stone-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCancelSentTarget({ batchId: batch.id, item });
                                setCancelReason('');
                              }}
                              className="min-h-[38px] px-3 rounded-lg bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hủy
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Tổng kết tiền đơn đang mở */}
              <div className="rounded-2xl bg-white border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm text-stone-600">
                    Tạm tính: <strong className="tabular-nums">{formatVND(currentOrder.subtotal, settings.currency)}</strong>
                    {currentOrder.discountValue > 0 && (
                      <>
                        {' · '}Giảm:{' '}
                        <strong>
                          {currentOrder.discountType === 'percent'
                            ? `${currentOrder.discountValue}%`
                            : formatVND(currentOrder.discountValue, settings.currency)}
                        </strong>
                      </>
                    )}
                    {currentOrder.surchargeAmount > 0 && (
                      <>
                        {' · '}Phụ thu: <strong>{formatVND(currentOrder.surchargeAmount, settings.currency)}</strong>
                      </>
                    )}
                  </div>
                  <div className="text-2xl font-extrabold text-[#9B1C1C] tabular-nums mt-0.5">
                    Tổng: {formatVND(currentOrder.total, settings.currency)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setBillModalMode('preview')}
                    className="min-h-[46px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer"
                  >
                    Xem / Sửa bill
                  </button>
                  {canPay && (
                    <button
                      type="button"
                      onClick={() => setBillModalMode('payment')}
                      className="min-h-[46px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                    >
                      Thanh toán
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Thanh GIỎ ORDER cố định dưới đáy */}
      {cart.length > 0 && (
        <div className="fixed bottom-16 md:bottom-4 left-3 right-3 md:left-auto md:right-6 md:w-[460px] z-30 rounded-2xl bg-[#7F1D1D] text-white shadow-2xl p-3 flex items-center justify-between gap-3 border border-amber-400/40">
          <button
            type="button"
            onClick={() => setShowCartDrawer(true)}
            className="text-left min-w-0 flex-1 pl-1 cursor-pointer"
          >
            <div className="text-xs text-amber-200 font-semibold">
              Giỏ order · {cartSummary.count} phần (chạm để sửa/ghi chú)
            </div>
            <div className="text-xl font-extrabold text-white tabular-nums truncate">
              {formatVND(cartSummary.total, settings.currency)}
            </div>
          </button>
          <button
            type="button"
            onClick={handleSendKitchen}
            className="min-h-[50px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-red-950 font-extrabold text-sm sm:text-base inline-flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>GỬI BẾP</span>
          </button>
        </div>
      )}

      {/* Drawer xem chi tiết giỏ trước khi gửi bếp */}
      {showCartDrawer && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end md:items-center justify-center p-0 md:p-4">
          <div className="w-full md:max-w-lg max-h-[88vh] rounded-t-3xl md:rounded-2xl bg-white flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-stone-900">
                Giỏ order — {table.name}
              </h3>
              <button
                type="button"
                onClick={() => setShowCartDrawer(false)}
                className="p-2 rounded-lg hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-stone-100 p-4 space-y-1">
              {cart.map((c) => (
                <div key={c.key} className="py-3 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-stone-900">
                        {c.name} {c.variantLabel ? `(${c.variantLabel})` : ''}
                      </div>
                      <div className="text-sm font-semibold text-[#9B1C1C] tabular-nums">
                        {formatVND(c.unitPrice, settings.currency)} × {c.quantity} ={' '}
                        {formatVND(c.unitPrice * c.quantity, settings.currency)}
                      </div>
                      {c.note && <div className="text-xs text-amber-800 mt-0.5">Ghi chú: {c.note}</div>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustCartKeyQty(c.key, -1)}
                        className="w-10 h-10 rounded-lg bg-stone-100 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-7 text-center font-bold tabular-nums">{c.quantity}</span>
                      <button
                        type="button"
                        onClick={() => adjustCartKeyQty(c.key, 1)}
                        className="w-10 h-10 rounded-lg bg-red-700 text-white flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNoteModalCartKey(c.key);
                      setNoteDraft(c.note || '');
                    }}
                    className="self-start text-xs font-semibold text-sky-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {c.note ? 'Sửa ghi chú món' : 'Thêm ghi chú (ít cay, không hành...)'}
                  </button>
                </div>
              ))}
            </div>
            <div className="p-4 border-t border-stone-200 bg-stone-50 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setCart([]);
                  setShowCartDrawer(false);
                }}
                className="min-h-[48px] px-4 rounded-xl bg-stone-200 text-stone-800 font-semibold cursor-pointer"
              >
                Xóa giỏ
              </button>
              <button
                type="button"
                onClick={handleSendKitchen}
                className="flex-1 min-h-[48px] rounded-xl bg-[#9B1C1C] hover:bg-[#7F1D1D] text-white font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                GỬI BẾP ({formatVND(cartSummary.total, settings.currency)})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup chọn mức giá (Size Lẩu) */}
      {variantModalItem && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-extrabold text-stone-900">{variantModalItem.name}</h3>
              <button type="button" onClick={() => setVariantModalItem(null)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-stone-500 mb-3">Chọn cỡ nồi / mức giá:</p>
            <div className="grid grid-cols-2 gap-2.5">
              {variantModalItem.variants?.map((v) => (
                <button
                  key={v.label}
                  type="button"
                  onClick={() => {
                    addToCart({
                      menuItemId: variantModalItem.id,
                      name: variantModalItem.name,
                      categoryId: variantModalItem.categoryId,
                      variantLabel: v.label,
                      quantity: 1,
                      unitPrice: v.price,
                    });
                    setVariantModalItem(null);
                  }}
                  className="min-h-[60px] rounded-xl border-2 border-amber-300 bg-amber-50 hover:bg-amber-100 text-red-900 font-extrabold text-lg tabular-nums cursor-pointer"
                >
                  {formatVND(v.price, settings.currency)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Popup nhập thời giá */}
      {marketPriceItem && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-extrabold text-stone-900">{marketPriceItem.name}</h3>
              <button type="button" onClick={() => setMarketPriceItem(null)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-stone-600 mb-3">Món theo thời giá — nhập giá bán hiện tại (VNĐ):</p>
            <input
              type="number"
              inputMode="numeric"
              value={marketPriceVal}
              onChange={(e) => setMarketPriceVal(e.target.value)}
              placeholder="Ví dụ: 180000"
              className="w-full min-h-[50px] px-4 rounded-xl border border-stone-300 text-lg font-bold tabular-nums focus:ring-2 focus:ring-red-600"
              autoFocus
            />
            <div className="flex flex-wrap gap-2 mt-2.5">
              {[120000, 150000, 180000, 200000, 250000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setMarketPriceVal(String(val))}
                  className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-amber-100 text-xs font-bold tabular-nums cursor-pointer"
                >
                  {val / 1000}K
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between mt-4">
              <span className="text-sm font-semibold">Số lượng:</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMarketQty((q) => Math.max(1, q - 1))}
                  className="w-10 h-10 rounded-lg bg-stone-100 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-8 text-center font-bold">{marketQty}</span>
                <button
                  type="button"
                  onClick={() => setMarketQty((q) => q + 1)}
                  className="w-10 h-10 rounded-lg bg-red-700 text-white flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const priceNum = Number(marketPriceVal);
                if (!priceNum || priceNum <= 0) {
                  pushToast('Vui lòng nhập giá hợp lệ.', 'warning');
                  return;
                }
                addToCart({
                  menuItemId: marketPriceItem.id,
                  name: marketPriceItem.name,
                  categoryId: marketPriceItem.categoryId,
                  quantity: marketQty,
                  unitPrice: priceNum,
                });
                setMarketPriceItem(null);
              }}
              className="mt-4 w-full min-h-[48px] rounded-xl bg-[#9B1C1C] text-white font-bold cursor-pointer"
            >
              Thêm vào giỏ
            </button>
          </div>
        </div>
      )}

      {/* Popup nhập số lượng nhanh cho Hàu tính theo CON */}
      {pieceModalItem && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-lg font-extrabold text-stone-900">{pieceModalItem.name}</h3>
              <button type="button" onClick={() => setPieceModalItem(null)} className="p-1.5 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-red-800 font-bold mb-3 tabular-nums">
              {formatVND(pieceModalItem.price, settings.currency)} / con
            </p>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={pieceQty}
              onChange={(e) => setPieceQty(Math.max(1, Number(e.target.value) || 1))}
              className="w-full min-h-[54px] text-center text-3xl font-extrabold rounded-xl border-2 border-amber-400 tabular-nums"
            />
            <div className="grid grid-cols-4 gap-2 mt-3">
              {[2, 5, 10, 20].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPieceQty(n)}
                  className="min-h-[44px] rounded-xl bg-stone-100 hover:bg-amber-100 font-bold text-stone-900 cursor-pointer"
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPieceQty((q) => q + 5)}
                className="col-span-2 min-h-[44px] rounded-xl bg-amber-100 hover:bg-amber-200 font-bold text-amber-950 cursor-pointer"
              >
                +5 con
              </button>
              <button
                type="button"
                onClick={() => setPieceQty((q) => q + 10)}
                className="col-span-2 min-h-[44px] rounded-xl bg-amber-200 hover:bg-amber-300 font-bold text-red-950 cursor-pointer"
              >
                +10 con
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                addToCart({
                  menuItemId: pieceModalItem.id,
                  name: pieceModalItem.name,
                  categoryId: pieceModalItem.categoryId,
                  quantity: pieceQty,
                  unitPrice: pieceModalItem.price,
                  perPiece: true,
                });
                setPieceModalItem(null);
              }}
              className="mt-4 w-full min-h-[48px] rounded-xl bg-[#9B1C1C] text-white font-bold tabular-nums cursor-pointer"
            >
              Thêm {pieceQty} con ({formatVND(pieceQty * pieceModalItem.price, settings.currency)})
            </button>
          </div>
        </div>
      )}

      {/* Popup ghi chú món */}
      {noteModalCartKey && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="text-lg font-bold mb-3">Ghi chú món</h3>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {QUICK_NOTES.map((qn) => (
                <button
                  key={qn}
                  type="button"
                  onClick={() => setNoteDraft((prev) => (prev ? `${prev}, ${qn}` : qn))}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-950 cursor-pointer"
                >
                  {qn}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Ví dụ: ít cay, không hành..."
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-stone-300"
            />
            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => setNoteModalCartKey(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-stone-100 font-semibold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  setCart((prev) =>
                    prev.map((c) => (c.key === noteModalCartKey ? { ...c, note: noteDraft.trim() } : c)),
                  );
                  setNoteModalCartKey(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#9B1C1C] text-white font-bold cursor-pointer"
              >
                Lưu ghi chú
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup thêm món tự do */}
      {showCustomModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Thêm món tự do</h3>
              <button type="button" onClick={() => setShowCustomModal(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Tên món (vd: Khăn lạnh, Trà đá...)"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="numeric"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                placeholder="Đơn giá (VNĐ)"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 tabular-nums"
              />
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={customQty}
                onChange={(e) => setCustomQty(Math.max(1, Number(e.target.value) || 1))}
                placeholder="Số lượng"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 tabular-nums"
              />
            </div>
            <input
              type="text"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="Ghi chú (không bắt buộc)"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300"
            />
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleSaveCustomItem(false)}
                className="flex-1 min-h-[46px] rounded-xl bg-amber-400 text-red-950 font-bold cursor-pointer"
              >
                Vào giỏ
              </button>
              {currentOrder && (
                <button
                  type="button"
                  onClick={() => handleSaveCustomItem(true)}
                  className="flex-1 min-h-[46px] rounded-xl bg-[#9B1C1C] text-white font-bold cursor-pointer"
                >
                  Thêm thẳng bill
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Popup SỬA món đã gửi bếp */}
      {editSentTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <h3 className="text-lg font-bold text-stone-900">Sửa món đã gửi bếp</h3>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300"
              placeholder="Tên món"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                value={editQty}
                onChange={(e) => setEditQty(Math.max(1, Number(e.target.value) || 1))}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 tabular-nums"
                placeholder="SL"
              />
              <input
                type="number"
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300 tabular-nums"
                placeholder="Đơn giá"
              />
            </div>
            <input
              type="text"
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-stone-300"
              placeholder="Ghi chú món"
            />
            <input
              type="text"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-red-300 bg-red-50/40"
              placeholder="Lý do sửa (bắt buộc để báo bếp)..."
            />
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditSentTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-stone-100 font-semibold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleConfirmEditSent}
                className="flex-1 min-h-[44px] rounded-xl bg-[#9B1C1C] text-white font-bold cursor-pointer"
              >
                Lưu & Báo bếp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup HỦY món đã gửi bếp */}
      {cancelSentTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <h3 className="text-lg font-bold text-red-700">Xác nhận hủy món</h3>
            <p className="text-sm text-stone-700">
              Bạn chắc chắn muốn hủy <strong>{cancelSentTarget.item.quantity} × {cancelSentTarget.item.name}</strong>?
            </p>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Nhập lý do hủy (bắt buộc)..."
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-red-300"
            />
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCancelSentTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-stone-100 font-semibold cursor-pointer"
              >
                Không
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelSent}
                className="flex-1 min-h-[44px] rounded-xl bg-red-700 text-white font-bold cursor-pointer"
              >
                Hủy món
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup hủy bàn */}
      {showCancelOrderModal && currentOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <h3 className="text-lg font-bold text-red-700">Hủy toàn bộ {table.name}</h3>
            <p className="text-sm text-stone-600">
              Bàn sẽ trở về trạng thái Trống và gửi cảnh báo cho bếp.
            </p>
            <input
              type="text"
              value={cancelOrderReason}
              onChange={(e) => setCancelOrderReason(e.target.value)}
              placeholder="Nhập lý do hủy bàn..."
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-red-300"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowCancelOrderModal(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-stone-100 font-semibold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!cancelOrderReason.trim()) {
                    pushToast('Vui lòng nhập lý do hủy bàn.', 'warning');
                    return;
                  }
                  await cancelOrder(currentOrder.id, cancelOrderReason.trim());
                  setShowCancelOrderModal(false);
                  onBack();
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-red-700 text-white font-bold cursor-pointer"
              >
                Xác nhận hủy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup Đổi bàn / Gộp bàn / Tách món */}
      {showTransferModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md max-h-[85vh] rounded-2xl bg-white p-5 shadow-2xl flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold">
                {showTransferModal === 'transfer'
                  ? `Đổi từ ${table.name} sang bàn trống`
                  : showTransferModal === 'merge'
                    ? `Gộp ${table.name} vào bàn đang mở`
                    : `Tách / chuyển món từ ${table.name}`}
              </h3>
              <button type="button" onClick={() => setShowTransferModal(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-3 flex-1">
              {showTransferModal === 'split' && currentOrder && (
                <div className="space-y-1.5 border border-stone-200 rounded-xl p-3">
                  <div className="text-xs font-bold text-stone-600 mb-1">Chọn món cần chuyển:</div>
                  {currentOrder.batches.flatMap((b) =>
                    b.items
                      .filter((i) => !i.cancelled)
                      .map((it) => {
                        const checked = selectedSplitIds.includes(it.id);
                        return (
                          <label
                            key={it.id}
                            className="flex items-center gap-2.5 py-1.5 text-sm cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) setSelectedSplitIds((p) => [...p, it.id]);
                                else setSelectedSplitIds((p) => p.filter((x) => x !== it.id));
                              }}
                              className="w-5 h-5 accent-red-700"
                            />
                            <span>
                              {it.quantity} × {it.name}
                            </span>
                          </label>
                        );
                      }),
                  )}
                </div>
              )}

              <div>
                <div className="text-xs font-bold text-stone-600 mb-2">Chọn bàn đích:</div>
                <div className="grid grid-cols-3 gap-2">
                  {tables
                    .filter((t) => {
                      if (t.id === table.id) return false;
                      if (showTransferModal === 'transfer') return !t.currentOrderId;
                      if (showTransferModal === 'merge') return !!t.currentOrderId;
                      return true;
                    })
                    .map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTargetTableId(t.id)}
                        className={`min-h-[44px] px-2 rounded-xl border text-sm font-bold cursor-pointer ${
                          targetTableId === t.id
                            ? 'bg-[#9B1C1C] text-white border-[#9B1C1C]'
                            : 'bg-stone-50 border-stone-200 text-stone-800'
                        }`}
                      >
                        {t.name}
                      </button>
                    ))}
                </div>
              </div>
            </div>

            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => setShowTransferModal(null)}
                className="flex-1 min-h-[46px] rounded-xl bg-stone-100 font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleTableAction}
                disabled={!targetTableId}
                className="flex-1 min-h-[46px] rounded-xl bg-[#9B1C1C] text-white font-bold disabled:opacity-40 cursor-pointer"
              >
                Thực hiện
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Hóa đơn / Tạm tính / Thanh toán */}
      {billModalMode && currentOrder && (
        <BillModal
          order={currentOrder}
          initialMode={billModalMode}
          onClose={() => setBillModalMode(null)}
          onPaid={() => {
            setBillModalMode(null);
            onBack();
          }}
        />
      )}
    </div>
  );
};
