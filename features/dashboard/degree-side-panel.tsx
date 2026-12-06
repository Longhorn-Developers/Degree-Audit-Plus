import { VStack } from "@/components/ui/stack";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import DegreeCompletionDonut from "./degree-completion-donut";

interface DegreeSidePanelProps {
  searchPanel: ReactNode;
  children?: ReactNode;
}

const COMPACT_RAIL_QUERY = "(max-height: 900px)";

function useCompactRail() {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia(COMPACT_RAIL_QUERY);
    const update = () => setCompact(mediaQuery.matches);

    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, []);

  return compact;
}

export default function DegreeSidePanel({
  searchPanel,
  children,
}: DegreeSidePanelProps) {
  const compactRail = useCompactRail();

  return (
    <VStack
      className="w-full shrink-0 self-start bg-background sticky top-0 xl:w-[295px]"
      y="stretch"
      x="center"
    >
      <DegreeCompletionDonut size={compactRail ? 220 : 280} />
      <div
        className={`w-full ${compactRail ? "mt-4" : "mt-10"} rounded-lg border border-gray-200 bg-background p-5 transition-[border-color,background-color,box-shadow] duration-700 has-[[data-highlighted]]:border-dap-orange has-[[data-highlighted]]:ring-1 has-[[data-highlighted]]:ring-dap-orange has-[[data-highlighted]]:bg-dap-orange/5`}
      >
        {searchPanel}
      </div>
      {children}
    </VStack>
  );
}
