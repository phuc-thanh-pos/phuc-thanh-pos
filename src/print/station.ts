// Trạm in: trang nhẹ (không React) nghe hàng đợi Firestore và in qua WebUSB
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { collection, deleteDoc, doc, onSnapshot, runTransaction, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { DEFAULT_SETTINGS } from '../data/seedData';
import { printCanvas, printerReady, reconnectPrinter, requestPrinter, usbSupported } from './usbPrinter';
import { renderBill } from './renderBill';

const ROOT = 'workspaces/phuc_thanh_pos';
const $ = (id: string) => document.getElementById(id)!;
const log = (m: string) => { $('log').innerText = `${new Date().toLocaleTimeString('vi-VN')} ${m}\n${$('log').innerText}`.slice(0, 2000); };
let settings: any = DEFAULT_SETTINGS;
let jobs: any[] = [];
let busy = false;

function status() {
  $('status').textContent = !usbSupported() ? '⛔ Trình duyệt này không có WebUSB'
    : `${printerReady() ? '✅ Máy in sẵn sàng' : '⚠️ Chưa kết nối máy in'} · chờ: ${jobs.filter((j) => j.status === 'pending').length} · lỗi: ${jobs.filter((j) => j.status !== 'pending').length}`;
}

async function pump() {
  status();
  if (busy || !printerReady()) return;
  const job = jobs.find((j) => j.status === 'pending');
  if (!job) return;
  busy = true;
  const ref = doc(db, `${ROOT}/printJobs`, job.id);
  const payload = job.payload ?? job;
  const orderCode = payload?.order?.code || job.id;
  try {
    const mine = await runTransaction(db, async (tx) => {
      if ((await tx.get(ref)).data()?.status !== 'pending') return false;
      tx.update(ref, { status: 'printing' });
      return true;
    });
    if (mine) {
      if (!payload?.order) throw new Error('Phiếu in thiếu dữ liệu đơn hàng');
      const createdMs = typeof job.createdAt === 'number' ? job.createdAt : Date.parse(job.createdAt) || Date.now();
      // Phiếu quá 15 phút: giữ lại chờ bấm in, tránh tự in dồn sau khi mất mạng
      if (!job.retried && Date.now() - createdMs > 15 * 60000) throw new Error('Phiếu cũ, bấm "In lại" nếu cần');
      await printCanvas(await renderBill(payload, settings), settings.printerAutoCut !== false);
      await deleteDoc(ref);
      log(`Đã in ${orderCode}`);
    }
  } catch (e) {
    log(`Lỗi ${orderCode}: ${(e as Error).message}`);
    await updateDoc(ref, { status: 'error' }).catch(() => {});
  }
  jobs = jobs.filter((j) => j !== job);
  busy = false;
  pump();
}

const connect = (fn: () => Promise<unknown>) => fn().catch((e) => log(e.message)).then(pump);
$('connect').onclick = () => connect(requestPrinter);
// 'printing' còn sót (tab bị tắt giữa chừng) cũng được xử lý bằng 2 nút dưới
const failed = () => jobs.filter((j) => j.status === 'error' || (j.status === 'printing' && !busy));
$('retry').onclick = () => failed().forEach((j) => updateDoc(doc(db, `${ROOT}/printJobs`, j.id), { status: 'pending', retried: true }));
$('drop').onclick = () => confirm('Xóa các phiếu lỗi?') && failed().forEach((j) => deleteDoc(doc(db, `${ROOT}/printJobs`, j.id)));

if (usbSupported()) {
  const u = (navigator as any).usb;
  u.addEventListener('connect', () => connect(reconnectPrinter));
  u.addEventListener('disconnect', () => setTimeout(status, 200));
  connect(reconnectPrinter);
}

const keepAwake = () => (navigator as any).wakeLock?.request('screen').catch(() => {});
keepAwake();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { keepAwake(); connect(reconnectPrinter); } });

let started = false;
onAuthStateChanged(auth, (user) => {
  if (!user) return void signInAnonymously(auth).catch((e) => log(e.message));
  if (started) return;
  started = true;
  onSnapshot(doc(db, `${ROOT}/settings`, 'default'), (d) => { settings = { ...DEFAULT_SETTINGS, ...d.data() }; });
  onSnapshot(collection(db, `${ROOT}/printJobs`), (snap) => {
    const toMs = (v: unknown) => (typeof v === 'number' ? v : Date.parse(String(v || '')) || 0);
    jobs = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a: any, b: any) => toMs(a.createdAt) - toMs(b.createdAt));
    pump();
  }, (e) => log('Lỗi hàng đợi (đã deploy firestore.rules chưa?): ' + e.message));
});
