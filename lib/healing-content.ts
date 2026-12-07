import type { HealingProject } from "@/types/supabase";

export const STATIC_HEALING_PROJECTS: HealingProject[] = [
  {
    _id: "hp1",
    title: "Healing Projects.",
    subtitle: "January 30 • 4 min read • Studio Journal",
    slug: { current: "healing-projects" },
    coverImage: "/images/healing-projects-editorial.png",
    cover_image_url: "/images/healing-projects-editorial.png",
    excerpt:
      "Life lately has felt like a collection of small, quiet turning points — moments that asked us to slow down, listen, and let the body speak what the mind had been too afraid to say.",
    content: [
      "Every piece we ink at Art Heals begins long before the stencil touches skin. For many of the people who sit in our Kathmandu studio, a tattoo is not just an ornament — it is a closing chapter, a way of reclaiming a scar, or a quiet memorial carried forward.",
      "Our Healing Projects series documents these moments with care and consent: the conversations in consultation, the anatomical drawing process, and the quiet shift that happens when someone looks in the mirror and sees art where pain used to live.",
      "Whether you are marking a milestone, transforming an old scar, or commissioning a deeply personal custom composition, our artists hold space for the story behind the piece."
    ],
    publishedAt: "2026-01-30",
  },
  {
    _id: "hp2",
    title: "Sacred Geometry & Anatomical Alignment",
    subtitle: "February 04 • 5 min read • Craft & Ritual",
    slug: { current: "sacred-geometry-anatomical-alignment" },
    coverImage: "/images/studio/sanctuary-architectural.png",
    cover_image_url: "/images/studio/sanctuary-architectural.png",
    excerpt:
      "Exploring how sacred geometric patterns align with natural muscle flow to create permanence that moves organically with the human form.",
    content: [
      "Geometry on paper is static; geometry on skin lives and breathes. When designing sacred patterns for shoulders, spines, or forearms, we study natural posture, muscle movement, and proportion before finalizing a single line.",
      "Balanced negative space allows fine linework to age gracefully over decades while giving the composition calm visual weight rather than visual noise.",
      "During your studio consultation, we map placements directly onto your body so the finished piece feels like it always belonged there."
    ],
    publishedAt: "2026-02-04",
  },
];

/**
 * Extracts clean paragraph strings from HealingProject.content (supports string[],
 * plain string, { paragraphs: string[] }, or legacy Portable Text blocks).
 */
export function extractHealingParagraphs(content: unknown): string[] {
  if (!content) return [];

  if (typeof content === "string") {
    return content
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);
  }

  if (Array.isArray(content)) {
    const paragraphs: string[] = [];
    for (const item of content) {
      if (typeof item === "string") {
        const trimmed = item.trim();
        if (trimmed) paragraphs.push(trimmed);
      } else if (item && typeof item === "object") {
        const block = item as { children?: Array<{ text?: string }>; text?: string };
        if (Array.isArray(block.children)) {
          const joined = block.children
            .map((c) => (typeof c?.text === "string" ? c.text : ""))
            .join("")
            .trim();
          if (joined) paragraphs.push(joined);
        } else if (typeof block.text === "string" && block.text.trim()) {
          paragraphs.push(block.text.trim());
        }
      }
    }
    return paragraphs;
  }

  if (typeof content === "object") {
    const obj = content as { paragraphs?: unknown };
    if (Array.isArray(obj.paragraphs)) {
      return extractHealingParagraphs(obj.paragraphs);
    }
  }

  return [];
}

/**
 * Converts stored HealingProject.content into textarea-editable plain text.
 */
export function healingContentToPlainText(content: unknown): string {
  return extractHealingParagraphs(content).join("\n\n");
}

/**
 * Serializes textarea plain text into a clean JSON string[] for Postgres jsonb.
 */
export function plainTextToHealingContent(raw: string): string[] | null {
  const paragraphs = raw
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return paragraphs.length > 0 ? paragraphs : null;
}
