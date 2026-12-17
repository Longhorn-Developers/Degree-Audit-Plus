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

export interface CatalogCourse {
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
  seasons: SemesterSeason[];
  scrapedAt: number;
}
