import { describe, expect, test } from "bun:test";
import type { ScrapedCatalogCourse } from "../../domain/catalog";
import {
  mergeCatalogTerms,
  termWindow,
} from "../../scripts/catalog/merge-catalog";
import { catalogCourseToPlannedCourse } from "../../features/catalog/catalog-course-mappers";
import { validateCatalog } from "../../scripts/catalog/validate-catalog";

let nextUniqueId = 10000;

function section(
  overrides: Partial<ScrapedCatalogCourse> = {},
): ScrapedCatalogCourse {
  const department = overrides.department ?? "C S";
  const number = overrides.number ?? "314";
  const courseName = overrides.courseName ?? "DATA STRUCTURES";
  return {
    uniqueId: nextUniqueId++,
    fullName: `${department} ${number} ${courseName}`,
    courseName,
    department,
    number,
    creditHours: 3,
    status: "OPEN",
    isReserved: false,
    instructionMode: "In Person",
    instructors: [],
    schedule: [],
    flags: [],
    core: [],
    url: "",
    description: [],
    scrapedAt: 1,
    ...overrides,
  };
}

describe("term window", () => {
  test("returns the newest term and the two before it", () => {
    expect(termWindow("20272")).toEqual(["20272", "20269", "20266"]);
    expect(termWindow("20276")).toEqual(["20276", "20272", "20269"]);
    expect(termWindow("20269")).toEqual(["20269", "20266", "20262"]);
  });

  test("rejects codes that aren't UT terms", () => {
    expect(() => termWindow("20271")).toThrow("Invalid term code");
    expect(() => termWindow("2027")).toThrow("Invalid term code");
  });
});

describe("merge catalog terms", () => {
  test("matches summer sections to the same course in other terms", () => {
    const catalog = mergeCatalogTerms([
      { term: "20272", courses: [section()] },
      {
        term: "20266",
        courses: [
          section({
            number: "f314",
            courseName: "DATA STRUCTURES (First term)",
          }),
          section({
            number: "w314",
            courseName: "DATA STRUCTURES-WB (Whole term)",
          }),
          section({
            number: "n439",
            courseName: "PRINCIPLES OF COMPUTER SYSTEMS (Nine week term)",
          }),
        ],
      },
    ]);

    expect(
      catalog.map(({ id, fullName, number, seasons }) => ({
        id,
        fullName,
        number,
        seasons,
      })),
    ).toEqual([
      {
        id: "C S|314|DATA STRUCTURES",
        fullName: "C S 314 DATA STRUCTURES",
        number: "314",
        seasons: ["Spring", "Summer"],
      },
      {
        id: "C S|439|PRINCIPLES OF COMPUTER SYSTEMS",
        fullName: "C S 439 PRINCIPLES OF COMPUTER SYSTEMS",
        number: "439",
        seasons: ["Summer"],
      },
    ]);
  });

  test("matches web-based sections to the in-person course", () => {
    const catalog = mergeCatalogTerms([
      { term: "20272", courses: [section()] },
      {
        term: "20269",
        courses: [section({ courseName: "DATA STRUCTURES-WB" })],
      },
    ]);

    expect(catalog.map(({ id, seasons }) => ({ id, seasons }))).toEqual([
      { id: "C S|314|DATA STRUCTURES", seasons: ["Spring", "Fall"] },
    ]);
  });

  test("joins the same course across terms into one record", () => {
    const catalog = mergeCatalogTerms([
      {
        term: "20269",
        courses: [
          section({
            instructors: [{ fullName: "SMITH, A" }],
            flags: ["Quantitative Reasoning"],
            scrapedAt: 5,
          }),
        ],
      },
      {
        term: "20272",
        courses: [
          section({
            instructors: [{ fullName: "SMITH, A" }, { fullName: "LEE, B" }],
            flags: ["Quantitative Reasoning", "Writing"],
            description: ["Newest description."],
            scrapedAt: 9,
          }),
          section({ instructors: [{ fullName: "LEE, B" }] }),
        ],
      },
    ]);

    validateCatalog(catalog);
    expect(catalog).toHaveLength(1);
    expect(catalog[0]).toMatchObject({
      id: "C S|314|DATA STRUCTURES",
      seasons: ["Spring", "Fall"],
      instructors: [{ fullName: "SMITH, A" }, { fullName: "LEE, B" }],
      flags: ["Quantitative Reasoning", "Writing"],
      description: ["Newest description."],
      scrapedAt: 9,
    });
    expect(catalog[0]).not.toHaveProperty("uniqueId");
    expect(catalog[0]).not.toHaveProperty("schedule");
  });

  test("keeps a different name under the same code as its own record", () => {
    const catalog = mergeCatalogTerms([
      {
        term: "20272",
        courses: [
          section({ number: "378", courseName: "COMPUTER VISION" }),
          section({ number: "378", courseName: "AUTONOMOUS DRIVING" }),
        ],
      },
    ]);

    expect(catalog.map((course) => course.id)).toEqual([
      "C S|378|AUTONOMOUS DRIVING",
      "C S|378|COMPUTER VISION",
    ]);
  });

  test("matches names regardless of case and spacing, using the newest spelling", () => {
    const catalog = mergeCatalogTerms([
      {
        term: "20269",
        courses: [section({ courseName: "Data  structures " })],
      },
      { term: "20272", courses: [section({ courseName: "DATA STRUCTURES" })] },
    ]);

    expect(catalog).toHaveLength(1);
    expect(catalog[0].courseName).toBe("DATA STRUCTURES");
  });

  test("orders seasons Spring, Summer, Fall without repeats", () => {
    const catalog = mergeCatalogTerms([
      { term: "20269", courses: [section(), section()] },
      { term: "20266", courses: [section()] },
      { term: "20272", courses: [section()] },
      { term: "20262", courses: [section()] },
    ]);

    expect(catalog[0].seasons).toEqual(["Spring", "Summer", "Fall"]);
  });

  test("takes the newest non-empty description", () => {
    const catalog = mergeCatalogTerms([
      { term: "20266", courses: [section({ description: ["Old."] })] },
      { term: "20269", courses: [section({ description: ["Newer."] })] },
      { term: "20272", courses: [section({ description: [] })] },
    ]);

    expect(catalog[0].description).toEqual(["Newer."]);
  });

  test("leaves cancelled sections out of seasons but keeps cancelled-only courses", () => {
    const catalog = mergeCatalogTerms([
      {
        term: "20272",
        courses: [
          section({ status: "CANCELLED" }),
          section({ number: "429", courseName: "COMPUTER ORGANIZATION" }),
        ],
      },
      { term: "20269", courses: [section()] },
      {
        term: "20266",
        courses: [
          section({
            number: "429",
            courseName: "COMPUTER ORGANIZATION",
            status: "CANCELLED",
          }),
          section({
            number: "439",
            courseName: "PRINCIPLES OF COMPUTER SYSTEMS",
            status: "CANCELLED",
          }),
        ],
      },
    ]);

    expect(catalog.map(({ id, seasons }) => ({ id, seasons }))).toEqual([
      { id: "C S|314|DATA STRUCTURES", seasons: ["Fall"] },
      { id: "C S|429|COMPUTER ORGANIZATION", seasons: ["Spring"] },
      { id: "C S|439|PRINCIPLES OF COMPUTER SYSTEMS", seasons: [] },
    ]);
  });

  test("sorts by department, number and name", () => {
    const catalog = mergeCatalogTerms([
      {
        term: "20272",
        courses: [
          section({ department: "M", number: "408C" }),
          section({ number: "314H" }),
          section({ number: "105A" }),
          section({ number: "314" }),
        ],
      },
    ]);

    expect(catalog.map((course) => course.id)).toEqual([
      "C S|105A|DATA STRUCTURES",
      "C S|314|DATA STRUCTURES",
      "C S|314H|DATA STRUCTURES",
      "M|408C|DATA STRUCTURES",
    ]);
  });
});

