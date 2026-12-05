import { describe, expect, it } from "vitest";
import { sheetLabels, sheetSpecs } from "./spec-sheet";

describe("spec sheet", () => {
  it("returns the extra specs of a known model and nothing for an unknown one", () => {
    expect(sheetSpecs("OLED65C6PSA.ATM")["ความละเอียด"]).toContain("4K");
    expect(sheetSpecs("NOT-A-MODEL")).toEqual({});
  });

  it("lists each label once, across the models given", () => {
    const labels = sheetLabels(["OLED65C6PSA.ATM", "OLED55C6PSA.ATM", "NOT-A-MODEL"]);
    expect(labels).toContain("ชิปประมวลผล");
    expect(new Set(labels).size).toBe(labels.length);
  });
});
