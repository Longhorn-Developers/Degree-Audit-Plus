import {
  getCurrentSemester,
  isUserPlannedCourse,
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

export function seasonWarningApplies(
  course: Pick<Course, "semester" | "status" | "future"> | undefined,
): boolean {
  return (
    course !== undefined &&
    isUserPlannedCourse(course) &&
    sortSemesters(course.semester, getCurrentSemester()) >= 0
  );
}

export function useSeasonWarning(
  course:
    | Pick<Course, "code" | "name" | "semester" | "status" | "future">
    | undefined,
): SeasonWarning | null {
  const [seasons, setSeasons] = useState<SemesterSeason[] | null>(null);
  const applies = seasonWarningApplies(course);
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
