"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { LivePad } from "./live-pad";

// The live pad uses this device's storage (offline queue): render it in the browser only.
const Pad = dynamic(() => import("./live-pad").then((m) => m.LivePad), {
  ssr: false,
  loading: () => <div className="bg-surface h-96 w-full animate-pulse rounded-lg" />,
});

export function LivePadLoader(props: ComponentProps<typeof LivePad>) {
  return <Pad {...props} />;
}
