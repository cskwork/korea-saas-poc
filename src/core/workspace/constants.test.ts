import { describe, expect, it } from "vitest";
import { formatSampleTime, nextSampleTime, parseSampleTime, startOfSeoulDay } from "./constants";

const at = (iso: string) => Date.parse(iso);

describe("sample time cookie", () => {
  it("round-trips and rejects anything else", () => {
    const time = { at: at("2026-12-25T06:00:00Z"), inDatabase: true };
    expect(parseSampleTime(formatSampleTime(time))).toEqual(time);
    for (const bad of [undefined, "", "abc", "12", "495000.x", "49500000000"]) expect(parseSampleTime(bad)).toBeNull();
  });

  it("starts on the hour, and only a visitor from before may have rows in the database", () => {
    const now = at("2026-12-25T06:41:10Z");
    expect(nextSampleTime(undefined, false, now)).toEqual({ at: at("2026-12-25T06:00:00Z"), inDatabase: false });
    expect(nextSampleTime(undefined, true, now)?.inDatabase).toBe(true);
  });

  it("moves to today on the next Seoul day, not before", () => {
    const evening = formatSampleTime({ at: at("2026-12-25T13:00:00Z"), inDatabase: true });
    expect(nextSampleTime(evening, true, at("2026-12-25T14:59:00Z"))).toBeNull();
    expect(nextSampleTime(evening, true, at("2026-12-25T15:01:00Z"))).toEqual({
      at: at("2026-12-25T15:00:00Z"),
      inDatabase: true,
    });
    expect(startOfSeoulDay(at("2026-12-25T06:41:10Z"))).toBe(at("2026-12-24T15:00:00Z"));
  });
});
