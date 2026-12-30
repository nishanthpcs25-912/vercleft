"use client";

import { useState } from "react";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";

const BETA_FEATURES = [
  "Unlimited instant package.json & requirements.txt scans",
  "Track packages from our shared catalog on your dashboard",
  "Automated 6-hour breaking-change & pricing radar",
  "Structured Old Way vs. New Way migration diffs",
  "Self-serve API keys + vercleft-mcp for Cursor, VS Code & Claude",
];

const PRO_FEATURES = [
  "Local codebase reachability (only alerts that hit your code)",
  "Auto-synced .cursor/rules anti-drift guardrails",
  "Hardcoded LLM model sunset & API pricing-cliff radar",
  "Custom package & vendor source requests",
  "Real-time Slack, Discord, Telegram & webhook alerts",
];

export default function PricingPage() {
  const [showWaitlistForm, setShowWaitlistForm] = useState(false);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "duplicate" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleJoinWaitlist(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = getSupabase();
      // Important: Do NOT chain .select() here because RLS only allows INSERT (keeps others' emails private)
      const { error } = await supabase.from("waitlist_signups").insert({
        email: trimmedEmail,
        plan: "pro",
        note: note.trim() || null,
      });

      if (error) {
        if (error.code === "23505") {
          setStatus("duplicate");
          return;
        }
        throw error;
      }

      setStatus("success");
      setEmail("");
      setNote("");
    } catch (err: unknown) {
      setStatus("error");
      setErrorMsg(
        err instanceof Error ? err.message : "Could not join the waitlist. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-14">
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-block rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
          Free Public Beta
        </span>
        <h1 className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50">
          Free while we build with early developers
        </h1>
        <p className="mt-3 text-base text-zinc-400">
          No credit card, no paywalls. Use the stack radar and MCP server free during beta, and join
          the Pro waitlist to get early access when upcoming automation features launch.
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Public Beta Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-emerald-500/60 bg-zinc-900 p-6 shadow-lg shadow-emerald-950/30">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-100">Public Beta</h2>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                Open Now
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-1.5">
              <span className="text-4xl font-bold text-zinc-50">&#8377;0</span>
              <span className="text-sm text-zinc-400">/ during beta</span>
            </div>

            <p className="mt-3 text-sm text-zinc-400">
              Full access to Vercleft while in early access. Free for builders in exchange for
              honest feedback.
            </p>

            <ul className="mt-6 space-y-2.5 text-sm text-zinc-300">
              {BETA_FEATURES.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <span className="text-emerald-400 font-bold" aria-hidden="true">
                    &#10003;
                  </span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <Link
            href="/dashboard"
            className="mt-8 block w-full rounded-xl bg-emerald-500 py-2.5 text-center text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400"
          >
            Start Free in Dashboard
          </Link>
        </div>

        {/* Pro Waitlist Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-100">Pro</h2>
              <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-300">
                Coming Soon
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-4xl font-bold text-zinc-50">Waitlist</span>
              <span className="text-sm text-zinc-400">Planned ~&#8377;499/mo</span>
            </div>

            <p className="mt-3 text-sm text-zinc-400">
              For production builders and teams who want zero-noise code guardrails and instant
              alerts.
            </p>

            <ul className="mt-6 space-y-2.5 text-sm text-zinc-300">
              {PRO_FEATURES.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <span className="text-emerald-400 font-bold" aria-hidden="true">
                    &#10003;
                  </span>
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8">
            {status === "success" ? (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3.5 text-center text-sm text-emerald-300">
                You&apos;re on the Pro waitlist! We&apos;ll email you when early access opens.
              </div>
            ) : status === "duplicate" ? (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3.5 text-center text-sm text-emerald-300">
                You&apos;re already on the Pro waitlist &mdash; we&apos;ve got your spot saved!
              </div>
            ) : !showWaitlistForm ? (
              <button
                type="button"
                onClick={() => setShowWaitlistForm(true)}
                className="block w-full rounded-xl border border-zinc-700 bg-zinc-800 py-2.5 text-center text-sm font-semibold text-zinc-100 transition hover:border-emerald-500/60 hover:text-white"
              >
                Join Pro Waitlist
              </button>
            ) : (
              <form onSubmit={handleJoinWaitlist} className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
                <input
                  type="text"
                  maxLength={140}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Top feature or package you want? (optional)"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
                {errorMsg && (
                  <p className="text-xs text-red-400">{errorMsg}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 rounded-lg bg-emerald-500 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {submitting ? "Saving..." : "Reserve Early Access"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowWaitlistForm(false);
                      setErrorMsg(null);
                    }}
                    className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-400 hover:text-zinc-200"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      <div className="mt-10 rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 text-center text-sm text-zinc-400">
        Missing a package in our catalog or spotted a bug?{" "}
        <Link href="/contact" className="font-medium text-emerald-400 hover:underline">
          Send feedback or request a package &rarr;
        </Link>
      </div>
    </main>
  );
}