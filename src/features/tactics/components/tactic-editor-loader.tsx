"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { TacticEditor } from "./tactic-editor";

// Konva needs the browser canvas: load the editor on the client only.
const Editor = dynamic(() => import("./tactic-editor").then((m) => m.TacticEditor), {
  ssr: false,
  loading: () => <div className="bg-surface aspect-[29/22] w-full animate-pulse rounded-md" />,
});

export function TacticEditorLoader(props: ComponentProps<typeof TacticEditor>) {
  return <Editor {...props} />;
}
