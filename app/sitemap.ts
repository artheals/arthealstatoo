import type { MetadataRoute } from "next";
import { STATIC_HEALING_PROJECTS } from "@/lib/healing-content";
import { getSiteUrl } from "@/lib/site-url";
import { getAllHealingProjects } from "@/lib/supabase/queries";
import type { HealingProject } from "@/types/supabase";

export const dynamic = "force-dynamic";

function parsePublishedDate(value: string | undefined, fallback: Date): Date {
  if (!value) return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: siteUrl,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/gallery`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/inquire`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/healing-projects`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${siteUrl}/artists`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/studio`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/aftercare`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
  ];

  let projects: HealingProject[] = [];
  try {
    const liveProjects = await getAllHealingProjects();
    projects = liveProjects.length > 0 ? liveProjects : STATIC_HEALING_PROJECTS;
  } catch (error) {
    console.error("[sitemap] Failed to fetch healing projects:", error);
    projects = STATIC_HEALING_PROJECTS;
  }

  const seenUrls = new Set(staticRoutes.map((entry) => entry.url));
  const projectRoutes: MetadataRoute.Sitemap = [];

  for (const project of projects) {
    const rawSlug = project.slug?.current?.trim().replace(/^\/+|\/+$/g, "");
    if (!rawSlug) continue;

    const url = `${siteUrl}/healing-projects/${encodeURIComponent(rawSlug)}`;
    if (seenUrls.has(url)) continue;
    seenUrls.add(url);

    projectRoutes.push({
      url,
      lastModified: parsePublishedDate(project.publishedAt, now),
      changeFrequency: "monthly",
      priority: 0.75,
    });
  }

  return [...staticRoutes, ...projectRoutes];
}
