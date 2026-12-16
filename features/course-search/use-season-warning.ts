import {
  getCurrentSemester,
  sortSemesters,
  type Course,
  type SemesterSeason,
} from "@/domain/course";
import {
  getSeasonWarning,
  type SeasonWarning,
} from "@/features/catalog/catalog-course-mappers";
import { findCourseSeasons } from "@/features/catalog/catalog-db";
import { useEffect, useState } from "react";

// the catalog only changes when the page loads, so each course is looked up once
const seasonsByCourse = new Map<string, Promise<SemesterSeason[] | null>>();

function lookUpSeasons(code: string, name: string) {
  const key = `${code}|${name}`;
  let seasons = seasonsByCourse.get(key);
  if (!seasons) {
    seasons = findCourseSeasons(code, name).catch((error: unknown) => {
      console.error(`Failed to look up seasons for ${code}:`, error);
      return null;
    });
    seasonsByCourse.set(key, seasons);
  }
  return seasons;
}

// Warns when a planned course in the current or a future semester wasn't
// offered in that semester's season recently
export function useSeasonWarning(
  course: Pick<Course, "code" | "name" | "semester" | "status"> | undefined,
): SeasonWarning | null {
  const [seasons, setSeasons] = useState<SemesterSeason[] | null>(null);
  const applies =
    course?.status === "Planned" &&
    sortSemesters(course.semester, getCurrentSemester()) >= 0;
  const code = course?.code;
  const name = course?.name;

  useEffect(() => {
    setSeasons(null);
    if (!applies || !code || name === undefined) return;
    let current = true;
    void lookUpSeasons(code, name).then((found) => {
      if (current) setSeasons(found);
    });
    return () => {
      current = false;
    };
  }, [applies, code, name]);

  if (!applies || !course || !seasons) return null;
  return getSeasonWarning(seasons, course.semester);
}
