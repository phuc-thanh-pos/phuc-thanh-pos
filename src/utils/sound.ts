// Phát âm thanh chuông báo và rung bằng Web Audio API (không cần tải file MP3 ngoài)

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, startOffset: number, duration: number, type: OscillatorType = 'sine', volume = 0.25) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + startOffset + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

/** Rung điện thoại nếu trình duyệt hỗ trợ */
export function triggerVibrate(pattern: number | number[] = [160, 80, 160]) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Bỏ qua nếu bị chặn quyền rung
    }
  }
}

/** Chuông đơn mới gửi bếp */
export function playNewOrderSound() {
  playTone(660, 0, 0.28, 'triangle', 0.28);
  playTone(880, 0.2, 0.4, 'triangle', 0.3);
  triggerVibrate([180, 90, 180]);
}

/** Chuông khẩn cấp cho GỌI THÊM */
export function playAddOnSound() {
  playTone(784, 0, 0.18, 'triangle', 0.32);
  playTone(988, 0.16, 0.18, 'triangle', 0.32);
  playTone(1174, 0.32, 0.42, 'triangle', 0.34);
  triggerVibrate([200, 80, 200, 80, 240]);
}

/** Chuông cảnh báo đỏ khi SỬA / HỦY món */
export function playAlertSound() {
  playTone(520, 0, 0.16, 'sawtooth', 0.2);
  playTone(390, 0.18, 0.22, 'sawtooth', 0.2);
  playTone(520, 0.42, 0.24, 'sawtooth', 0.22);
  triggerVibrate([300, 100, 300]);
}

/** Âm thanh nhẹ khi bếp tick xong món */
export function playDoneSound() {
  playTone(880, 0, 0.12, 'sine', 0.15);
  playTone(1320, 0.08, 0.2, 'sine', 0.16);
  triggerVibrate(60);
}
