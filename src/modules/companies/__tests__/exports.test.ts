import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

describe("package exports", () => {
  it("exposes ./schemas with the public input schemas", async () => {
    const pkg = JSON.parse(
      readFileSync(resolve(__dirname, "../../../../package.json"), "utf8"),
    ) as { exports: Record<string, string> };
    const target = pkg.exports["./schemas"];
    expect(target).toBeDefined();
    const mod = await import(
      pathToFileURL(resolve(__dirname, "../../../../", target!)).href
    );
    expect(mod.createCompanyInput).toBeDefined();
    expect(mod.patchCompanyInput).toBeDefined();
    expect(mod.requestVerificationInput).toBeDefined();
    expect(mod.confirmVerificationInput).toBeDefined();
  });
});
