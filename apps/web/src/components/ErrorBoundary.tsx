import { Component, type ErrorInfo, type ReactNode } from "react";

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("UI crashed", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="app-shell d-flex align-items-center justify-content-center">
        <div className="empty-state">
          <div className="fs-1 mb-2">🐶💥</div>
          <h1 className="h5">Something chewed through a wire.</h1>
          <p>Try reloading the page.</p>
          <button className="btn btn-tindog" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
