"use client";

import dynamic from "next/dynamic";

// The Console creates its workspace API client from the browser's origin.
export const CreativeStudio = dynamic(() => import("./workspace-console"), {
  ssr: false,
});
