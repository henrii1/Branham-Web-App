import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AltarPage, buildAltarDayMetadata } from "@/components/altar/altarPage";
import { isIsoDate } from "@/lib/altar/week";

interface PageProps {
  params: Promise<{ day: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { day } = await params;
  if (!isIsoDate(day)) return { title: "Not Found" };
  return buildAltarDayMetadata("en", day, true);
}

/** One day of the general-audience Family Altar. */
export default async function EnglishGeneralAltarDayPage({ params }: PageProps) {
  const { day } = await params;
  if (!isIsoDate(day)) notFound();
  return <AltarPage language="en" focusDay={day} general />;
}
