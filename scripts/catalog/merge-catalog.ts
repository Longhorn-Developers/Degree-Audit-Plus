import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { CatalogCourse, ScrapedCatalogCourse } from "../../domain/catalog";
import type { SemesterSeason } from "../../domain/course";
import { validateCatalog } from "./validate-catalog";

export const catalogPath = fileURLToPath(
  new URL("../../assets/ut-courses.json", import.meta.url),
);
export const rawCatalogDirectory = fileURLToPath(
  new URL("./raw", import.meta.url),
);

const SEASON_ORDER: SemesterSeason[] = ["Spring", "Summer", "Fall"];
const TERM_SEASONS: Record<string, SemesterSeason> = {
  "2": "Spring",
  "6": "Summer",
  "9": "Fall",
};

export function termSeason(term: string): SemesterSeason {
  const season = /^\d{4}[269]$/.test(term) ? TERM_SEASONS[term[4]] : undefined;
  if (!season) throw new Error(`Invalid term code: ${term}`);
  return season;
}

// The newest term and the two before it, newest first:
// 20272 -> 20272, 20269, 20266
export function termWindow(newestTerm: string, count = 3): string[] {
  termSeason(newestTerm);
  const terms = [newestTerm];
  while (terms.length < count) {
    const last = terms.at(-1)!;
    const year = Number(last.slice(0, 4));
    const digit = last[4];
    terms.push(
      digit === "2" ? `${year - 1}9` : digit === "6" ? `${year}2` : `${year}6`,
    );
  }
  return terms;
}

export function rawTermPath(term: string, directory = rawCatalogDirectory) {
  return join(directory, `${term}.json`);
}

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

// Summer numbers start with the session: f (first term), s (second),
// w (whole) or n (nine week), so "f312" is the same course as "312"
export function cleanCourseNumber(number: string) {
  return clean(number).replace(/^[fsnw](?=\d)/, "");
}

// Drops the summer session, as in "(First term)", and "-WB", which marks a
// web-based section, so these match the same course in other terms
export function cleanCourseName(courseName: string) {
  return clean(courseName)
    .replace(/\s*\([^)]*\bterm\)$/i, "")
    .replace(/\s*-WB$/, "");
}

// Sections of the same course share this key across terms
export function catalogCourseKey(course: {
  department: string;
  number: string;
  courseName: string;
}) {
  return [
    clean(course.department),
    cleanCourseNumber(course.number),
    cleanCourseName(course.courseName),
  ]
    .map((part) => part.toUpperCase())
    .join("|");
}

function pushUnique(target: string[], items: string[]) {
  for (const item of items) if (!target.includes(item)) target.push(item);
}

const collator = new Intl.Collator("en", { numeric: true });

// Merges one or more scraped terms into one record per course. Cancelled
// sections don't count toward seasons, so a course that was only ever
// cancelled is kept with no seasons and stays searchable
export function mergeCatalogTerms(
  terms: { term: string; courses: ScrapedCatalogCourse[] }[],
): CatalogCourse[] {
  const newestFirst = [...terms].sort((a, b) => b.term.localeCompare(a.term));
  const merged = new Map<string, CatalogCourse>();

  for (const { term, courses } of newestFirst) {
    const season = termSeason(term);
    for (const section of courses) {
      const key = catalogCourseKey(section);
      let course = merged.get(key);
      if (!course) {
        const department = clean(section.department);
        const number = cleanCourseNumber(section.number);
        const courseName = cleanCourseName(section.courseName);
        course = {
          id: `${department}|${number}|${courseName}`,
          fullName: `${department} ${number} ${courseName}`,
          courseName,
          department,
          number,
          creditHours: section.creditHours,
          instructors: [],
          flags: [],
          core: [],
          description: [],
          seasons: [],
          scrapedAt: section.scrapedAt,
        };
        merged.set(key, course);
      }

      // terms are walked newest first, so the first value found wins
      if (!Number.isFinite(course.creditHours)) {
        course.creditHours = section.creditHours;
      }
      if (course.description.length === 0 && section.description.length > 0) {
        course.description = section.description;
      }
      for (const instructor of section.instructors) {
        if (
          !course.instructors.some(
            (existing) => existing.fullName === instructor.fullName,
          )
        ) {
          course.instructors.push(instructor);
        }
      }
      pushUnique(course.flags, section.flags);
      pushUnique(course.core, section.core);
      if (section.status !== "CANCELLED" && !course.seasons.includes(season)) {
        course.seasons.push(season);
      }
      course.scrapedAt = Math.max(course.scrapedAt, section.scrapedAt);
    }
  }

  const catalog = [...merged.values()];
  for (const course of catalog) {
    course.seasons.sort(
      (a, b) => SEASON_ORDER.indexOf(a) - SEASON_ORDER.indexOf(b),
    );
  }
  return catalog.sort(
    (a, b) =>
      collator.compare(a.department, b.department) ||
      collator.compare(a.number, b.number) ||
      collator.compare(a.courseName, b.courseName) ||
      a.id.localeCompare(b.id),
  );
}

export async function writeJsonAtomically(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true });
  const temporaryPath = `${path}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`);
  await rename(temporaryPath, path);
}

// Reads the raw files for the given terms, merges them, validates the result
// and writes it to outputPath
export async function mergeCatalogFiles(options: {
  terms: string[];
  rawDirectory?: string;
  outputPath?: string;
}): Promise<CatalogCourse[]> {
  const terms = await Promise.all(
    options.terms.map(async (term) => {
      const path = rawTermPath(term, options.rawDirectory);
      let text: string;
      try {
        text = await readFile(path, "utf8");
      } catch {
        throw new Error(
          `Missing raw catalog for ${term} at ${path}. Run catalog:refresh first.`,
        );
      }
      return { term, courses: JSON.parse(text) as ScrapedCatalogCourse[] };
    }),
  );

  const catalog: unknown = mergeCatalogTerms(terms);
  validateCatalog(catalog);
  await writeJsonAtomically(options.outputPath ?? catalogPath, catalog);
  return catalog;
}

if (import.meta.main) {
  const [newestTerm] = process.argv.slice(2);
  if (!/^\d{4}[269]$/.test(newestTerm ?? "")) {
    throw new Error(
      "Usage: bun run catalog:merge -- <newestTerm>, for example: 20272",
    );
  }
  const terms = termWindow(newestTerm);
  const catalog = await mergeCatalogFiles({ terms });
  console.log(
    `Merged ${terms.join(", ")} into ${catalog.length} courses at ${catalogPath}.`,
  );
}
