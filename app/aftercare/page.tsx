import { Suspense } from "react";
import AftercareClient from "./AftercareClient";
import { getAllAftercare, type Aftercare } from "@/lib/supabase/queries";

const STATIC_AFTERCARE: Aftercare[] = [
  {
    _id: "af1",
    title: "Phase 1: The First Few Days",
    stage: "Day 1-3",
    instructions: [
      "Keep original dressing on for 24 hours unless excessive fluid buildup.",
      "Wash with lukewarm water and unscented anti-bacterial soap.",
      "Pat dry with clean paper towel. Do not rub.",
      "Apply a very thin layer (sheen only) of recommended ointment.",
    ],
    warningNote: "Your new tattoo is an open wound. Keeping it clean is the most important thing you can do right now.",
  },
  {
    _id: "af2",
    title: "Phase 2: Healing & Peeling",
    stage: "Day 4-14",
    instructions: [
      "Switch to unscented, water-based lotion (Lubriderm/Aveeno).",
      "Apply 2-3 times daily or whenever the skin feels tight.",
      "Expect 'snake skin' peeling. This is normal skin healing.",
      "Hydrate from the inside. Drink plenty of water.",
    ],
    warningNote: "Peeling and itching are completely normal. Do not pick or scratch at the flakes.",
  },
  {
    _id: "af3",
    title: "Phase 3: Long Term Care",
    stage: "Long Term",
    instructions: [
      "Daily SPF 50+ is non-negotiable for sun exposure.",
      "Keep skin moisturized to maintain vibrance.",
      "Avoid direct harsh chemicals or exfoliants on the area.",
      "Contact the studio for a touch-up assessment after 4 weeks.",
    ],
    warningNote: "Sunlight is the enemy of tattoos. Always use sunscreen to keep the black dark and the colors bright.",
  },
];

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AftercarePage() {
  let aftercareList: Aftercare[] = [];

  try {
    aftercareList = await getAllAftercare();
    if (aftercareList.length === 0) {
      aftercareList = STATIC_AFTERCARE;
    }
  } catch {
    aftercareList = STATIC_AFTERCARE;
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <AftercareClient aftercareList={aftercareList} />
    </Suspense>
  );
}
