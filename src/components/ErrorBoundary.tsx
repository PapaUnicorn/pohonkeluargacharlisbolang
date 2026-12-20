import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { parseFirestoreErrorMessage } from '../lib/firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: parseFirestoreErrorMessage(error),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught app error:', error, info);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8F5EF] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E0D8CC] rounded-xl p-8 text-center">
            <h1 className="font-serif text-2xl font-semibold text-[#1F1B18] mb-3">
              Terjadi Kendala Tampilan
            </h1>
            <p className="text-sm text-[#5C5349] leading-relaxed mb-6">
              {this.state.errorMessage || 'Aplikasi mengalami kesalahan sementara. Silakan muat ulang halaman.'}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1B4D3E] text-white text-sm font-medium hover:bg-[#143B30] transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
