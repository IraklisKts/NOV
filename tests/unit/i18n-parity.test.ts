import { describe, expect, it } from "vitest";
import el from "../../messages/el.json";
import en from "../../messages/en.json";
import male from "../../messages/el.male.json";
import { mergeMessages, needsMaleOverlay } from "@/i18n/messages";

function keys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object" ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe("message catalogues", () => {
  it("Greek and English define exactly the same keys", () => {
    const a = keys(el).sort();
    const b = keys(en).sort();
    expect(a.filter((k) => !b.includes(k))).toEqual([]);
    expect(b.filter((k) => !a.includes(k))).toEqual([]);
  });

  it("has no empty strings", () => {
    const empty = (m: Record<string, unknown>) =>
      keys(m).filter((k) => k.split(".").reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], m) === "");
    expect(empty(el)).toEqual([]);
    expect(empty(en)).toEqual([]);
  });
});

describe("masculine Greek overlay", () => {
  it("only overrides keys that exist in el.json", () => {
    const base = keys(el);
    expect(keys(male).filter((k) => !base.includes(k))).toEqual([]);
  });

  it("merges over the base and applies to men's and mixed teams only", () => {
    const merged = mergeMessages(el, male) as typeof el;
    expect(merged.nav.athletes).toBe("Αθλητές");
    expect(merged.nav.dashboard).toBe(el.nav.dashboard);
    expect(needsMaleOverlay("el", "male")).toBe(true);
    expect(needsMaleOverlay("el", "mixed")).toBe(true);
    expect(needsMaleOverlay("el", "female")).toBe(false);
    expect(needsMaleOverlay("en", "male")).toBe(false);
  });
});
