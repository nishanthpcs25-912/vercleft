import Link from "next/link";

const PLANS = [
  {
    name: "Free",
    price: "₹0",
    period: "/ month",
    description: "For solo developers scanning dependencies and testing stack alerts.",
    features: [
      "Unlimited instant manifest scans",
      "Monitor up to 5 packages from shared catalog",
      "Daily breaking-change & security digest",
      "Read-only access to structured Old vs. New diffs",
    ],
    cta: "Start Free",
    href: "/",
    highlighted: false,
  },
  {
    name: "Pro",
    price: "₹499",
    period: "/ month",
    description: "For indie builders and backend engineers running production apps.",
    features: [
      "Monitor up to 40 packages & API pricing pages",
      "Hourly radar checks with SHA-256 + AI diff extraction",
      "Real-time Slack, Discord & Telegram bot alerts",
      "Personal REST API key + vercleft-mcp server access",
    ],
    cta: "Upgrade to Pro",
    href: "/contact",
    highlighted: true,
  },
  {
    name: "Team",
    price: "₹1,499",
    period: "/ month",
    description: "For engineering teams tracking multi-repo dependencies and vendor costs.",
    features: [
      "Unlimited packages across npm, PyPI & API vendors",
      "HMAC-SHA256 signed outgoing webhooks",
      "Priority catalog source additions on request",
      "Shared team alert channels & full diff history",
    ],
    cta: "Upgrade to Team",
    href: "/contact",
    highlighted: false,
  },
];

export default function PricingPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-14">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50">
          Simple, transparent developer pricing
        </h1>
        <p className="mt-3 text-base text-zinc-400">
          Pay via UPI or cards. Cancel anytime in one click with zero hidden fees.
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
        {PLANS.map((plan) => (
          <div
            key={plan.name}
            className={`flex flex-col justify-between rounded-2xl border p-6 ${
              plan.highlighted
                ? "border-emerald-500/60 bg-zinc-900 shadow-lg shadow-emerald-950/30"
                : "border-zinc-800 bg-zinc-900/50"
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-zinc-100">{plan.name}</h2>
                {plan.highlighted && (
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                    Popular
                  </span>
                )}
              </div>

              <div className="mt-4 flex items-baseline gap-1">
                <span className="text-4xl font-bold text-zinc-50">{plan.price}</span>
                <span className="text-sm text-zinc-400">{plan.period}</span>
              </div>

              <p className="mt-3 text-sm text-zinc-400">{plan.description}</p>

              <ul className="mt-6 space-y-2.5 text-sm text-zinc-300">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <span className="text-emerald-400 font-bold">✓</span>
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href={plan.href}
              className={`mt-8 block w-full rounded-xl py-2.5 text-center text-sm font-semibold transition ${
                plan.highlighted
                  ? "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                  : "border border-zinc-700 bg-zinc-800 text-zinc-100 hover:border-zinc-500"
              }`}
            >
              {plan.cta}
            </Link>
          </div>
        ))}
      </div>
    </main>
  );
}