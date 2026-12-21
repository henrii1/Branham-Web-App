import type { Metadata } from "next";
import { HomePage, buildHomeMetadata } from "@/components/home/HomePage";
import { ChatPage, buildChatMetadata } from "@/components/chat/ChatPage";
import { fetchHomeData } from "@/lib/site/homeData";
import { fetchHomeVideos } from "@/lib/site/youtube";
import { fetchPodcast } from "@/lib/site/podcast";
import { FEATURES } from "@/lib/site/site";

export const metadata: Metadata = FEATURES.homePage ? buildHomeMetadata("en") : buildChatMetadata();

/**
 * Biblevangel: the home page (evangelism first); a first visit whose browser
 * is French or Spanish is sent to /fr or /es by the middleware, and the chat
 * lives at /chat. BranhamSermons.ai: the chat (sermon search) is the home page.
 */
export default async function Home({ searchParams }: { searchParams: Promise<{ welcomeEmail?: string; mode?: string }> }) {
  if (!FEATURES.homePage) {
    const { welcomeEmail, mode } = await searchParams;
    return <ChatPage welcomeEmail={welcomeEmail} mode={mode} />;
  }
  const [data, videos, podcast] = await Promise.all([fetchHomeData("en"), fetchHomeVideos(), fetchPodcast("en")]);
  return <HomePage lang="en" data={data} videos={videos} podcast={podcast} />;
}
