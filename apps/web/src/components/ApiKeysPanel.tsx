"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

type ApiKeyRow = {
  id: string;
  name: string;
  key_prefix: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

const MCP_GIT_SOURCE =
  "git+https://github.com/nishanthpcs25-912/vercleft.git#subdirectory=mcp-server";

// Matches Python's: f"vc_live_{secrets.token_urlsafe(32)}"
function generateRawApiKey(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  const base64Url = btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `vc_live_${base64Url}`;
}

// Matches Python's: hashlib.sha256(raw_key.strip().encode("utf-8")).hexdigest()
async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input.trim());
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export default function ApiKeysPanel({ userId }: { userId: string }) {
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [keyName, setKeyName] = useState("Cursor / VS Code");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<"key" | "mcp" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchKeys = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) {
      setError("Supabase client is not configured.");
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error: fetchErr } = await supabase
      .from("api_keys")
      .select("id, name, key_prefix, last_used_at, revoked_at, created_at")
      .order("created_at", { ascending: false });

    if (fetchErr) {
      setError(fetchErr.message);
    } else {
      setKeys(data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchKeys();
  }, [fetchKeys]);

  async function handleGenerateKey(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const supabase = getSupabase();
    if (!supabase) {
      setError("Supabase client is not configured.");
      return;
    }
    if (!globalThis.crypto?.subtle) {
      setError("Web Crypto requires HTTPS or localhost.");
      return;
    }

    const trimmedName = keyName.trim() || "Default MCP Key";
    setCreating(true);

    try {
      const rawKey = generateRawApiKey();
      const keyPrefix = rawKey.slice(0, 14); // Matches Python raw[:14]
      const keyHash = await sha256Hex(rawKey);

      const { error: insertErr } = await supabase.from("api_keys").insert({
        user_id: userId,
        name: trimmedName,
        key_prefix: keyPrefix,
        key_hash: keyHash,
      });

      if (insertErr) throw insertErr;

      setNewRawKey(rawKey);
      setKeyName("");
      await fetchKeys();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to generate API key.");
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string) {
    setError(null);
    const supabase = getSupabase();
    if (!supabase) return;

    const { error: revokeErr } = await supabase
      .from("api_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id);

    if (revokeErr) {
      setError(revokeErr.message);
      return;
    }
    await fetchKeys();
  }

  async function copyText(text: string, type: "key" | "mcp") {
    await navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  }

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        vercleft: {
          command: "uvx",
          args: ["--from", MCP_GIT_SOURCE, "vercleft-mcp"],
          env: {
            VERCLEFT_API_KEY: newRawKey ?? "vc_live_YOUR_API_KEY_HERE",
          },
        },
      },
    },
    null,
    2
  );

  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-6 space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-white">API Keys &amp; MCP Setup</h2>
        <p className="text-sm text-zinc-400">
          Generate a personal key to connect Vercleft to Cursor, VS Code Copilot, or Claude.
        </p>
      </div>

      {/* Create Key Form */}
      <form onSubmit={handleGenerateKey} className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={keyName}
          onChange={(e) => setKeyName(e.target.value)}
          placeholder="Key label (e.g. Cursor / VS Code)"
          maxLength={50}
          className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={creating}
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {creating ? "Generating..." : "Generate API Key"}
        </button>
      </form>

      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* One-Time Key Reveal */}
      {newRawKey && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-emerald-300">
              Copy now &mdash; this key will never be shown again
            </span>
            <button
              type="button"
              onClick={() => copyText(newRawKey, "key")}
              className="rounded bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30"
            >
              {copiedType === "key" ? "Copied!" : "Copy Key"}
            </button>
          </div>
          <code className="block break-all rounded bg-zinc-950 p-2.5 text-xs text-emerald-200">
            {newRawKey}
          </code>
        </div>
      )}

      {/* Ready-to-Paste MCP Snippet */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-300">
            Paste into <code className="text-zinc-100">~/.cursor/mcp.json</code> or VS Code{" "}
            <code className="text-zinc-100">~/.copilot/mcp-config.json</code>
          </span>
          <button
            type="button"
            onClick={() => copyText(mcpSnippet, "mcp")}
            className="rounded border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
          >
            {copiedType === "mcp" ? "Copied!" : "Copy mcp.json"}
          </button>
        </div>
        <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-300">
          {mcpSnippet}
        </pre>
        <div className="space-y-1 text-xs text-zinc-500">
          <p>
            No <code className="text-zinc-300">uv</code> installed? Run{" "}
            <code className="text-zinc-300">
              pip install &quot;{MCP_GIT_SOURCE}&quot;
            </code>{" "}
            once and set <code className="text-zinc-300">&quot;command&quot;: &quot;vercleft-mcp&quot;</code> (empty args).
          </p>
          <p>
            Note: First API call after idle may take ~30&ndash;50s on free beta hosting. Keep keys in global config so you never commit secrets to Git.
          </p>
        </div>
      </div>

      {/* Existing Keys List */}
      <div className="space-y-2">
        <h3 className="text-sm font-medium text-zinc-300">Your Keys</h3>
        {loading ? (
          <p className="text-xs text-zinc-500">Loading keys...</p>
        ) : keys.length === 0 ? (
          <p className="text-xs text-zinc-500">No API keys yet. Generate one above to connect MCP.</p>
        ) : (
          <div className="divide-y divide-zinc-800 rounded-lg border border-zinc-800">
            {keys.map((k) => {
              const isRevoked = Boolean(k.revoked_at);
              return (
                <div
                  key={k.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-white">{k.name}</span>
                      <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-xs text-zinc-400">
                        {k.key_prefix}...
                      </code>
                      {isRevoked && (
                        <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-xs text-red-300">
                          Revoked
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500">
                      Created {new Date(k.created_at).toLocaleDateString()}
                      {k.last_used_at
                        ? ` \u00B7 Last used ${new Date(k.last_used_at).toLocaleDateString()}`
                        : " \u00B7 Never used"}
                    </p>
                  </div>
                  {!isRevoked && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(k.id)}
                      className="rounded border border-red-500/40 px-2.5 py-1 text-xs text-red-300 hover:bg-red-950/60"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}