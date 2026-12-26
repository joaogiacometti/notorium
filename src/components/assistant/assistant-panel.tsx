"use client";

import {
  ArrowClockwiseIcon,
  NotePencilIcon,
  SidebarSimpleIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import { AssistantBypassIndicator } from "@/components/assistant/assistant-bypass-indicator";
import { AssistantComposer } from "@/components/assistant/assistant-composer";
import { AssistantMessageList } from "@/components/assistant/assistant-message-list";
import { AssistantPanelFrame } from "@/components/assistant/assistant-panel-frame";
import {
  type AssistantWorkspace,
  useAssistantWorkspace,
} from "@/components/assistant/assistant-workspace-context";
import { Button } from "@/components/ui/button";
import {
  describeStudyContext,
  isSelectionContext,
} from "@/features/assistant/study-context";
import { isAssistantReplyInFlight } from "@/features/assistant/utils";
import { readAssistantErrorMessage } from "@/lib/ai/chat-error";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

const dangerTone = getStatusToneClasses("danger");

interface AssistantPanelProps {
  /** Hides the panel; the launcher keeps it mounted, so the chat survives. */
  onMinimize: () => void;
}

/**
 * Chat panel backed by the shared workspace. The conversation is
 * never saved, and "New chat" clears it. Minimize (or a header launcher)
 * hides the panel without clearing it. Flashcard outcomes are recorded on
 * their tool call without sending a turn, so they reach the model with the
 * user's next message instead of spending an assistant reply.
 *
 * @example
 * <AssistantPanel onMinimize={() => setOpen(false)} />
 */
export function AssistantPanel(props: Readonly<AssistantPanelProps>) {
  const workspace = useAssistantWorkspace();
  return workspace ? (
    <AssistantConversationPanel {...props} workspace={workspace} />
  ) : null;
}

interface AssistantConversationPanelProps extends AssistantPanelProps {
  workspace: AssistantWorkspace;
}

function AssistantConversationPanel({
  workspace,
  onMinimize,
}: Readonly<AssistantConversationPanelProps>) {
  const { chat } = workspace;
  const busy = isAssistantReplyInFlight(chat.status);
  return (
    <AssistantPanelFrame
      actions={
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={workspace.reset}
            disabled={chat.messages.length === 0}
            aria-label="New chat"
          >
            <NotePencilIcon aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onMinimize}
            aria-label="Minimize assistant"
            aria-controls="study-assistant-panel"
          >
            <SidebarSimpleIcon
              aria-hidden
              weight="fill"
              className="size-4.5 -scale-x-100"
            />
          </Button>
        </div>
      }
    >
      {workspace.bypassLearning ? (
        <AssistantBypassIndicator
          onTurnOn={() => workspace.setBypassLearning(false)}
        />
      ) : null}
      {workspace.editor ? (
        <p className="border-b px-4 py-2 text-xs text-muted-foreground">
          Using current flashcard draft
        </p>
      ) : null}
      {!workspace.editor && workspace.context ? (
        <div className="flex items-center gap-2 border-b px-4 py-2 text-xs text-muted-foreground">
          <p
            className="min-w-0 flex-1 truncate"
            title={describeStudyContext(workspace.context)}
          >
            {describeStudyContext(workspace.context)}
          </p>
          {isSelectionContext(workspace.context) ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="-my-1 shrink-0"
              aria-label="Stop using selection"
              onClick={workspace.clearContextSelection}
            >
              <XIcon aria-hidden weight="bold" />
            </Button>
          ) : null}
        </div>
      ) : null}
      {workspace.notice ? (
        <p role="status" className="px-4 py-2 text-xs text-muted-foreground">
          {workspace.notice}
        </p>
      ) : null}
      {workspace.pending || workspace.documents.pending ? (
        <p role="status" className="px-4 py-2 text-xs text-muted-foreground">
          {workspace.documents.pending
            ? "Review suggested changes in the document."
            : "Review suggested changes in the editor."}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="lg:hidden"
            onClick={onMinimize}
          >
            Back to editor
          </Button>
        </p>
      ) : null}
      <AssistantMessageList
        messages={chat.messages}
        status={chat.status}
        proposals={workspace.proposals}
        onAnswer={(text) => workspace.send(text)}
        onOpenLibraryHit={() => minimizeOnCompactLayout(onMinimize)}
      />
      {chat.error ? (
        <div
          role="alert"
          className={cn(
            "flex items-center gap-2 border-t px-4 py-2 text-xs",
            dangerTone.bg,
            dangerTone.text,
          )}
        >
          <p className="flex-1">{readAssistantErrorMessage(chat.error)}</p>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => void workspace.send()}
          >
            <ArrowClockwiseIcon aria-hidden />
            Retry
          </Button>
        </div>
      ) : null}
      <AssistantComposer
        busy={busy}
        value={workspace.composerDraft}
        onValueChange={workspace.setComposerDraft}
        onSend={(text) => workspace.send(text)}
        focusRequest={workspace.open ? workspace.composerFocusRequest + 1 : 0}
        onStop={() => void chat.stop()}
        onNewChat={workspace.reset}
        chatEmpty={chat.messages.length === 0}
        bypassActive={workspace.bypassLearning}
        onBypass={() => workspace.setBypassLearning(true)}
      />
    </AssistantPanelFrame>
  );
}

// Below `lg` the chat covers the page, so an opened search result would load
// hidden behind it; wider layouts keep the chat beside the page.
function minimizeOnCompactLayout(onMinimize: () => void): void {
  if (!window.matchMedia("(min-width: 64rem)").matches) onMinimize();
}
