import type { SemesterSeason, Year } from "./course";

export type CatalogInstructionMode = "Online" | "In Person" | "Hybrid";
export type CatalogStatus = "OPEN" | "CLOSED" | "WAITLISTED" | "CANCELLED";

export interface CatalogSemester {
  year: Year;
  season: SemesterSeason;
  code: string;
}

export interface CatalogInstructor {
  fullName: string;
  firstName?: string;
  lastName?: string;
  middleInitial?: string;
}

export interface CatalogCourseScheduleEntry {
  days: string;
  hours: string;
  location: string;
}

// One section of a course in one term, as scraped from UT's course schedule
export interface ScrapedCatalogCourse {
  uniqueId: number;
  fullName: string;
  courseName: string;
  department: string;
  number: string;
  creditHours: number;
  status: CatalogStatus;
  isReserved: boolean;
  instructionMode: CatalogInstructionMode;
  instructors: CatalogInstructor[];
  schedule: CatalogCourseScheduleEntry[];
  flags: string[];
  core: string[];
  url: string;
  registerURL?: string;
  description: string[];
  semester?: CatalogSemester;
  scrapedAt: number;
}

// One course (same department, number and name) merged across every
// scraped term and section
export interface CatalogCourse {
  // "C S|314|DATA STRUCTURES", unique across the whole catalog
  id: string;
  fullName: string;
  courseName: string;
  department: string;
  number: string;
  creditHours: number;
  instructors: CatalogInstructor[];
  flags: string[];
  core: string[];
  description: string[];
  // seasons this course was offered in during the scraped terms, in
  // Spring, Summer, Fall order with no repeats. Empty if every section was
  // cancelled
  seasons: SemesterSeason[];
  scrapedAt: number;
}
