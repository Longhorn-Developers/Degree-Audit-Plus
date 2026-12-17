import { describe, expect, test } from "bun:test";
import { isOfferedIn } from "@/features/catalog/catalog-course-mappers";

describe("isOfferedIn", () => {
  test("true when the season was offered", () => {
    expect(isOfferedIn(["Spring", "Fall"], "Fall 2027")).toBe(true);
    expect(isOfferedIn(["Summer"], "Summer 2026")).toBe(true);
  });

  test("false when the season was not offered", () => {
    expect(isOfferedIn(["Spring", "Fall"], "Summer 2027")).toBe(false);
    expect(isOfferedIn(["Summer"], "Spring 2027")).toBe(false);
  });

  test("false when no seasons are known", () => {
    expect(isOfferedIn([], "Fall 2027")).toBe(false);
  });
});
