import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));

const { aiProvider } = await import("@/lib/ai/client");
const { cleanSchema, toGeminiTools } = await import("@/lib/ai/gemini");

describe("aiProvider", () => {
  afterEach(() => vi.unstubAllEnvs());
  const set = (env: Record<string, string>) => {
    for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "GEMINI_API_KEY", "AI_PROVIDER"]) vi.stubEnv(k, env[k] ?? "");
  };
  it("is null with no keys", () => { set({}); expect(aiProvider()).toBeNull(); });
  it("uses Gemini when only its key is set", () => { set({ GEMINI_API_KEY: "g" }); expect(aiProvider()).toBe("gemini"); });
  it("prefers Anthropic when both are set", () => { set({ GEMINI_API_KEY: "g", ANTHROPIC_API_KEY: "a" }); expect(aiProvider()).toBe("anthropic"); });
  it("honours AI_PROVIDER", () => { set({ GEMINI_API_KEY: "g", ANTHROPIC_API_KEY: "a", AI_PROVIDER: "gemini" }); expect(aiProvider()).toBe("gemini"); });
  it("is null when the forced provider has no key", () => { set({ ANTHROPIC_API_KEY: "a", AI_PROVIDER: "gemini" }); expect(aiProvider()).toBeNull(); });
});

describe("Gemini schema helpers", () => {
  it("strips keywords Gemini rejects, recursively", () => {
    const out = cleanSchema({ type: "object", additionalProperties: false, properties: { a: { type: "object", additionalProperties: false } } });
    expect(JSON.stringify(out)).not.toContain("additionalProperties");
  });
  it("converts tools to function format", () => {
    const [t] = toGeminiTools([{ name: "x", description: "d", input_schema: { type: "object", properties: {}, additionalProperties: false } }]);
    expect(t).toEqual({ type: "function", function: { name: "x", description: "d", parameters: { type: "object", properties: {} } } });
  });
  it("produces a JSON schema for zod output schemas", () => {
    const s = cleanSchema(z.toJSONSchema(z.object({ n: z.number().nullable() }), { target: "openapi-3.0" }));
    expect(JSON.stringify(s)).toContain('"n"');
  });
});
