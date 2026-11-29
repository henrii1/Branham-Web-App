import type { Metadata } from "next";
import { AltarPage, buildAltarMetadata } from "@/components/altar/altarPage";

export const metadata: Metadata = buildAltarMetadata("en", true);

/** The Family Altar for a general audience (lib/altar/general.ts). */
export default function EnglishGeneralAltarPage() {
  return <AltarPage language="en" general />;
}
