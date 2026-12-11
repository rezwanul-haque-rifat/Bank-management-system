import { Component } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Application error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="fatal-error">
          <div className="fatal-card">
            <span className="fatal-icon">
              <AlertTriangle size={26} />
            </span>
            <h1>Something went wrong</h1>
            <p>The page hit an unexpected error. Your account data is safe.</p>
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              <RefreshCw size={16} />
              <span>Reload the app</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
