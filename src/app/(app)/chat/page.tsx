import { ChatPage, buildChatMetadata } from "@/components/chat/ChatPage";

export const metadata = buildChatMetadata();

export default async function ChatRoute({ searchParams }: { searchParams: Promise<{ welcomeEmail?: string; mode?: string }> }) {
  const { welcomeEmail, mode } = await searchParams;
  return <ChatPage welcomeEmail={welcomeEmail} mode={mode} />;
}
