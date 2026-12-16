import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { CatalogCourse } from "../../domain/catalog";

const defaultCatalogPath = fileURLToPath(
  new URL("../../assets/ut-courses.json", import.meta.url),
);
const seasonOrder = ["Spring", "Summer", "Fall"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

// seasons must be known, unique and in Spring, Summer, Fall order. Empty
// means every section in the scraped terms was cancelled
function isSeasonList(value: unknown): boolean {
  if (!isStringArray(value)) return false;
  const indexes = value.map((season) => seasonOrder.indexOf(season));
  return indexes.every(
    (index, i) => index !== -1 && (i === 0 || index > indexes[i - 1]),
  );
}

export function validateCatalog(
  value: unknown,
): asserts value is CatalogCourse[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("Catalog must contain at least one course");
  }

  const ids = new Set<string>();
  value.forEach((course, index) => {
    if (!isRecord(course)) throw new Error(`Course ${index} is not an object`);

    const requiredStrings = [
      "id",
      "fullName",
      "courseName",
      "department",
      "number",
    ] as const;
    if (
      requiredStrings.some(
        (field) => typeof course[field] !== "string" || course[field] === "",
      )
    ) {
      throw new Error(`Course ${index} has an invalid required string field`);
    }
    if (
      course.id !==
        `${course.department}|${course.number}|${course.courseName}` ||
      ids.has(course.id as string)
    ) {
      throw new Error(`Course ${index} has an invalid or duplicate id`);
    }
    ids.add(course.id as string);

    if (
      typeof course.creditHours !== "number" ||
      typeof course.scrapedAt !== "number" ||
      !isStringArray(course.flags) ||
      !isStringArray(course.core) ||
      !isStringArray(course.description) ||
      !Array.isArray(course.instructors) ||
      !course.instructors.every(
        (instructor) =>
          isRecord(instructor) && typeof instructor.fullName === "string",
      )
    ) {
      throw new Error(`Course ${index} has an invalid catalog shape`);
    }

    if (!isSeasonList(course.seasons)) {
      throw new Error(`Course ${index} has invalid seasons`);
    }
  });
}

export async function validateCatalogFile(path = defaultCatalogPath) {
  const catalog: unknown = JSON.parse(await readFile(path, "utf8"));
  validateCatalog(catalog);
  return catalog;
}

if (import.meta.main) {
  const catalog = await validateCatalogFile(process.argv[2]);
  console.log(`Validated ${catalog.length} catalog courses.`);
}
