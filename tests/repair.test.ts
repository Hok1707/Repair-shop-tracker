import { describe, expect, it } from "vitest";
import {
  canTransition, decodeCursor, encodeCursor, followUpState, parseMinorAmount, parseDeadline, shopLocalInstant,
} from "../src/lib/repair";

describe("repair rules", () => {
  it("requires approval to enter repair or mark a job ready", () => {
    expect(canTransition("received", "in_repair", false)).toBe(false);
    expect(canTransition("received", "in_repair", true)).toBe(true);
    expect(canTransition("in_repair", "ready", false)).toBe(false);
    expect(canTransition("ready", "collected", true)).toBe(true);
    expect(canTransition("collected", "received", true)).toBe(false);
  });
  it("converts amounts to integer minor units without rounding mistakes", () => {
    expect(parseMinorAmount("10.05", "USD")).toBe(1005);
    expect(parseMinorAmount("16000", "KHR")).toBe(1600000);
    expect(parseMinorAmount("1.50", "KHR")).toBeNull();
    expect(parseMinorAmount("12.000", "USD")).toBeNull();
    expect(parseMinorAmount("  ", "USD")).toBeNull();
  });
  it("classifies deadlines using the shop's calendar and an inclusive boundary", () => {
    const now = new Date("2026-11-30T16:55:00Z");
    expect(followUpState("2026-11-30T16:55:00Z", now, "Asia/Phnom_Penh")).toBe("due_today");
    expect(followUpState("2026-11-30T16:54:59Z", now, "Asia/Phnom_Penh")).toBe("overdue");
    expect(followUpState("2026-11-30T17:00:00Z", now, "Asia/Phnom_Penh")).toBeNull();
  });
  it("converts shop-local input through time-zone transitions", () => {
    expect(shopLocalInstant("2026-11-30T20:00", "Asia/Phnom_Penh")).toBe("2026-11-30T13:00:00.000Z");
    expect(shopLocalInstant("2026-03-08T02:30", "America/New_York")).toBeNull();
    expect(shopLocalInstant("2026-11-01T01:30", "America/New_York")).toBe("2026-11-01T05:30:00.000Z");
  });
  it("retains full database timestamp precision in list cursors", () => {
    const cursor = { at: "2026-11-30T10:15:00.123456+00:00", id: "3a010629-2a20-4d3e-8fb8-5deb1211c5ec" };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
    expect(decodeCursor("invalid")).toBeNull();
  });
  it("rejects deadlines with a missing offset or invalid calendar date", () => {
    expect(parseDeadline("2026-11-30T20:00:00+07:00")).toBe("2026-11-30T13:00:00.000Z");
    expect(parseDeadline("2026-11-30T20:00")).toBeNull();
    expect(parseDeadline("2026-11-31T20:00:00+07:00")).toBeNull();
  });
});
