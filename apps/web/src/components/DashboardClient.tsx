"use client";
import ApiKeysPanel from "@/components/ApiKeysPanel";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getSupabase } from "@/lib/supabase";
import {
  CatalogDiff,
  CatalogSource,
  DB_COLS,
  extractDependencyNames,
  ProfileRow,
} from "@/lib/radar-types";

export default function DashboardClient() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>("");
  const [plan, setPlan] = useState<string>("free");

  const [sources, setSources] = useState<CatalogSource[]>([]);
  const [trackedIds, setTrackedIds] = useState<Set<string>>(new Set());
  const [diffs, setDiffs] = useState<CatalogDiff[]>([]);

  const [activeTab, setActiveTab] = useState<"catalog" | "import">("catalog");
  const [manifestText, setManifestText] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Map source_id -> CatalogSource for instant badge lookup on diff cards
  const sourceById = useMemo(() => {
    const map = new Map<string, CatalogSource>();
    for (const s of sources) map.set(s.id, s);
    return map;
  }, [sources]);

  // Helper: fetch diffs strictly for currently tracked source IDs
  async function loadDiffsForStack(ids: Set<string>) {
    if (ids.size === 0) {
      setDiffs([]);
      return;
    }
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from("catalog_diffs")
      .select("*")
      .in(DB_COLS.diffSourceFk, Array.from(ids))
      .order("detected_at", { ascending: false })
      .limit(50);

    if (error) {
      setErrorMsg(`Failed to load diffs: ${error.message}`);
      return;
    }
    setDiffs((data as CatalogDiff[]) ?? []);
  }

  // Initial authenticated bootstrap
  useEffect(() => {
    let active = true;

    async function init() {
      const supabase = getSupabase();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        router.replace("/login");
        return;
      }

      setUserId(user.id);
      setUserEmail(user.email ?? "");

      const [profileRes, sourcesRes, stackRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("catalog_sources").select("*").order("display_name", { ascending: true }),
        supabase.from("user_stacks").select("*").eq("user_id", user.id),
      ]);

      if (!active) return;

      if (profileRes.data) {
        const p = profileRes.data as ProfileRow;
        setPlan((p.plan ?? "free").toLowerCase());
      }

      if (sourcesRes.error) {
        setErrorMsg(`Catalog error: ${sourcesRes.error.message}`);
      } else {
        setSources((sourcesRes.data as CatalogSource[]) ?? []);
      }

      if (stackRes.error) {
        setErrorMsg(`Stack error: ${stackRes.error.message}`);
      } else {
        const nextSet = new Set<string>(
          (stackRes.data ?? [])
            .map((row: Record<string, unknown>) => String(row[DB_COLS.stackSourceFk] ?? ""))
            .filter(Boolean)
        );
        setTrackedIds(nextSet);
        await loadDiffsForStack(nextSet);
      }

      setLoading(false);
    }

    init();
    return () => {
      active = false;
    };
  }, [router]);

  // Toggle single package in user_stacks (RLS enforces user_id = auth.uid())
  async function handleToggleSource(sourceId: string) {
    if (!userId) return;
    setBusyId(sourceId);
    setErrorMsg(null);
    setStatusMsg(null);

    const supabase = getSupabase();
    const isTracked = trackedIds.has(sourceId);

    if (isTracked) {
      const { error } = await supabase
        .from("user_stacks")
        .delete()
        .eq("user_id", userId)
        .eq(DB_COLS.stackSourceFk, sourceId);

      if (error) {
        setErrorMsg(`Remove failed: ${error.message}`);
      } else {
        const next = new Set(trackedIds);
        next.delete(sourceId);
        setTrackedIds(next);
        await loadDiffsForStack(next);
      }
    } else {
      const payload = {
        user_id: userId,
        [DB_COLS.stackSourceFk]: sourceId,
      };
      const { error } = await supabase.from("user_stacks").insert(payload);

      if (error) {
        setErrorMsg(`Track failed: ${error.message}`);
      } else {
        const next = new Set(trackedIds);
        next.add(sourceId);
        setTrackedIds(next);
        await loadDiffsForStack(next);
      }
    }

    setBusyId(null);
  }

  // Batch import from pasted package.json or requirements.txt
  async function handleImportManifest() {
    if (!userId) return;
    setErrorMsg(null);
    setStatusMsg(null);

    const parsedNames = extractDependencyNames(manifestText);
    if (parsedNames.length === 0) {
      setErrorMsg("No dependencies found. Paste valid package.json or requirements.txt content.");
      return;
    }

    // Match against catalog_sources by package_name, slug, or name
    const matched = sources.filter((src) => {
      const candidates = [src.package_name, src.slug, src.display_name]
        .filter(Boolean)
        .map((v) => String(v).toLowerCase());
      return parsedNames.some((dep) => candidates.includes(dep));
    });

    const newMatches = matched.filter((s) => !trackedIds.has(s.id));

    if (matched.length === 0) {
      setStatusMsg(`Parsed ${parsedNames.length} packages, but 0 matched the current shared catalog.`);
      return;
    }

    if (newMatches.length === 0) {
      setStatusMsg(`All ${matched.length} matched catalog packages are already in your stack.`);
      return;
    }

    setImporting(true);
    const supabase = getSupabase();
    const rows = newMatches.map((s) => ({
      user_id: userId,
      [DB_COLS.stackSourceFk]: s.id,
    }));

    const { error } = await supabase.from("user_stacks").insert(rows);

    if (error) {
      setErrorMsg(`Import failed: ${error.message}`);
    } else {
      const next = new Set(trackedIds);
      for (const s of newMatches) next.add(s.id);
      setTrackedIds(next);
      await loadDiffsForStack(next);
      setStatusMsg(`Added ${newMatches.length} packages to your live radar.`);
      setManifestText("");
    }
    setImporting(false);
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-16 text-sm text-zinc-400">
        Loading your stack radar...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-10 space-y-8">
      {/* Top Bar: Identity + Plan Badge */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Vercleft Radar Dashboard
          </h1>
          <p className="text-sm text-zinc-400 mt-1">{userEmail}</p>
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-300">
            {plan} plan
          </span>
          {plan === "free" && (
            <Link
              href="/pricing"
              className="rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-900 hover:bg-zinc-200 transition"
            >
              Upgrade
            </Link>
          )}
        </div>
      </div>

      {/* Feedback Banners */}
      {errorMsg && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Stack Manager */}
        <section className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">
              Your Stack ({trackedIds.size} tracked)
            </h2>
            <div className="flex rounded-md border border-zinc-800 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab("catalog")}
                className={`rounded px-2.5 py-1 transition ${
                  activeTab === "catalog"
                    ? "bg-zinc-800 text-zinc-100"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Catalog ({sources.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("import")}
                className={`rounded px-2.5 py-1 transition ${
                  activeTab === "import"
                    ? "bg-zinc-800 text-zinc-100"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Import File
              </button>
            </div>
          </div>

          {activeTab === "catalog" ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 divide-y divide-zinc-800/80 max-h-[540px] overflow-y-auto">
              {sources.map((src) => {
                const active = trackedIds.has(src.id);
                const isBusy = busyId === src.id;
                return (
                  <div
                    key={src.id}
                    className="flex items-center justify-between px-4 py-3 text-sm"
                  >
                    <div className="min-w-0 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-zinc-100 truncate">
                          {src.display_name}
                        </span>
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-mono uppercase text-zinc-400">
                          {src.ecosystem}
                        </span>
                      </div>
                      {src.package_name && (
                        <p className="text-xs font-mono text-zinc-500 truncate">
                          {src.package_name}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleSource(src.id)}
                      className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-red-500/15 hover:border-red-500/40 hover:text-red-300"
                          : "border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500"
                      }`}
                    >
                      {isBusy ? "..." : active ? "Tracking" : "+ Track"}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-3">
              <p className="text-xs text-zinc-400">
                Paste your <code className="text-zinc-200">package.json</code> or{" "}
                <code className="text-zinc-200">requirements.txt</code>. Matched packages
                will be saved to your account.
              </p>
              <textarea
                rows={10}
                value={manifestText}
                onChange={(e) => setManifestText(e.target.value)}
                placeholder={'{\n  "dependencies": {\n    "next": "^15.0.0",\n    "stripe": "^17.0.0"\n  }\n}'}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
              <button
                type="button"
                disabled={importing}
                onClick={handleImportManifest}
                className="w-full rounded-md bg-zinc-100 py-2 text-xs font-semibold text-zinc-900 hover:bg-zinc-200 disabled:opacity-50 transition"
              >
                {importing ? "Syncing..." : "Match & Save to My Stack"}
              </button>
            </div>
          )}
        </section>

        {/* Right: Filtered Old vs. New Diffs Feed */}
        <section className="lg:col-span-7 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">
            Live Breaking Changes & Pricing Radar ({diffs.length})
          </h2>

          {trackedIds.size === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 p-10 text-center text-sm text-zinc-400">
              Track at least one package on the left—or import your manifest—to unlock your
              filtered Old vs. New diff feed.
            </div>
          ) : diffs.length === 0 ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-8 text-center text-sm text-zinc-400">
              All clear. No recorded diffs for your tracked packages yet.
            </div>
          ) : (
            <div className="space-y-4">
              {diffs.map((diff) => {
                const fk = String(diff[DB_COLS.diffSourceFk] ?? "");
                const src = sourceById.get(fk);
                const oldVal = String(diff[DB_COLS.oldField] ?? "—");
                const newVal = String(diff[DB_COLS.newField] ?? "—");
                const sev = (diff.severity ?? "info").toLowerCase();

                const sevStyle =
                  sev === "critical" || sev === "high"
                    ? "border-red-500/40 bg-red-500/10 text-red-300"
                    : sev === "medium"
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                    : "border-zinc-700 bg-zinc-800 text-zinc-300";

                return (
                  <article
                    key={diff.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-zinc-100 text-sm">
                          {src?.display_name ?? "Tracked Source"}
                        </span>
                        {diff.version_tag && (
                          <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                            {diff.version_tag}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {diff.category && (
                          <span className="rounded border border-zinc-700 px-2 py-0.5 text-[10px] uppercase tracking-wider text-zinc-300">
                            {diff.category}
                          </span>
                        )}
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${sevStyle}`}
                        >
                          {sev}
                        </span>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-base font-medium text-zinc-100">
                        {diff.title ?? "Detected Change"}
                      </h3>
                      {diff.summary && (
                        <p className="mt-1 text-sm text-zinc-400">{diff.summary}</p>
                      )}
                    </div>

                    {/* Side-by-Side Old vs New Diff */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg border border-red-500/20 bg-red-950/20 p-3">
                        <div className="font-mono uppercase text-[10px] text-red-400 mb-1">
                          − Old
                        </div>
                        <p className="text-zinc-300 whitespace-pre-wrap">{oldVal}</p>
                      </div>
                      <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/20 p-3">
                        <div className="font-mono uppercase text-[10px] text-emerald-400 mb-1">
                          + New
                        </div>
                        <p className="text-zinc-200 whitespace-pre-wrap">{newVal}</p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
      {userId && <ApiKeysPanel userId={userId} />}
    </div>
  );
}