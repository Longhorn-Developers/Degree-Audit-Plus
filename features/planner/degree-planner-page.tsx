import { VStack } from "@/components/ui/stack";
import SemesterDropdowns from "./semester-dropdowns";

const DegreePlannerPage = () => {
  return (
    <VStack className="w-full">
      <SemesterDropdowns />
    </VStack>
  );
};

export default DegreePlannerPage;
