import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Đã xảy ra lỗi không xác định.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Lỗi ứng dụng:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendly = `Lỗi đồng bộ dữ liệu (${parsed.operationType || 'read/write'}): ${parsed.error}`;
        }
      } catch {
        // Giữ nguyên thông báo lỗi thường
      }

      return (
        <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-red-200 p-6 shadow-sm text-center">
            <div className="mx-auto w-12 h-12 rounded-full bg-red-50 flex items-center justify-center text-red-700 mb-3">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-stone-900">Đã có sự cố xảy ra</h1>
            <p className="mt-2 text-sm text-stone-600 break-words">{friendly}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center justify-center gap-2 w-full min-h-[46px] rounded-xl bg-red-700 hover:bg-red-800 text-white font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Tải lại ứng dụng
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
