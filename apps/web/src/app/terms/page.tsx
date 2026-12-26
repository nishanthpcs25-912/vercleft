export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-14 space-y-6 text-sm text-zinc-300 leading-relaxed">
      <h1 className="text-3xl font-bold text-zinc-50">Terms of Service</h1>
      <p className="text-zinc-500">Last updated: December 26, 2026</p>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-100">1. Service Overview</h2>
        <p>
          Vercleft provides automated monitoring of publicly accessible software changelogs,
          release notes, and vendor pricing pages, along with structured alerts, REST APIs,
          and an MCP server interface.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-100">2. Subscriptions & Billing</h2>
        <p>
          Paid plans (Pro at ₹499/month and Team at ₹1,499/month) are billed monthly in
          advance via our payment partners. You may cancel your subscription at any time
          before the next billing cycle.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-100">3. Acceptable Use</h2>
        <p>
          You agree not to abuse API rate limits, attempt unauthorized access to other
          tenant accounts, or use Vercleft to violate third-party terms of service.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-100">4. Disclaimer</h2>
        <p>
          Alerts and AI-extracted summaries are provided on an informational, best-effort
          basis. Always verify breaking changes and pricing updates against the linked
          official vendor documentation before deploying to production.
        </p>
      </section>
    </main>
  );
}