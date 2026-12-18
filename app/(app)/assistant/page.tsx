import { getData } from "@/lib/data";
import { Chat } from "@/components/chat";

export const metadata = { title: "المساعد الذكي" };

export default async function AssistantPage() {
  const d = await getData();
  return <Chat name={d.displayName} enabled={!!process.env.ANTHROPIC_API_KEY} />;
}
