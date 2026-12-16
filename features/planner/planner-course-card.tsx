import { type CourseId, isDeletableCourse } from "@/domain/course";
import { cn } from "@/lib/utils";
import { useDraggable } from "@dnd-kit/core";
import CourseCard from "@/features/course-search/course-card";
import { useAuditContext } from "@/features/audit/audit-provider";
import { useSeasonWarning } from "@/features/course-search/use-season-warning";

interface PlannerCourseCardProps {
  courseId: CourseId;
  className?: string;
  draggable?: boolean;
  showDots?: boolean;
  onRemove?: () => void;
}

function DraggablePlannerCourseCard({
  courseId,
  className,
  onRemove,
}: PlannerCourseCardProps) {
  const { getCourseById } = useAuditContext();
  const course = getCourseById(courseId);
  const warning = useSeasonWarning(course);
  const { isDragging, attributes, listeners, setNodeRef } = useDraggable({
    id: courseId,
  });

  return (
    <CourseCard
      {...attributes}
      {...listeners}
      ref={setNodeRef}
      course={course}
      showDots
      dashed
      warning={warning}
      onRemove={onRemove}
      className={cn(
        isDragging ? "opacity-50" : "opacity-100",
        "cursor-grab",
        className,
      )}
    />
  );
}

function ResolvedPlannerCourseCard({
  courseId,
  className,
  showDots,
}: PlannerCourseCardProps) {
  const { getCourseById } = useAuditContext();
  const course = getCourseById(courseId);
  const warning = useSeasonWarning(course);

  return (
    <CourseCard
      course={course}
      warning={warning}
      colored={!isDeletableCourse(course) && !course?.future}
      className={className}
      showDots={showDots}
    />
  );
}

export default function PlannerCourseCard(props: PlannerCourseCardProps) {
  return props.draggable ? (
    <DraggablePlannerCourseCard {...props} />
  ) : (
    <ResolvedPlannerCourseCard {...props} />
  );
}
