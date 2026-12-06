import { HStack, VStack } from "@/components/ui/stack";
import { CourseSearchPanel } from "@/features/course-search/course-search-panel";
import DegreeSidePanel from "@/features/dashboard/degree-side-panel";
import SemesterDropdowns from "./semester-dropdowns";

const MainContent = () => {
  return (
    <VStack className="min-w-0 flex-1 xl:w-[714px] xl:flex-none">
      <SemesterDropdowns />
    </VStack>
  );
};

const DegreePlannerPage = () => {
  return (
    <HStack fill gap={8} className="mx-auto w-full max-w-[1041px] items-start">
      <MainContent />
      <DegreeSidePanel searchPanel={<CourseSearchPanel />} />
    </HStack>
  );
};

export default DegreePlannerPage;
