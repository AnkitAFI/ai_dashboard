"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { captureAttributionFromUrl } from "@/lib/attribution";

export default function AttributionCapture() {
  const pathname = usePathname();

  useEffect(() => {
    captureAttributionFromUrl();
  }, [pathname]);

  return null;
}
