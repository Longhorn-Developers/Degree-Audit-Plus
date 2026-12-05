import Dropdown, {
  DropdownContent,
  DropdownHeader,
} from "@/components/ui/dropdown";
import { HStack, VStack } from "@/components/ui/stack";
import {
  compareCourseCodes,
  getCurrentSemester,
  isDeletableCourse,
  sortSemesters,
  type Course,
  type CourseId,
  type StringSemester,
} from "@/domain/course";
import { cn } from "@/lib/utils";
import { useDndMonitor, useDroppable } from "@dnd-kit/core";
import { XIcon } from "@phosphor-icons/react";
import { forwardRef, useState } from "react";
import PlannerCourseCard from "./planner-course-card";

interface SemesterCardProps {
  semester: StringSemester;
  courses: Course[];
  onDeleteCourse?: (courseId: CourseId) => void;
  /** Shown as an X in the header; only passed for empty semesters. */
  onDeleteSemester?: () => void;
  isDragging?: boolean;

  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const SemesterCardVisual = forwardRef<
  HTMLDivElement,
  SemesterCardProps & React.HTMLAttributes<HTMLDivElement>
>(
  (
    {
      semester,
      courses,
      onDeleteCourse,
      onDeleteSemester,
      className,
      isOpen,
      onOpenChange,
      ...props
    },
    ref,
  ) => {
    return (
      <Dropdown
        {...props}
        ref={ref}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        className={cn(
          "w-full h-fit min-w-[250px] p-6 rounded-lg border border-gray-200 bg-surface",
          className,
        )}
        gap={6}
      >
        <DropdownHeader>
          <HStack y="middle" x="between" fill>
            <h2 className="text-[20.25px] font-semibold leading-normal uppercase text-dap-orange">
              {semester}
            </h2>
            {onDeleteSemester ? (
              <button
                type="button"
                aria-label={`Remove ${semester}`}
                title="Remove semester"
                onClick={(event) => {
                  event.stopPropagation();
                  onDeleteSemester();
                }}
                className="rounded p-1 text-gray-500 transition-colors hover:bg-black/5 hover:text-text cursor-pointer"
              >
                <XIcon size={16} weight="bold" />
              </button>
            ) : null}
          </HStack>
        </DropdownHeader>
        <DropdownContent className="w-full max-h-86 overflow-y-auto">
          <VStack fill className="w-full" gap={4}>
            {courses.length > 0 ? (
              [...courses]
                .sort((a, b) => compareCourseCodes(a.code, b.code))
                .map((course) => (
                  <PlannerCourseCard
                    key={course.id}
                    draggable={isDeletableCourse(course)}
                    courseId={course.id}
                    className="w-full"
                    onRemove={
                      onDeleteCourse && isDeletableCourse(course)
                        ? () => onDeleteCourse(course.id)
                        : undefined
                    }
                  />
                ))
            ) : (
              <VStack
                centered
                className="max-h-[16.5rem] text-ut-charcoal/50 h-[16.5rem] text-lg font-bold border-dashed border border-black rounded-md py-4 px-6 bg-background"
                fillWidth
              >
                Drag and drop courses here
              </VStack>
            )}
          </VStack>
        </DropdownContent>
      </Dropdown>
    );
  },
);
SemesterCardVisual.displayName = "SemesterCardVisual";

const SemesterCard = (props: SemesterCardProps) => {
  const { isDragging, ...rest } = props;
  // If the semester is in the past, make it non-droppable
  if (sortSemesters(props.semester, getCurrentSemester()) < 0) {
    return (
      <SemesterCardVisual
        {...rest}
        className={cn(isDragging && "opacity-40")}
      />
    );
  }
  return <DroppableSemesterCard {...props} />;
};

const DroppableSemesterCard = ({
  semester,
  courses,
  onDeleteCourse,
  onDeleteSemester,
}: SemesterCardProps) => {
  const { isOver, setNodeRef: droppableRef } = useDroppable({ id: semester });
  const [isOpen, setIsOpen] = useState(false);

  useDndMonitor({
    onDragEnd: ({ over }) => {
      if (over?.id === semester) setIsOpen(true);
    },
  });

  return (
    <div ref={droppableRef} className="h-full">
      <SemesterCardVisual
        semester={semester}
        courses={courses}
        onDeleteCourse={onDeleteCourse}
        onDeleteSemester={onDeleteSemester}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        className={cn(isOver ? "opacity-40" : "opacity-100")}
      />
    </div>
  );
};

export default SemesterCard;
