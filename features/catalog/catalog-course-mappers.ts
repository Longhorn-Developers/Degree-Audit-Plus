import type { CatalogCourse } from "@/domain/catalog";
import {
  getCurrentSemester,
  type CourseCode,
  type PlannedCourseOutline,
} from "@/domain/course";
import { DEPARTMENT_MAP } from "./department-map";

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim();
}

function toWords(value: string): string[] {
  const normalized = normalizeSearchText(value);
  return normalized ? normalized.split(" ") : [];
}

// department codes with a space in them like "c s" or "d s"
const SPACED_DEPARTMENT_CODES = new Set(
  Object.keys(DEPARTMENT_MAP)
    .filter((code) => code.includes(" "))
    .map(normalizeSearchText),
);

// turns "c s 314" into ["cs", "314"] so the letters aren't matched on their own
function toQueryWords(query: string): string[] {
  const words = toWords(query);
  if (
    words.length >= 2 &&
    SPACED_DEPARTMENT_CODES.has(`${words[0]} ${words[1]}`)
  ) {
    return [words[0] + words[1], ...words.slice(2)];
  }
  return words;
}

function everyWordStartsSomeWord(queryWords: string[], words: string[]) {
  return queryWords.every((qw) => words.some((w) => w.startsWith(qw)));
}

function getCourseLevel(courseNumber: string): number {
  const match = courseNumber.match(/\d(\d\d)/);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function compareCatalogCoursesByCode(a: CatalogCourse, b: CatalogCourse) {
  return (
    a.department.localeCompare(b.department) ||
    getCourseLevel(a.number) - getCourseLevel(b.number) ||
    a.number.localeCompare(b.number) ||
    a.courseName.localeCompare(b.courseName)
  );
}

// lower is better, null means no match
function scoreCatalogCourse(
  course: CatalogCourse,
  query: string,
  queryWords: string[],
): number | null {
  // ut puts spaces inside some department codes like C S so cs313 and c s 313 should match too
  const queryCompact = queryWords.join("");
  const deptCode = normalizeSearchText(course.department).replace(/\s/g, "");
  const number = normalizeSearchText(course.number);
  const code = deptCode + number;
  const deptName = normalizeSearchText(DEPARTMENT_MAP[course.department] ?? "");
  const courseName = normalizeSearchText(course.courseName);
  const instructorWords = course.instructors.flatMap(({ fullName }) =>
    toWords(fullName),
  );

  if (queryCompact === code) return 0;
  if (
    queryCompact === number ||
    (queryCompact.length > deptCode.length && code.startsWith(queryCompact))
  ) {
    return 1;
  }
  if (queryCompact === deptCode || query === deptName) return 2;
  if (everyWordStartsSomeWord(queryWords, deptName.split(" "))) return 3;
  if (everyWordStartsSomeWord(queryWords, courseName.split(" "))) return 4;

  // mixed searches like "cs data" or "m 4"
  const courseWords = [
    deptCode,
    number,
    ...deptName.split(" "),
    ...courseName.split(" "),
  ];
  if (everyWordStartsSomeWord(queryWords, courseWords)) return 5;
  if (everyWordStartsSomeWord(queryWords, [...courseWords, ...instructorWords]))
    return 6;

  // last resort so "biology" still finds microbiology, skipped for short
  // searches since a letter or two shows up in almost every course
  if (queryCompact.length < 4) return null;
  if (
    code.includes(queryCompact) ||
    deptName.includes(query) ||
    courseName.includes(query) ||
    instructorWords.join(" ").includes(query)
  ) {
    return 7;
  }

  return null;
}

export function mapCatalogCourseToPreview(course: CatalogCourse) {
  return {
    code: `${course.department} ${course.number}`,
    name: course.courseName,
  };
}

export function dedupeCatalogCoursesByCode(
  courses: CatalogCourse[],
): CatalogCourse[] {
  const seen = new Set<string>();
  return courses.filter((course) => {
    const code = `${course.department} ${course.number}`.trim();
    if (seen.has(code)) return false;
    seen.add(code);
    return true;
  });
}

export function dedupeCatalogCoursesByCodeAndTitle(
  courses: CatalogCourse[],
): CatalogCourse[] {
  const coursesById = new Map<string, CatalogCourse>();
  for (const course of courses) {
    const courseId = `${course.department} ${course.number} ${course.courseName}`;
    const existing = coursesById.get(courseId);
    if (!existing) {
      coursesById.set(courseId, {
        ...course,
        instructors: [...course.instructors],
      });
      continue;
    }

    for (const instructor of course.instructors) {
      const isListed = existing.instructors.some(
        ({ fullName }) => fullName === instructor.fullName,
      );
      if (!isListed) existing.instructors.push(instructor);
    }
  }
  return [...coursesById.values()];
}

export function catalogCourseToPlannedCourse(
  course: CatalogCourse,
): PlannedCourseOutline {
  return {
    code: `${course.department} ${course.number}` as CourseCode,
    name: course.fullName,
    hours: course.creditHours,
    semester: getCurrentSemester(),
    status: "Planned",
    type: "In-Residence",
  };
}

// ranks matches by relevance, ties broken by department and course number
export function filterCatalogCourses(
  courses: CatalogCourse[],
  query: string,
): CatalogCourse[] {
  if (!query.trim()) {
    return [...courses].sort(compareCatalogCoursesByCode);
  }

  const queryWords = toQueryWords(query);
  if (queryWords.length === 0) return [];
  const normalizedQuery = queryWords.join(" ");

  const scored: { course: CatalogCourse; score: number }[] = [];
  for (const course of courses) {
    const score = scoreCatalogCourse(course, normalizedQuery, queryWords);
    if (score !== null) scored.push({ course, score });
  }

  scored.sort(
    (a, b) =>
      a.score - b.score || compareCatalogCoursesByCode(a.course, b.course),
  );
  return scored.map(({ course }) => course);
}
