import { describe, expect, it } from "vitest";
import { isEmailAllowed } from "@/lib/env";

describe("isEmailAllowed", () => {
  it("allows anyone when list is empty", () => expect(isEmailAllowed("a@b.com", "")).toBe(true));
  it("matches case-insensitively", () => expect(isEmailAllowed("Me@Site.com", "me@site.com, x@y.z")).toBe(true));
  it("rejects others and missing email", () => {
    expect(isEmailAllowed("other@site.com", "me@site.com")).toBe(false);
    expect(isEmailAllowed(null, "me@site.com")).toBe(false);
  });
});
