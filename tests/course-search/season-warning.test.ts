import { describe, expect, test } from "bun:test";
import {
  getSeasonWarning,
  isSameCourseCode,
  pickCourseSeasons,
} from "@/features/catalog/catalog-course-mappers";
import { seasonWarningApplies } from "@/features/course-search/use-season-warning";

describe("getSeasonWarning", () => {
  test("no warning when the season was offered", () => {
    expect(getSeasonWarning(["Spring", "Fall"], "Fall 2027")).toBeNull();
  });

  test("names the seasons it was offered in", () => {
    expect(getSeasonWarning(["Spring"], "Summer 2027")).toEqual({
      short: "Offered in Spring only",
      full: "Previously only offered in Spring, may not be offered in Summer 2027.",
    });
    expect(getSeasonWarning(["Spring", "Fall"], "Summer 2027")).toEqual({
      short: "Offered in Spring and Fall only",
      full: "Previously only offered in Spring and Fall, may not be offered in Summer 2027.",
    });
  });

  test("courses with no seasons were only cancelled", () => {
    expect(getSeasonWarning([], "Fall 2027")).toEqual({
      short: "Not offered recently",
      full: "Not offered recently, may not be offered in Fall 2027.",
    });
  });
});

describe("pickCourseSeasons", () => {
  const topics = [
    { courseName: "CLOUD COMPUTING", seasons: ["Spring" as const] },
    { courseName: "QUANTUM COMPUTING-FRI", seasons: ["Fall" as const] },
  ];

  test("uses the course whose name matches", () => {
    expect(pickCourseSeasons(topics, "cloud  computing")).toEqual(["Spring"]);
  });

  test("combines every course with the code when no name matches", () => {
    expect(pickCourseSeasons(topics, "CLOUD COMP")).toEqual(["Spring", "Fall"]);
  });

  test("null when the code isn't in the catalog", () => {
    expect(pickCourseSeasons([], "ANYTHING")).toBeNull();
  });
});

describe("isSameCourseCode", () => {
  const course = { department: "C S", number: "342" };

  test("ignores spacing and case", () => {
    expect(isSameCourseCode(course, "C S 342")).toBe(true);
    expect(isSameCourseCode(course, "C S  342")).toBe(true);
    expect(isSameCourseCode(course, "C\u00a0S 342")).toBe(true);
    expect(isSameCourseCode(course, "cs 342")).toBe(true);
  });

  test("different codes don't match", () => {
    expect(isSameCourseCode(course, "C S 343")).toBe(false);
    expect(isSameCourseCode(course, "M 342")).toBe(false);
  });
});

describe("seasonWarningApplies", () => {
  const planned = { status: "Planned", semester: "Fall 2999" } as const;

  test("applies to upcoming courses the user planned", () => {
    expect(seasonWarningApplies(planned)).toBe(true);
  });

  test("skips courses the student is already registered for", () => {
    expect(seasonWarningApplies({ ...planned, future: true })).toBe(false);
  });

  test("skips past semesters and other statuses", () => {
    expect(seasonWarningApplies({ ...planned, semester: "Fall 2000" })).toBe(
      false,
    );
    expect(seasonWarningApplies({ ...planned, status: "Completed" })).toBe(
      false,
    );
    expect(seasonWarningApplies(undefined)).toBe(false);
  });
});
