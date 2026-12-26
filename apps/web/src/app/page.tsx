import Link from "next/link";
import StackScanner from "@/components/StackScanner";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* Top Navbar */}
      <header className="border-b border-zinc-900">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
            <span className="text-lg">Vercleft</span>
          </Link>
          <nav className="flex items-center gap-6 text-sm text-zinc-400">
            <Link href="/pricing" className="hover:text-zinc-100 transition">
              Pricing
            </Link>
            <Link
              href="/pricing"
              className="rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 transition"
            >
              Get Alerts
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero + Free Scanner */}
      <main className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <div className="mx-auto max-w-2xl text-center mb-10">
          <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            Stack-Aware Changelog & Pricing Radar + MCP Server
          </span>
          <h1 className="mt-4 text-3xl sm:text-5xl font-bold tracking-tight text-zinc-50">
            Catch breaking changes before production breaks.
          </h1>
          <p className="mt-4 text-base text-zinc-400">
            Stop configuring brittle URL watchers. Paste your dependency manifest to
            surface Breaking Changes, API Deprecations, Security Patches, and Pricing
            Hikes that actually hit your stack.
          </p>
        </div>

        <StackScanner />
      </main>
    </div>
  );
}