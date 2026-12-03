import { Suspense } from "react";
import HealingProjectsClient from "./HealingProjectsClient";
import { getAllHealingProjects, type HealingProject } from "@/lib/supabase/queries";

const STATIC_PROJECTS: HealingProject[] = [
  {
    _id: "hp1",
    title: "Healing Projects.",
    subtitle: "January 30 • 7 minutes • Life Updates",
    slug: { current: "healing-projects" },
    excerpt: "Life lately has felt like a collection of small, quiet turning points — moments that asked me to slow down, listen, and let the body speak what the mind had been too afraid to say.",
    publishedAt: "2026-01-30",
  },
  {
    _id: "hp2",
    title: "Sacred Geometry & Anatomical Alignment",
    subtitle: "February 04 • 5 minutes • Craft & Ritual",
    slug: { current: "sacred-geometry-anatomical-alignment" },
    excerpt: "Exploring how sacred geometric patterns align with natural muscle flow to create permanence that moves organically with the human form.",
    publishedAt: "2026-02-04",
  },
];

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HealingProjectsPage() {
  let projects: HealingProject[] = [];

  try {
    projects = await getAllHealingProjects();
    if (projects.length === 0) {
      projects = STATIC_PROJECTS;
    }
  } catch {
    projects = STATIC_PROJECTS;
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <HealingProjectsClient projects={projects} />
    </Suspense>
  );
}