describe("credit hours", () => {
  test.each([
    ["w204", "204", 2],
    ["f422C", "422C", 4],
    ["s804", "804", 8],
    ["n110A", "110A", 0.5],
    ["w679HB", "679HB", 3],
    ["f316X", "316X", 1],
    ["068", "068", 0],
    ["001F", "001F", 0],
    ["w001A", "001A", 0],
  ])("derives hours for %s from the cleaned number", (raw, number, hours) => {
    const catalog = mergeCatalogTerms([
      { term: "20266", courses: [section({ number: raw, creditHours: 99 })] },
    ]);

    expect(catalog[0]).toMatchObject({ number, creditHours: hours });
  });

  test("accepts zero-hour courses", () => {
    const catalog = mergeCatalogTerms([
      { term: "20272", courses: [section({ number: "068" })] },
    ]);

    expect(() => validateCatalog(catalog)).not.toThrow();
    expect(catalogCourseToPlannedCourse(catalog[0]).hours).toBe(0);
  });
});

describe("validate catalog", () => {
  const valid = () =>
    mergeCatalogTerms([{ term: "20272", courses: [section()] }]);

  test("accepts a merged catalog", () => {
    expect(() => validateCatalog(valid())).not.toThrow();
  });

  test("rejects duplicate ids", () => {
    const [course] = valid();
    expect(() => validateCatalog([course, { ...course }])).toThrow(
      "duplicate id",
    );
  });

  test("accepts empty seasons for cancelled-only courses", () => {
    const [course] = valid();
    expect(() => validateCatalog([{ ...course, seasons: [] }])).not.toThrow();
  });

  test("rejects unknown, repeated or unordered seasons", () => {
    for (const seasons of [["Winter"], ["Fall", "Fall"], ["Fall", "Spring"]]) {
      const [course] = valid();
      expect(() => validateCatalog([{ ...course, seasons }])).toThrow(
        "invalid seasons",
      );
    }
  });
});
