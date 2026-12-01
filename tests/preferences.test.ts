import { expect, it } from "vitest";
import { parsePreferences } from "../src/lib/preferences";
import { translator } from "../src/lib/messages";
import { buildRepairShareMessage } from "../src/lib/share-message";

it("falls back for unknown theme and locale values", () => {
  expect(parsePreferences("invalid", "fr")).toEqual({ theme: "system", locale: "en" });
  expect(parsePreferences("dark", "km")).toEqual({ theme: "dark", locale: "km" });
});

it("localizes the tracking share text and preserves the private link verbatim", () => {
  const link = "https://example.test/track/repair#sample";
  const english = buildRepairShareMessage("en", link);
  const khmer = buildRepairShareMessage("km", link);
  expect(english).toBe("You can check your repair here:\n" + link);
  expect(khmer).toMatch(/[\u1780-\u17FF]/);
  expect(khmer.endsWith(link)).toBe(true);
  expect(translator("km")("Staff sign in")).not.toBe("Staff sign in");
});
