import type { CourseCode } from "@/domain/course";
import { cn, getColorByCourseCode } from "@/lib/utils";
import {
  CheckCircleIcon,
  CircleNotchIcon,
  DotsSixVerticalIcon,
  PlusCircleIcon,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react";
import { forwardRef } from "react";

export interface CourseCardData {
  code: string;
  name: string;
}

interface CourseCardProps extends React.HTMLAttributes<HTMLDivElement> {
  course: CourseCardData;
  showDots?: boolean;
  colored?: boolean;
  dashed?: boolean;
  type?: "add";
  loading?: boolean;
  added?: boolean;
  // short text shown under the code, full text on hover
  warning?: { short: string; full: string } | null;
  onRemove?: () => void;
}

const CourseCard = forwardRef<HTMLDivElement, CourseCardProps>(
  (
    {
      course,
      className,
      showDots = false,
      colored = false,
      dashed = false,
      type,
      loading,
      added,
      warning,
      onRemove,
      style,
      ...props
    },
    ref,
  ) => {
    const color = getColorByCourseCode(course.code as CourseCode);
    return (
      <div
        {...props}
        ref={ref}
        style={
          colored
            ? {
                backgroundColor: `color-mix(in srgb, ${color.tailwind} 10%, white)`,
                ...style,
              }
            : style
        }
        aria-disabled={loading || added || undefined}
        title={added ? "Already in your plan" : undefined}
        className={cn(
          "group relative bg-background rounded-md flex items-stretch overflow-hidden border-2 border-dap-border transition-all duration-200 hover:shadow-md hover:border-gray-300 cursor-pointer",
          dashed && "border-dashed",
          className,
          loading &&
            "opacity-50 cursor-not-allowed border-dap-border hover:shadow-none hover:border-dap-border",
          added && "cursor-default hover:shadow-none",
        )}
      >
        <div
          className={`w-6 flex items-center justify-center ${color.className} rounded-l-sm border-r-2 border-dap-border`}
        >
          {showDots ? (
            <DotsSixVerticalIcon
              size={18}
              weight="bold"
              className="text-white"
            />
          ) : null}
        </div>
        <div className="py-3 px-3 flex-1">
          <p
            className={cn(
              "font-semibold",
              "text-sm",
              colored ? "text-black" : "text-text",
            )}
          >
            {course.name}
          </p>
          <p className="text-gray-500 text-xs">{course.code}</p>
          {warning ? (
            <p
              title={warning.full}
              className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-600"
            >
              <WarningIcon size={14} weight="bold" className="shrink-0" />
              <span aria-hidden>{warning.short}</span>
              <span className="sr-only">{warning.full}</span>
            </p>
          ) : null}
        </div>
        {type === "add" ? (
          <div className="flex items-center justify-center px-3">
            {loading ? (
              <CircleNotchIcon size={24} className="text-text animate-spin" />
            ) : added ? (
              <CheckCircleIcon
                size={24}
                weight="fill"
                aria-label="Already in your plan"
                className="text-dap-plan-green-dark"
              />
            ) : (
              <PlusCircleIcon size={24} className="text-700" />
            )}
          </div>
        ) : null}
        {onRemove ? (
          <button
            type="button"
            aria-label={`Remove ${course.code}`}
            title="Remove course"
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onRemove();
            }}
            className="absolute top-1.5 right-1.5 rounded p-0.5 text-gray-500 opacity-0 transition-opacity hover:bg-black/5 hover:text-text focus-visible:opacity-100 group-hover:opacity-100 cursor-pointer"
          >
            <XIcon size={14} weight="bold" />
          </button>
        ) : null}
      </div>
    );
  },
);

CourseCard.displayName = "CourseCard";

export default CourseCard;
