import Dexie from "dexie";
import type { CatalogCourse } from "@/domain/catalog";
import {
  parseCourseCode,
  type CoreArea,
  type SemesterSeason,
} from "@/domain/course";
import {
  dedupeCatalogCoursesByCode,
  filterCatalogCourses,
  isSameCourseCode,
  pickCourseSeasons,
} from "./catalog-course-mappers";
import { DEPARTMENT_MAP } from "./department-map";

export class UTDatabase extends Dexie {
  catalogCourses!: Dexie.Table<CatalogCourse, string>;

  constructor() {
    super("UTCoursesDB");
    // IndexedDB persists the full catalog record; this schema only defines indexes.
    this.version(3).stores({
      courses:
        "uniqueId, [department+number], fullName, courseName, department, number, creditHours, status, isReserved, instructionMode, *flags, *core, url, scrapedAt, semester.code",
    });
    // Dexie can't change a primary key, so drop the old table and key the
    // merged courses by id in a new one. seedDatabase refills it.
    this.version(4).stores({
      courses: null,
      catalogCourses:
        "id, [department+number], fullName, courseName, department, number, creditHours, *flags, *core, *seasons, scrapedAt",
    });
  }
}

export const db = new UTDatabase();

// Seasons a course was offered in over the scraped semesters, found by its
// code ("C S 342") and name. null when the code isn't in the catalog
export async function findCourseSeasons(
  code: string,
  name: string,
): Promise<SemesterSeason[] | null> {
  // audit codes can be spaced differently ("C S  342", "CS 342"), so look up
  // by number and compare the codes without spaces
  const { number } = parseCourseCode(code.replace(/\s+/g, " "));
  const courses = await db.catalogCourses
    .where("number")
    .equalsIgnoreCase(number)
    .toArray();
  return pickCourseSeasons(
    courses.filter((course) => isSameCourseCode(course, code)),
    name,
  );
}

// Accepts one allowed core area string and returns a Promise<CatalogCourse[]> of all matching courses.
export function findCoursesByCore(core: CoreArea): Promise<CatalogCourse[]> {
  return db.catalogCourses.where("core").equals(core).toArray();
}

// Returns up to n catalog courses that satisfy the given core requirement.
export async function searchCores(
  n: number,
  core: CoreArea,
): Promise<CatalogCourse[]> {
  const limit = Math.max(0, Math.floor(n));
  if (limit === 0) {
    return [];
  }

  const courses = await findCoursesByCore(core);

  return dedupeCatalogCoursesByCode(courses).slice(0, limit);
}

function getDepartmentCodesByName(departmentName: string): string[] {
  return Object.entries(DEPARTMENT_MAP)
    .filter(([, name]) => name === departmentName)
    .map(([code]) => code);
}

// Searches catalog courses by text, department, and lower/upper division filters.
export function searchCatalogCourses(filters: {
  searchQuery: string;
  department: string;
  lowerDivision: boolean;
  upperDivision: boolean;
  core?: CoreArea;
}): Promise<CatalogCourse[]> {
  const departmentCodes = filters.department
    ? getDepartmentCodesByName(filters.department)
    : [];

  const base = filters.core
    ? db.catalogCourses.where("core").equals(filters.core)
    : db.catalogCourses.toCollection();

  return base
    .filter((course) => {
      // Match the selected department name against the stored department codes.
      const matchesDepartment =
        departmentCodes.length === 0 ||
        departmentCodes.includes(course.department);

      // Split lower vs upper division by the last two digits of the course number (01-19 is lower).
      const courseLevel = Number(course.number.match(/\d(\d\d)/)?.[1]);
      const matchesDivision =
        filters.lowerDivision === filters.upperDivision ||
        (filters.lowerDivision ? courseLevel < 20 : courseLevel >= 20);

      return matchesDepartment && matchesDivision;
    })
    .toArray()
    .then((courses) => filterCatalogCourses(courses, filters.searchQuery));
}
