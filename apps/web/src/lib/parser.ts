import { CatalogDiff, Ecosystem, SEED_CATALOG_DIFFS } from "./catalog";

export interface ParsedPackage {
  name: string;
  version: string;
  ecosystem: Ecosystem;
}

export interface ScanResult {
  ecosystem: Ecosystem;
  packages: ParsedPackage[];
  matchedDiffs: Array<{
    diff: CatalogDiff;
    installedVersion: string;
  }>;
  error?: string;
}

function parsePackageJson(raw: string): ParsedPackage[] {
  const parsed = JSON.parse(raw) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };

  const merged = {
    ...(parsed.dependencies ?? {}),
    ...(parsed.devDependencies ?? {}),
  };

  return Object.entries(merged).map(([name, version]) => ({
    name: name.trim().toLowerCase(),
    version: String(version).trim(),
    ecosystem: "npm" as const,
  }));
}

function parseRequirementsTxt(raw: string): ParsedPackage[] {
  const packages: ParsedPackage[] = [];
  const seen = new Set<string>();

  for (const line of raw.split(/\r?\n/)) {
    const cleaned = line.split("#")[0].trim();
    if (!cleaned || cleaned.startsWith("-")) continue;

    // Matches: fastapi[standard]>=0.115.0  OR  google-generativeai==0.8.3
    const match = cleaned.match(/^([a-zA-Z0-9._-]+)(?:\[[^\]]+\])?\s*([=<>!~]+.*)?$/);
    if (!match) continue;

    const name = match[1].toLowerCase().replace(/_/g, "-");
    const version = (match[2] ?? "unpinned").trim();

    if (!seen.has(name)) {
      seen.add(name);
      packages.push({ name, version, ecosystem: "pypi" });
    }
  }

  return packages;
}

export function scanManifest(rawInput: string): ScanResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ecosystem: "npm",
      packages: [],
      matchedDiffs: [],
      error: "Paste your package.json or requirements.txt first.",
    };
  }

  // Auto-detect format: JSON starts with '{' -> package.json, otherwise requirements.txt
  const isJson = trimmed.startsWith("{");
  let packages: ParsedPackage[] = [];
  const ecosystem: Ecosystem = isJson ? "npm" : "pypi";

  try {
    packages = isJson ? parsePackageJson(trimmed) : parseRequirementsTxt(trimmed);
  } catch {
    return {
      ecosystem,
      packages: [],
      matchedDiffs: [],
      error: "Invalid JSON detected. Check your package.json syntax and try again.",
    };
  }

  if (packages.length === 0) {
    return {
      ecosystem,
      packages: [],
      matchedDiffs: [],
      error: "No packages detected. Paste valid dependencies from package.json or requirements.txt.",
    };
  }

  const pkgMap = new Map(packages.map((p) => [p.name, p.version]));

  const matchedDiffs = SEED_CATALOG_DIFFS.filter(
    (diff) => diff.ecosystem === ecosystem && pkgMap.has(diff.package_name.toLowerCase())
  ).map((diff) => ({
    diff,
    installedVersion: pkgMap.get(diff.package_name.toLowerCase()) ?? "unknown",
  }));

  return {
    ecosystem,
    packages,
    matchedDiffs,
  };
}