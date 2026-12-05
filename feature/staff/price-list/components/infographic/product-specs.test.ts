import { describe, expect, it } from "vitest";
import { productSpecs, specLabelFor } from "./product-specs";

describe("productSpecs", () => {
  it("fridge: type, capacity, dimensions", () => {
    expect(
      productSpecs({
        category: "ตู้เย็น",
        model: "GC-X257CMEW.ATEPLMT",
        details: [
          "(Side by Side) (InstaView)",
          "SIZE : 22.4 คิว/ 635 ลิตร",
          "ขนาดผลิตภัณฑ์",
          "(กว้างxสูงxลึก, มม.)",
          "913 x 1790 x 734",
          "Subscription",
        ],
      }),
    ).toEqual({
      ประเภท: "Side by Side InstaView",
      "ขนาด / ความจุ": "22.4 คิว/ 635 ลิตร",
      "ขนาดตัวเครื่อง (มม.)": "913 × 1790 × 734 มม.",
    });
  });
  it("air conditioner: BTU, energy, indoor size", () => {
    const specs = productSpecs({
      category: "เครื่องปรับอากาศ RAC",
      model: "ART13A.SR1",
      details: [
        "ขนาดตัวเครื่องภายในอาคาร",
        "(กว้างxสูงxลึก(มม.)",
        "895x307x235",
        "ขนาดตัวเครื่องภายนอกอาคาร",
        "770x545x288",
        "ประหยัดไฟเบอร์ 5 ★★★★★",
        "11,942 Btu",
        "11.942 Btu",
        "LG ARTCOOL AI",
      ],
    });
    expect(specs["ขนาด / ความจุ"]).toBe("11,942 BTU");
    expect(specs["ประหยัดไฟ"]).toBe("ประหยัดไฟเบอร์ 5 ★★★★★");
    expect(specs["ขนาดตัวเครื่อง (มม.)"]).toBe("895 × 307 × 235 มม.");
    expect(specs["ประเภท"]).toBe("LG ARTCOOL AI");
  });
  it("washer and TV", () => {
    expect(
      productSpecs({
        category: "Wash Tower",
        model: "WT2520NHEG.ABGPETH",
        details: ["ซัก 25 กก./ อบ 20 กก.", "700 x 1890 x 830"],
      })["ขนาด / ความจุ"],
    ).toBe("ซัก 25 กก./ อบ 20 กก.");
    expect(
      productSpecs({ category: "เครื่องซักผ้า", model: "X", details: ["SIZE : 23KG"] })["ขนาด / ความจุ"],
    ).toBe("23 กก.");
    expect(
      productSpecs({ category: "โทรทัศน์", model: "OLED83C6PSA.ATM", details: [] })["ขนาด / ความจุ"],
    ).toBe("83 นิ้ว");
  });
  it("names the size row the way each product is described", () => {
    expect(specLabelFor("ขนาด / ความจุ", "โทรทัศน์")).toBe("ขนาดจอ");
    expect(specLabelFor("ขนาด / ความจุ", "เครื่องปรับอากาศ RAC")).toBe("ขนาด BTU");
    expect(specLabelFor("ขนาด / ความจุ", "ตู้เย็น")).toBe("ความจุ");
    expect(specLabelFor("ขนาด / ความจุ", "Wash Tower")).toBe("ความจุซัก / อบ");
    expect(specLabelFor("ขนาด / ความจุ", "เครื่องฟอกอากาศ")).toBe("พื้นที่ใช้งาน");
    expect(specLabelFor("ขนาดตัวเครื่อง (มม.)", "เครื่องปรับอากาศ SAC")).toBe("ขนาดเครื่องภายใน");
  });
});
