import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "../../../..");
const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")) as {
  exports: Record<string, string>;
};

/** Entries that client components may import. */
const CLIENT_SAFE = ["./company-mark", "./engagement-brief", "./free-email-domains", "./schemas"];
/** Bare packages a client-safe entry may reach. Kit only through these subpaths. */
const ALLOWED_BARE = new Set(["zod", "@intgetion/kit/tz"]);

const SPECIFIER = /(?:import|export)\s[^"']*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

function resolveFile(base: string): string {
  for (const candidate of [base, `${base}.ts`, `${base}/index.ts`]) {
    if (existsSync(candidate) && candidate.endsWith(".ts")) return candidate;
  }
  throw new Error(`cannot resolve ${base}`);
}

function resolveKitSubpath(spec: string): string {
  const kitDir = resolve(ROOT, "node_modules/@intgetion/kit");
  const kitPkg = JSON.parse(readFileSync(resolve(kitDir, "package.json"), "utf8")) as {
    exports: Record<string, string>;
  };
  const target = kitPkg.exports[`.${spec.slice("@intgetion/kit".length)}`];
  if (!target) throw new Error(`kit has no export for ${spec}`);
  return resolve(kitDir, target);
}

/** Bare specifiers reachable from `entry`, following relative and allowed kit imports. */
function reachableBare(entry: string): Set<string> {
  const seen = new Set<string>();
  const bare = new Set<string>();
  const queue = [entry];
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(SPECIFIER)) {
      const spec = (match[1] ?? match[2])!;
      if (spec.startsWith(".")) {
        if (spec.endsWith(".json")) bare.add(`json:${spec}`);
        else queue.push(resolveFile(resolve(dirname(file), spec)));
      } else {
        bare.add(spec);
        if (spec.startsWith("@intgetion/kit/")) queue.push(resolveKitSubpath(spec));
      }
    }
  }
  return bare;
}

describe("client-safe package entries", () => {
  it.each(CLIENT_SAFE)("%s reaches no server-only module", (name) => {
    const target = pkg.exports[name];
    expect(target).toBeDefined();
    const bare = [...reachableBare(resolve(ROOT, target!))];
    expect(bare.filter((spec) => !ALLOWED_BARE.has(spec))).toEqual([]);
  });

  it("./db exports only the five owned tables (no enums)", async () => {
    const mod = await import(resolve(ROOT, pkg.exports["./db"]!));
    expect(Object.keys(mod).sort()).toEqual([
      "companies",
      "companyMembers",
      "companyVerifications",
      "employerProfiles",
      "engagementBriefs",
    ]);
  });
});
