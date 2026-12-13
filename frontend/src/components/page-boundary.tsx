import { Component, type ReactNode } from 'react'

export class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (this.state.failed) return <section role="alert" className="rounded-xl border bg-white p-8"><h1 className="text-2xl font-semibold">This page could not load</h1><p className="mt-3 text-slate-600">Check your connection and reload to try again. Any unsaved draft will be cleared.</p><button className="mt-5 rounded-lg bg-emerald-800 px-5 py-3 text-white" onClick={() => window.location.reload()}>Reload page</button></section>
    return this.props.children
  }
}
