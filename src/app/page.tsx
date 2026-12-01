"use client";

import AppShell from "@/components/layout/AppShell";
import { WorkspaceProvider } from "@/components/workspace/workspace-context";

export default function Home() {
  return (
    <WorkspaceProvider>
      <AppShell />
    </WorkspaceProvider>
  );
}
