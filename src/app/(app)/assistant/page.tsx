import { getTranslations } from "next-intl/server";
import { Alert, PageHeader } from "@/components/ui/display";
import { getUserContext } from "@/lib/auth/context";
import { AssistantChat } from "@/features/assistant/components/assistant-chat";
import { ENABLED_CONTEXTS, isEnabledContext, type AssistantContext } from "@/features/assistant/domain/contexts";
import { toChatItems } from "@/features/assistant/domain/stored";
import { getConversation, isAssistantEnabled, listConversations } from "@/features/assistant/server/queries";

export async function generateMetadata() {
  return { title: (await getTranslations("assistant"))("title") };
}

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ c?: string; context?: string }> }) {
  const [t, ctx, sp, enabled] = await Promise.all([
    getTranslations("assistant"),
    getUserContext(),
    searchParams,
    isAssistantEnabled(),
  ]);
  const isStaff = ctx.teamSeasons.length > 0 || ctx.organizations.some((o) => o.isAdmin);

  if (!enabled || !isStaff) {
    return (
      <>
        <PageHeader title={t("title")} description={t("subtitle")} />
        <Alert tone="info" title={t(enabled ? "noAccessTitle" : "disabledTitle")}>
          {t(enabled ? "noAccess" : "disabled")}
        </Alert>
      </>
    );
  }

  const id = sp.c && /^[0-9a-f-]{36}$/i.test(sp.c) ? sp.c : null;
  const [conversation, conversations] = await Promise.all([id ? getConversation(id) : null, listConversations()]);
  const requested = sp.context && isEnabledContext(sp.context) ? sp.context : null;
  const stored = conversation && isEnabledContext(conversation.context) ? (conversation.context as AssistantContext) : null;

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <AssistantChat
        key={conversation?.id ?? "new"}
        conversationId={conversation?.id ?? null}
        initialItems={conversation ? toChatItems(conversation.messages) : []}
        initialContext={requested ?? stored ?? ENABLED_CONTEXTS[0]!}
        conversations={conversations}
      />
    </>
  );
}
