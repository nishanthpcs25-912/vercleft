export type Ecosystem = "npm" | "pypi" | "api";

// 🔧 Align these with 001_initial_schema.sql if any column name differs
export const DB_COLS = {
  stackSourceFk: "source_id",
  diffSourceFk: "source_id",
  oldField: "old_behavior",
  newField: "new_behavior",
} as const;

export interface ProfileRow {
  id: string;
  email?: string | null;
  plan?: string | null;
}

export interface CatalogSource {
  id: string;
  slug: string;
  display_name: string;
  ecosystem: Ecosystem | string;
  package_name?: string | null;
  source_url?: string | null;
}

export interface CatalogDiff {
  id: string;
  source_id?: string;
  catalog_source_id?: string;
  title?: string | null;
  summary?: string | null;
  category?: string | null;
  severity?: string | null;
  version_tag?: string | null;
  old_behavior?: string | null;
  new_behavior?: string | null;
  source_url?: string | null;
  detected_at?: string | null;
  created_at?: string | null;
  [key: string]: unknown;
}

/**
 * Pure parser for package.json and requirements.txt.
 * Returns lowercased dependency names to match against catalog_sources.
 */
export function extractDependencyNames(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // 1. Try package.json
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const deps = [
        ...Object.keys(parsed.dependencies ?? {}),
        ...Object.keys(parsed.devDependencies ?? {}),
      ];
      return Array.from(new Set(deps.map((d) => d.toLowerCase().trim())));
    } catch {
      return [];
    }
  }

  // 2. Fallback: requirements.txt (strips ==, >=, ~=, comments, extras)
  const lines = trimmed.split(/\r?\n/);
  const names = lines
    .map((line) => line.split("#")[0].trim())
    .filter(Boolean)
    .map((line) => line.split(/[=<>!~;[\s]/)[0].toLowerCase().trim())
    .filter(Boolean);

  return Array.from(new Set(names));
}