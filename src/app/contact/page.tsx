import { notFound } from "next/navigation";
import { ContactPage, buildContactMetadata } from "@/components/site/ContactPage";
import { FEATURES } from "@/lib/site/site";

export const metadata = buildContactMetadata("en");

export default function Contact() {
  if (!FEATURES.contactForm) notFound();
  return <ContactPage lang="en" />;
}
