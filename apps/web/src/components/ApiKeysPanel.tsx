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

type EditorTab = "cursor" | "vscode" | "claude";

const MCP_GIT_SOURCE =
  "git+https://github.com/nishanthpcs25-912/vercleft.git#subdirectory=mcp-server";

const TEST_PROMPT =
  "Use Vercleft to check my API health and fetch my tracked stack radar.";

const EDITOR_META: Record<
  EditorTab,
  { label: string; whereToPaste: string; fileHint: string }
> = {
  cursor: {
    label: "Cursor",
    whereToPaste:
      "Open Cursor Settings -> Tools & MCP -> New MCP Server (or edit ~/.cursor/mcp.json)",
    fileHint: "~/.cursor/mcp.json",
  },
  vscode: {
    label: "VS Code",
    whereToPaste:
      "Press Ctrl+Shift+P (Cmd+Shift+P on Mac) -> run 'MCP: Open User Configuration'",
    fileHint: "mcp.json (VS Code User)",
  },
  claude: {
    label: "Claude Desktop",
    whereToPaste:
      "Open Claude Settings -> Developer -> Edit Config",
    fileHint: "claude_desktop_config.json",
  },
};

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

function buildMcpSnippet(editor: EditorTab, apiKey: string): string {
  const baseServer = {
    command: "uvx",
    args: ["--from", MCP_GIT_SOURCE, "vercleft-mcp"],
    env: {
      VERCLEFT_API_KEY: apiKey,
    },
  };

  if (editor === "vscode") {
    return JSON.stringify(
      {
        servers: {
          vercleft: {
            type: "stdio",
            ...baseServer,
          },
        },
      },
      null,
      2
    );
  }

  return JSON.stringify(
    {
      mcpServers: {
        vercleft: baseServer,
      },
    },
    null,
    2
  );
}

export default function ApiKeysPanel({ userId }: { userId: string }) {
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [keyName, setKeyName] = useState("Cursor / VS Code");
  const [editorTab, setEditorTab] = useState<EditorTab>("cursor");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<"key" | "mcp" | "prompt" | null>(
    null
  );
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
      setError(
        err instanceof Error ? err.message : "Failed to generate API key."
      );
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

  async function copyText(text: string, type: "key" | "mcp" | "prompt") {
    await navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  }

  const activeKeyForSnippet = newRawKey ?? "vc_live_YOUR_API_KEY_HERE";
  const mcpSnippet = buildMcpSnippet(editorTab, activeKeyForSnippet);
  const currentEditor = EDITOR_META[editorTab];

  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-6 space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-white">
          Connect Your AI Editor (3-Step MCP Setup)
        </h2>
        <p className="text-sm text-zinc-400">
          Give Cursor, VS Code Copilot, or Claude live access to your tracked stack radar.
        </p>
      </div>

      {/* STEP 1: Generate API Key */}
      <div className="space-y-3 rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
            1
          </span>
          <h3 className="text-sm font-semibold text-zinc-100">
            Generate your personal API key
          </h3>
        </div>

        <form onSubmit={handleGenerateKey} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            placeholder="Key label (e.g. Cursor Laptop)"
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
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-emerald-300">
                Copy now &mdash; auto-filled into Step 2 below (never shown again)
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
      </div>

      {/* STEP 2: Pick Editor & Copy Config */}
      <div className="space-y-3 rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
              2
            </span>
            <h3 className="text-sm font-semibold text-zinc-100">
              Paste config into your editor
            </h3>
          </div>

          {/* Editor Tabs */}
          <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
            {(["cursor", "vscode", "claude"] as EditorTab[]).map((tab) => {
              const active = editorTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setEditorTab(tab)}
                  className={`rounded-md px-3 py-1 font-medium transition ${
                    active
                      ? "bg-emerald-500 text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {EDITOR_META[tab].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
          <span>
            {currentEditor.whereToPaste}{" "}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-200">
              {currentEditor.fileHint}
            </code>
          </span>
          <button
            type="button"
            onClick={() => copyText(mcpSnippet, "mcp")}
            className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:border-emerald-500/60 hover:text-white"
          >
            {copiedType === "mcp" ? "Copied!" : `Copy ${currentEditor.label} JSON`}
          </button>
        </div>

        <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-300">
          {mcpSnippet}
        </pre>

        <p className="text-xs text-zinc-500">
          No <code className="text-zinc-300">uv</code> installed? Run{" "}
          <code className="text-zinc-300">pip install &quot;{MCP_GIT_SOURCE}&quot;</code> once,
          then change <code className="text-zinc-300">&quot;command&quot;</code> to{" "}
          <code className="text-zinc-300">&quot;vercleft-mcp&quot;</code> with empty{" "}
          <code className="text-zinc-300">&quot;args&quot;: []</code>.
        </p>
      </div>

      {/* STEP 3: Test Prompt */}
      <div className="space-y-3 rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
              3
            </span>
            <h3 className="text-sm font-semibold text-zinc-100">
              Verify in Agent Mode (no manual verify needed)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => copyText(TEST_PROMPT, "prompt")}
            className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:border-emerald-500/60 hover:text-white"
          >
            {copiedType === "prompt" ? "Copied!" : "Copy Test Prompt"}
          </button>
        </div>

        <div className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs text-emerald-200">
          &ldquo;{TEST_PROMPT}&rdquo;
        </div>

        <p className="text-xs text-zinc-500">
          First request after idle may take ~30&ndash;50s on free beta hosting. Once it replies,
          refreshing this page switches your key below from <em>Never used</em> to{" "}
          <em>Last used</em>.
        </p>
      </div>

      {/* Existing Keys List */}
      <div className="space-y-2">
        <h3 className="text-sm font-medium text-zinc-300">Your Keys</h3>
        {loading ? (
          <p className="text-xs text-zinc-500">Loading keys...</p>
        ) : keys.length === 0 ? (
          <p className="text-xs text-zinc-500">
            No API keys yet. Generate one in Step 1 above to connect MCP.
          </p>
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