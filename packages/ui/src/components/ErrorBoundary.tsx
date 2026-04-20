import { Component, type ReactNode, type ErrorInfo } from 'react';

interface Props { children: ReactNode; }
interface State { hasError: boolean; errorMessage: string; }

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="bg-gray-900 rounded-lg p-8 border border-red-900/50">
          <h2 className="text-red-400 text-base font-semibold">Parse error</h2>
          <p className="text-gray-400 text-sm mt-2">
            The SVG markup could not be parsed. Check the browser console for details.
          </p>
          {this.state.errorMessage && (
            <p className="text-gray-600 text-xs mt-3 font-mono break-all">{this.state.errorMessage}</p>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}
