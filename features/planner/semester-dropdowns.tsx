import Button from "@/components/ui/button";
import Modal from "@/components/ui/modal";
import { Grid, HStack } from "@/components/ui/stack";
import { useAuditContext } from "@/features/audit/audit-provider";
import {
  CourseId,
  getCurrentSemester,
  isDeletableCourse,
  nextSemester,
  schoolYear,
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

const ALL_YEARS = "All Years";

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
  const confirmingCourse = confirmingId ? courseMap[confirmingId] : undefined;
  const [pickedYear, setPickedYear] = useState<string | null>(null);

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

  const sortedSemesters = (Object.keys(combined) as StringSemester[]).sort(
    sortSemesters,
  );
  const years = [...new Set(sortedSemesters.map(schoolYear))];
  const currentYear = schoolYear(getCurrentSemester());
  // Until the user picks, show the current school year (or every year if the
  // plan has nothing in it). Fall back the same way if the picked year empties.
  const selectedYear =
    pickedYear === ALL_YEARS || (pickedYear && years.includes(pickedYear))
      ? pickedYear
      : years.includes(currentYear)
        ? currentYear
        : ALL_YEARS;
  const visibleSemesters = sortedSemesters.filter(
    (semester) =>
      selectedYear === ALL_YEARS || schoolYear(semester) === selectedYear,
  );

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
      <HStack fill x="between" y="middle" className="mb-6">
        <div className="relative">
          <select
            aria-label="School year"
            value={selectedYear}
            onChange={(event) => setPickedYear(event.target.value)}
            className="appearance-none cursor-pointer rounded-md border border-gray-200 bg-background py-2 pl-4 pr-10 text-xl font-semibold text-dap-orange focus:outline-none focus:ring-2 focus:ring-dap-orange"
          >
            <option value={ALL_YEARS}>{ALL_YEARS}</option>
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
          <CaretDownIcon
            size={18}
            weight="fill"
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-dap-orange"
          />
        </div>
        <Button
          className="gap-3 rounded-md bg-dap-plan-green text-lg font-bold"
          onClick={() => {
            // Fill the earliest gap after the current semester.
            let added = nextSemester(getCurrentSemester());
            while (added in combined) added = nextSemester(added);
            setExtraEmptySemesters((prev) => [...prev, added]);
            // Jump to the new semester's year so the user sees it appear.
            if (selectedYear !== ALL_YEARS) setPickedYear(schoolYear(added));
          }}
        >
          <PlusIcon size={22} />
          Add Future Semester
        </Button>
      </HStack>
      <Grid className="w-full pb-32" maxCols={2}>
        {visibleSemesters.map((semester) => (
          <SemesterCard
            key={semester}
            semester={semester}
            courses={combined[semester]}
            isDragging={!!activeDragId}
            onDeleteCourse={
              deleteState.status === "deleting" ? undefined : setConfirmingId
            }
            onDeleteSemester={
              combined[semester].length === 0
                ? () =>
                    setExtraEmptySemesters((prev) =>
                      prev.filter((extra) => extra !== semester),
                    )
                : undefined
            }
          />
        ))}
      </Grid>
      <DragOverlay>
        {activeDragId ? (
          <PlannerCourseCard
            className={cn(
              "cursor-grabbing transition-transform duration-150",
              isOverDelete &&
                "-rotate-6 border-dashed border-red-700 bg-dap-red-bg",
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
