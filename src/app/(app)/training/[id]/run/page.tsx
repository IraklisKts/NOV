import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/features/training/server/queries";
import { SessionRunner } from "@/features/training/components/session-runner";

export async function generateMetadata() {
  return { title: (await getTranslations("run"))("title") };
}

/** Poolside session mode: the session plan, block by block, with a timer. */
export default async function RunSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [t, session] = await Promise.all([getTranslations(), getSession(id)]);
  if (!session) notFound();
  const supabase = await createClient();
  const { data: blocks } = await supabase
    .from("session_blocks")
    .select("title, minutes, notes, drill:drills(name, objective, instructions)")
    .eq("session_id", id)
    .order("position");

  return (
    <SessionRunner
      title={session.title ?? t("training.title")}
      backHref={`/training/${id}`}
      blocks={(blocks ?? []).map((b) => ({
        title: b.title,
        minutes: b.minutes,
        notes: b.notes,
        drill: b.drill ? { name: b.drill.name, objective: b.drill.objective, instructions: b.drill.instructions ?? [] } : null,
      }))}
    />
  );
}
