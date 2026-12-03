/**
 * Audit Scraper - Functions for parsing audit data from DOM
 */

import type {
  AuditRequirement,
  CachedAuditData,
  RequirementRule,
} from "@/domain/audit";
import {
  type Course,
  type CourseCompletionMethod,
  type CourseCode,
  type CourseId,
  type PlannableStatus,
  type Status,
  type StringSemester,
  isUserPlannedCourse,
} from "@/domain/course";
import type { RequirementProgressUnit } from "@/domain/progress";

// --- Helper Functions ---

export function parseHours(text: string): number {
  // Match a full decimal so GPA cells like "3.7766 GPA" keep their fractional
  // part. Hours/course columns are always integers, so this is a no-op for them.
  const match = text.match(/\d+(?:\.\d+)?/);
  return match ? parseFloat(match[0]) : 0;
}

export function parseRequirementProgress(text: string): {
  value: number;
  unit: RequirementProgressUnit;
} {
  return {
    value: parseHours(text),
    unit: /course/i.test(text) ? "courses" : "hours",
  };
}

export function getRuleStatus(classList: DOMTokenList): Status {
  if (classList.contains("fulfilled")) return "Completed";
  if (classList.contains("partial")) return "In Progress";
  return "Not Started";
}

// --- Main Scraping Functions ---

// Remove the word "Courses" from the header
function parseSemesterFromHeader(header: string): StringSemester {
  return header.trim().split(" ").slice(0, 2).join(" ") as StringSemester;
}

function getStatus(cell: HTMLTableCellElement): PlannableStatus {
  // The status of the course is specified by the icon and it has an alt text that matches the status.
  if (cell.querySelector("img[alt='In Progress icon']")) return "In Progress";

  if (
    cell.querySelector("img[alt='Future icon']") || // Might not be what I think it is
    cell.querySelector("img[alt='Planned icon']")
  )
    return "Planned";

  return "Completed";
}

/**
 * Scrape the coursework table. This is where the courses are assigned their UUIDs
 */
export function scrapeCourseworkTable(
  table: Element,
): Record<CourseId, Course> {
  const rows = table.querySelectorAll("tr:not(.alias)");
  const results: Record<CourseId, Course> = {};

  let currentSemester: StringSemester = parseSemesterFromHeader(
    rows[0].querySelector("th.section_title")!.textContent!.trim(),
  );
  for (const row of rows) {
    const possibleSemesterHeader = row.querySelector("th.section_title");
    if (possibleSemesterHeader) {
      currentSemester = parseSemesterFromHeader(
        possibleSemesterHeader.textContent!.trim(),
      );
    }
    const cells = row.querySelectorAll("td");
    if (!cells.length) continue;

    // A NEW custom UUID for the course
    const courseId = crypto.randomUUID();
    results[courseId] = {
      id: courseId,
      status: getStatus(cells[0]),
      code: cells[0]?.textContent?.trim() as CourseCode,
      name: cells[1]?.textContent?.trim(),
      grade: cells[2]?.textContent?.trim(),
      type: cells[4]?.textContent?.trim() as CourseCompletionMethod,
      hours: parseInt((cells[5] as HTMLElement).innerText, 10),
      semester: currentSemester!,
      ...(cells[0]?.querySelector("img[alt='Future icon']")
        ? { future: true }
        : {}),
    };
  }

  return results;
}

/**
 * Scrape requirement sections (#requirements table.results tbody.section)
 */
export function scrapeRequirementSections(
  sections: Element[],
  courses: Record<CourseId, Course>, // Required since have to share UUID between course and requirement rule
): AuditRequirement[] {
  const results: AuditRequirement[] = [];
  const coursesArr = Object.values(courses);

  for (const section of sections) {
    // Extract section title from the preceding thead
    let title = "Unknown Section";
    const parentTable = section.closest("table.results");
    if (parentTable) {
      const titleTh = parentTable.querySelector("thead th.section_title");
      if (titleTh) {
        // Try to get title from <a> tag first, fall back to direct th text
        const titleLink = titleTh.querySelector("a");
        title =
          (titleLink?.textContent || titleTh.textContent)?.trim() ||
          "Unknown Section";
      }
    }

    const rules: RequirementRule[] = [];
    const rows = Array.from(section.querySelectorAll("tr"));

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row.classList.contains("rule")) continue;

      const cells = row.querySelectorAll("td");
      if (cells.length < 6) continue;

      const requiredProgress = parseRequirementProgress(
        (cells[3] as HTMLElement).innerText,
      );
      const appliedProgress = parseRequirementProgress(
        (cells[4] as HTMLElement).innerText,
      );
      const remainingProgress = parseRequirementProgress(
        (cells[5] as HTMLElement).innerText,
      );

      // After the progress columns, GPA rules carry a summary sentence
      // ("X hours for a total of Y points were used to calculate the GPA.")
      // while course-based rules carry a course-preview cell. Capture the
      // former: the first trailing cell that is neither a course preview nor
      // the show/hide-details link.
      const summaryCell = Array.from(cells)
        .slice(6)
        .find(
          (cell) =>
            !cell.classList.contains("course_preview") &&
            !cell.querySelector("a.details"),
        );
      const summary =
        (summaryCell as HTMLElement | undefined)?.innerText.trim() || undefined;

      const rule: RequirementRule = {
        text: (cells[2] as HTMLElement).innerText.trim(),
        requiredHours: requiredProgress.value,
        appliedHours: appliedProgress.value,
        remainingHours: remainingProgress.value,
        progressUnit: requiredProgress.unit,
        status: getRuleStatus(row.classList),
        courses: [],
        ...(summary ? { summary } : {}),
      };

      // Parse details row (courses)
      const detailsRow = row.nextElementSibling;
      if (detailsRow?.classList.contains("details")) {
        const courseRows = detailsRow.querySelectorAll("table tbody tr");

        for (const courseRow of courseRows) {
          const courseCells = courseRow.querySelectorAll("td");
          if (courseCells.length < 6) continue;

          // ASSUMES THE COURSE CODE IS RELATIVELY UNIQUE
          const courseCode = (courseCells[0] as HTMLElement).innerText.trim();
          const courseId = coursesArr.find((c) => c.code === courseCode)?.id;
          if (courseId) {
            rule.courses.push(courseId);
          }
        }
      }

      // UT counts planned courses in a rule's applied hours. The app counts
      // planned courses on top of applied (the donut and the preview diff), so
      // take them back out here. GPA rules hold a GPA, not hours.
      let planned = 0;
      for (const courseId of rule.courses) {
        const course = courses[courseId];
        if (!isUserPlannedCourse(course)) continue;
        planned += rule.progressUnit === "courses" ? 1 : course.hours;
      }
      const isGpaRule = /gpa/i.test((cells[3] as HTMLElement).innerText);
      if (planned > 0 && !isGpaRule) {
        rule.appliedHours = Math.max(0, rule.appliedHours - planned);
        rule.remainingHours = Math.max(
          0,
          rule.requiredHours - rule.appliedHours,
        );
      }

      rules.push(rule);
    }

    if (rules.length > 0) {
      results.push({ title, rules: rules });
    }
  }

  return results;
}

export function parseAuditPage(document: Document): CachedAuditData {
  const courseworkTable = document.querySelector("#coursework table.results");
  if (!courseworkTable) throw new Error("Coursework table not found");

  const courses = scrapeCourseworkTable(courseworkTable);
  const requirements = scrapeRequirementSections(
    Array.from(
      document.querySelectorAll("#requirements table.results tbody.section"),
    ),
    courses,
  );
  return { courses, requirements };
}
