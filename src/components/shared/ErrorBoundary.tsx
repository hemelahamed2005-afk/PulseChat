import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('PulseChat ErrorBoundary:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#eae6df] dark:bg-[#111b21] p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#202c33] rounded-xl shadow-md p-6 border border-[#e9edef] dark:border-[#2a3942]">
            <h2 className="text-lg font-semibold text-[#111b21] dark:text-[#e9edef] mb-2">
              Something went wrong
            </h2>
            <p className="text-sm text-[#667781] dark:text-[#8696a0] mb-4 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-full bg-[#00a884] text-white text-sm font-medium hover:bg-[#008f6f] transition-colors"
            >
              Reload PulseChat
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
