import Button from "@/components/ui/button";
import Modal from "@/components/ui/modal";
import { Grid } from "@/components/ui/stack";
import { useAuditContext } from "@/features/audit/audit-provider";
import {
  CourseId,
  isDeletableCourse,
  nextSemester,
  sortSemesters,
  StringSemester,
} from "@/domain/course";
import {
  DndContext,
  DragOverEvent,
  DragOverlay,
  pointerWithin,
} from "@dnd-kit/core";
import { getErrorMessage } from "@/features/course-search/error-messages";
import { cn } from "@/lib/utils";
import { CaretDownIcon, PlusIcon } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import DeleteCourseZone, {
  DELETE_ZONE_ID,
  isPointerOverDeleteZone,
  type DeleteZoneState,
} from "./delete-course-zone";
import PlannerCourseCard from "./planner-course-card";
import SemesterCard from "./semester-card";

const ALL_YEARS = "All years";

function academicYearForSemester(semester: StringSemester) {
  const [season, yearValue] = semester.split(" ");
  const year = Number(yearValue);
  const startYear = season === "Fall" ? year : year - 1;
  return `${startYear} – ${startYear + 1}`;
}

const SemesterDropdowns = () => {
  const { courseMap, semesters, moveCourseToNewSemester, deletePlannedCourse } =
    useAuditContext();
  const [extraEmptySemesters, setExtraEmptySemesters] = useState<
    StringSemester[]
  >([]);
  const [activeDragId, setActiveDragId] = useState<CourseId | null>(null);
  const [dragSemester, setDragSemester] = useState<StringSemester | null>(null);
  const [isOverDelete, setIsOverDelete] = useState(false);
  const [deleteState, setDeleteState] = useState<DeleteZoneState>({
    status: "idle",
  });
  const [deletingId, setDeletingId] = useState<CourseId | null>(null);
  const [confirmingId, setConfirmingId] = useState<CourseId | null>(null);
  const [selectedAcademicYear, setSelectedAcademicYear] = useState(ALL_YEARS);
  const confirmingCourse = confirmingId ? courseMap[confirmingId] : undefined;

  useEffect(() => {
    if (deletingId && !courseMap[deletingId]) setDeletingId(null);
  }, [courseMap, deletingId]);

  useEffect(() => {
    if (deleteState.status !== "error") return;
    const timeout = setTimeout(() => setDeleteState({ status: "idle" }), 6000);
    return () => clearTimeout(timeout);
  }, [deleteState]);

  const combined = useMemo(() => {
    const combined = structuredClone(semesters);
    if (deletingId) {
      for (const semester of Object.keys(combined) as StringSemester[]) {
        combined[semester] = combined[semester].filter(
          ({ id }) => id !== deletingId,
        );
      }
    }
    extraEmptySemesters.forEach((semester) => {
      if (!(semester in semesters)) combined[semester] = [];
    });

    const activeCourse = activeDragId ? courseMap[activeDragId] : null;
    if (
      activeCourse &&
      dragSemester &&
      dragSemester !== activeCourse.semester
    ) {
      combined[activeCourse.semester] = combined[activeCourse.semester].filter(
        ({ id }) => id !== activeDragId,
      );
      combined[dragSemester] = [
        ...(combined[dragSemester] ?? []),
        activeCourse,
      ];
    }
    return combined;
  }, [
    activeDragId,
    courseMap,
    deletingId,
    dragSemester,
    extraEmptySemesters,
    semesters,
  ]);

  const orderedSemesters = useMemo(
    () =>
      Object.entries(combined).sort((a, b) =>
        sortSemesters(a[0] as StringSemester, b[0] as StringSemester),
      ),
    [combined],
  );

  const academicYears = useMemo(
    () =>
      [
        ...new Set(
          orderedSemesters.map(([semester]) =>
            academicYearForSemester(semester as StringSemester),
          ),
        ),
      ].sort(),
    [orderedSemesters],
  );

  const semestersByAcademicYear = useMemo(() => {
    const filtered =
      selectedAcademicYear === ALL_YEARS
        ? orderedSemesters
        : orderedSemesters.filter(
            ([semester]) =>
              academicYearForSemester(semester as StringSemester) ===
              selectedAcademicYear,
          );

    return filtered.reduce<Record<string, typeof orderedSemesters>>(
      (groups, semester) => {
        const year = academicYearForSemester(semester[0] as StringSemester);
        (groups[year] ??= []).push(semester);
        return groups;
      },
      {},
    );
  }, [orderedSemesters, selectedAcademicYear]);

  function addFutureSemester() {
    const lastSemester = orderedSemesters.at(-1)?.[0] as
      | StringSemester
      | undefined;
    if (!lastSemester) return;

    setExtraEmptySemesters((prev) => [...prev, nextSemester(lastSemester)]);
  }

  function onDragOver(event: DragOverEvent) {
    const activeId = event.active.id;
    if (typeof activeId !== "string") return;

    const overId = event.over?.id;
    setIsOverDelete(overId === DELETE_ZONE_ID);
    if (overId === DELETE_ZONE_ID) {
      setDragSemester(courseMap[activeId]?.semester ?? null);
      return;
    }
    if (
      typeof overId === "string" &&
      !courseMap[overId] &&
      dragSemester !== overId
    ) {
      setDragSemester(overId as StringSemester);
    }
  }

  function clearDrag() {
    setActiveDragId(null);
    setDragSemester(null);
    setIsOverDelete(false);
    setDeleteState((state) =>
      state.status === "dragging" ? { status: "idle" } : state,
    );
  }

  async function deleteCourse(courseId: CourseId) {
    const course = courseMap[courseId];
    if (!isDeletableCourse(course) || deleteState.status === "deleting") return;
    setDeletingId(courseId);
    setDeleteState({ status: "deleting", code: course.code });
    const result = await deletePlannedCourse(courseId);
    if (result.ok) {
      setDeleteState({ status: "idle" });
      return;
    }
    setDeletingId(null);
    setDeleteState({ status: "error", message: getErrorMessage(result.error) });
  }

  return (
    <DndContext
      id="degree-planner-general"
      onDragStart={(event) => {
        if (typeof event.active.id !== "string") return;
        const course = courseMap[event.active.id];
        setActiveDragId(event.active.id);
        setDragSemester(course?.semester ?? null);
        if (isDeletableCourse(course) && deleteState.status !== "deleting") {
          setDeleteState({ status: "dragging" });
        }
      }}
      onDragEnd={(event) => {
        const activeId = event.active.id;
        const overId = event.over?.id;
        if (typeof activeId === "string" && overId === DELETE_ZONE_ID) {
          clearDrag();
          void deleteCourse(activeId);
          return;
        }
        if (
          typeof activeId === "string" &&
          typeof overId === "string" &&
          !courseMap[overId] &&
          courseMap[activeId]?.semester !== overId
        ) {
          void moveCourseToNewSemester(activeId, overId as StringSemester)
            .catch((error) => console.error("Failed to move course:", error))
            .finally(clearDrag);
          return;
        }
        clearDrag();
      }}
      onDragCancel={clearDrag}
      onDragOver={onDragOver}
      collisionDetection={(args) => {
        if (
          deleteState.status === "dragging" &&
          isPointerOverDeleteZone(args.pointerCoordinates)
        ) {
          return [{ id: DELETE_ZONE_ID }];
        }
        return pointerWithin({
          ...args,
          droppableContainers: args.droppableContainers.filter(
            (container) =>
              container.id !== args.active.id &&
              container.id !== DELETE_ZONE_ID &&
              !(container.id in courseMap),
          ),
        });
      }}
    >
      <div className="w-full pb-32">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <label className="relative block min-w-[14.5rem]">
            <span className="sr-only">Filter semesters by academic year</span>
            <select
              value={selectedAcademicYear}
              onChange={(event) => setSelectedAcademicYear(event.target.value)}
              className="h-15 w-full appearance-none rounded-md border border-dap-border bg-background px-5 pr-12 text-xl font-semibold uppercase text-dap-orange outline-none transition-colors hover:border-dap-orange focus:border-dap-orange focus:ring-2 focus:ring-dap-orange/20"
            >
              <option value={ALL_YEARS}>{ALL_YEARS}</option>
              {academicYears.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
            <CaretDownIcon
              size={22}
              weight="bold"
              className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 text-dap-orange"
            />
          </label>

          <Button
            className="h-13 min-w-[19.25rem] gap-3 rounded-md bg-dap-plan-green px-6 text-lg font-bold"
            onClick={addFutureSemester}
          >
            <PlusIcon size={22} />
            Add Future Semester
          </Button>
        </div>

        <div className="space-y-10">
          {Object.entries(semestersByAcademicYear).map(([year, semesters]) => (
            <section key={year} aria-labelledby={`academic-year-${year}`}>
              <h2
                id={`academic-year-${year}`}
                className="mb-5 text-[1.625rem] font-semibold leading-none text-ut-charcoal dark:text-text"
              >
                {year}
              </h2>
              <Grid className="w-full" maxCols={2} xGap={9} yGap={8}>
                {semesters.map(([semester, courses]) => (
                  <SemesterCard
                    key={semester}
                    semester={semester as StringSemester}
                    courses={courses}
                    isDragging={
                      !!activeDragId &&
                      courseMap[activeDragId]?.semester === semester
                    }
                    onDeleteCourse={
                      deleteState.status === "deleting"
                        ? undefined
                        : setConfirmingId
                    }
                  />
                ))}
              </Grid>
            </section>
          ))}
        </div>
      </div>
      <DragOverlay>
        {activeDragId ? (
          <PlannerCourseCard
            className={cn(
              "h-[59.077px] w-[291.097px] cursor-grabbing rounded-[6.22px] transition-transform duration-150",
              isOverDelete &&
                "rotate-[-5.742deg] border-dashed border-red-700 bg-red-50",
            )}
            courseId={activeDragId}
            showDots
          />
        ) : null}
      </DragOverlay>
      <DeleteCourseZone state={deleteState} />
      <Modal
        open={!!confirmingCourse}
        title="Remove course?"
        onClose={() => setConfirmingId(null)}
        footer={
          <>
            <Button
              color="black"
              fill="outline"
              onClick={() => setConfirmingId(null)}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                setConfirmingId(null);
                if (confirmingId) void deleteCourse(confirmingId);
              }}
            >
              Remove
            </Button>
          </>
        }
      >
        <p className="text-base text-text">
          Remove {confirmingCourse?.code} ({confirmingCourse?.semester}) from
          your UT planner? Your audit will rerun if it counted this course.
        </p>
      </Modal>
    </DndContext>
  );
};

export default SemesterDropdowns;
