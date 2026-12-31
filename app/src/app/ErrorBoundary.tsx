import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { message: string | null }> {
  override state = { message: null as string | null };
  static getDerivedStateFromError(e: unknown) {
    return { message: e instanceof Error ? e.message : 'Unknown error' };
  }
  override render() {
    if (this.state.message === null) return this.props.children;
    return (
      <main className="page" role="alert">
        <h1>Grant Desk could not start</h1>
        <pre className="wrap">{this.state.message}</pre>
        <p>Reload the page. Your saved changes are still in this browser.</p>
      </main>
    );
  }
}
