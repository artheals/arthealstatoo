import { Suspense } from "react";
import HealingProjectsClient from "./HealingProjectsClient";
import { getAllHealingProjects, type HealingProject } from "@/lib/supabase/queries";
import { STATIC_HEALING_PROJECTS } from "@/lib/healing-content";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HealingProjectsPage() {
  let projects: HealingProject[] = [];

  try {
    projects = await getAllHealingProjects();
    if (projects.length === 0) {
      projects = STATIC_HEALING_PROJECTS;
    }
  } catch {
    projects = STATIC_HEALING_PROJECTS;
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <HealingProjectsClient projects={projects} />
    </Suspense>
  );
}
