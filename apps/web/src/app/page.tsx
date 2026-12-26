import StackScanner from "@/components/StackScanner";

export default function HomePage() {
  return (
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
  );
}