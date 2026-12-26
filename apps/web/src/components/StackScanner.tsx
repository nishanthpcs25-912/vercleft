"use client";

import { useState } from "react";
import { scanManifest, ScanResult } from "@/lib/parser";
import { RiskCategory, RiskSeverity } from "@/lib/catalog";

const SAMPLE_PACKAGE_JSON = `{
  "name": "acme-saas-web",
  "dependencies": {
    "next": "^15.1.0",
    "react": "^19.0.0",
    "tailwindcss": "^4.0.0",
    "stripe": "^17.2.0",
    "@supabase/auth-helpers-nextjs": "^0.10.0",
    "openai": "^4.85.0"
  }
}`;

const SAMPLE_REQUIREMENTS_TXT = `fastapi[standard]>=0.115.0
pydantic>=2.9.0
httpx>=0.28.1
google-generativeai==0.8.3
langchain==0.3.7
pytest>=8.2.0`;

const SEVERITY_STYLES: Record<RiskSeverity, string> = {
  critical: "bg-red-500/15 text-red-400 border-red-500/30",
  high: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  medium: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  low: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
};

const CATEGORY_LABELS: Record<RiskCategory, string> = {
  breaking_change: "Breaking Change",
  deprecation: "Deprecation",
  security: "Security",
  pricing_hike: "Pricing Hike",
};

export default function StackScanner() {
  const [input, setInput] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);

  const handleScan = (content?: string) => {
    const target = content ?? input;
    setResult(scanManifest(target));
  };

  const loadSample = (sample: string) => {
    setInput(sample);
    setResult(scanManifest(sample));
  };

  const criticalOrHighCount =
    result?.matchedDiffs.filter(
      (item) => item.diff.severity === "critical" || item.diff.severity === "high"
    ).length ?? 0;

  return (
    <section className="w-full max-w-4xl mx-auto">
      {/* Input Card */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <label
            htmlFor="manifest-input"
            className="text-sm font-medium text-zinc-200"
          >
            Paste <code className="text-emerald-400">package.json</code> or{" "}
            <code className="text-emerald-400">requirements.txt</code>
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => loadSample(SAMPLE_PACKAGE_JSON)}
              className="rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-300 transition cursor-pointer"
            >
              Try Sample package.json
            </button>
            <button
              type="button"
              onClick={() => loadSample(SAMPLE_REQUIREMENTS_TXT)}
              className="rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-300 transition cursor-pointer"
            >
              Try Sample requirements.txt
            </button>
          </div>
        </div>

        <textarea
          id="manifest-input"
          rows={8}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder='{"dependencies": {"next": "^15.1.0", "stripe": "^17.0.0"}}  OR  fastapi>=0.115.0'
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-4 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-zinc-500">
            100% client-side scan. Your manifest never leaves your browser.
          </p>
          <button
            type="button"
            onClick={() => handleScan()}
            className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition cursor-pointer"
          >
            Scan Stack for Risks
          </button>
        </div>

        {result?.error && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
            {result.error}
          </div>
        )}
      </div>

      {/* Results Panel */}
      {result && !result.error && (
        <div className="mt-8 space-y-5">
          {/* Summary Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <p className="text-xs uppercase tracking-wider text-zinc-500">
                Packages Parsed
              </p>
              <p className="mt-1 text-2xl font-bold text-zinc-100">
                {result.packages.length}{" "}
                <span className="text-xs font-normal text-zinc-400">
                  ({result.ecosystem})
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <p className="text-xs uppercase tracking-wider text-zinc-500">
                Active Risks Found
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-400">
                {result.matchedDiffs.length}
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
              <p className="text-xs uppercase tracking-wider text-zinc-500">
                Critical / High
              </p>
              <p className="mt-1 text-2xl font-bold text-amber-400">
                {criticalOrHighCount}
              </p>
            </div>
          </div>

          {/* Diff Cards */}
          {result.matchedDiffs.length === 0 ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-center">
              <p className="text-base font-semibold text-emerald-300">
                No breaking changes or pricing hikes detected in our active radar.
              </p>
              <p className="mt-1 text-sm text-zinc-400">
                Sign up for continuous alerts on Slack, Discord, Telegram, or MCP when your stack changes.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {result.matchedDiffs.map(({ diff, installedVersion }) => (
                <article
                  key={diff.id}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-zinc-100">
                        {diff.package_name}
                      </span>
                      <span className="rounded-md bg-zinc-800 px-2 py-0.5 font-mono text-xs text-zinc-400">
                        {installedVersion}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium uppercase ${
                          SEVERITY_STYLES[diff.severity]
                        }`}
                      >
                        {diff.severity}
                      </span>
                      <span className="rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-300">
                        {CATEGORY_LABELS[diff.category]}
                      </span>
                    </div>
                    <a
                      href={diff.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-emerald-400 hover:underline"
                    >
                      Official Source ↗
                    </a>
                  </div>

                  <h3 className="mt-3 text-lg font-semibold text-zinc-100">
                    {diff.title}
                  </h3>
                  <p className="mt-1 text-sm text-zinc-400">{diff.summary}</p>

                  {/* Structured Old vs New Diff */}
                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
                    <div className="rounded-xl border border-red-500/20 bg-red-950/20 p-3">
                      <p className="mb-1 text-[11px] font-semibold uppercase text-red-400">
                        - Old Behavior
                      </p>
                      <p className="break-words text-red-200">{diff.old_behavior}</p>
                    </div>
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/20 p-3">
                      <p className="mb-1 text-[11px] font-semibold uppercase text-emerald-400">
                        + New Behavior
                      </p>
                      <p className="break-words text-emerald-200">
                        {diff.new_behavior}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs text-zinc-300">
                    <span className="font-semibold text-zinc-100">Action Required: </span>
                    {diff.action_required}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}