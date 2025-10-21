"use client";

import { useRef } from "react";
import { useTranscript } from "@/app/contexts/TranscriptContext";
import { useEvent } from "@/app/contexts/EventContext";
import { RealtimeItem } from '@openai/agents/realtime';

// Type for message content arrays
type MessageContent = {
  type: 'input_text' | 'output_text' | 'input_audio' | 'output_audio' | 'function_call';
  text?: string;
  transcript?: string;
  name?: string;
  arguments?: string;
};

export function useHandleSessionHistory() {
  const {
    transcriptItems,
    addTranscriptBreadcrumb,
    addTranscriptMessage,
    updateTranscriptMessage,
    updateTranscriptItem,
  } = useTranscript();

  const { logServerEvent } = useEvent();

  /* ----------------------- helpers ------------------------- */

  const extractMessageText = (content: MessageContent[] = []): string => {
    if (!Array.isArray(content)) return "";

    return content
      .map((c) => {
        if (!c || typeof c !== "object") return "";
        // Text types use .text property
        if (c.type === "input_text" || c.type === "output_text") {
          return c.text ?? "";
        }
        // Audio types use .transcript property
        if (c.type === "input_audio" || c.type === "output_audio") {
          return c.transcript ?? "";
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  };

  const extractFunctionCallByName = (name: string, content: MessageContent[] = []): MessageContent | undefined => {
    if (!Array.isArray(content)) return undefined;
    return content.find((c) => c.type === 'function_call' && c.name === name);
  };

  const maybeParseJson = (val: unknown) => {
    if (typeof val === 'string') {
      try {
        return JSON.parse(val);
      } catch {
        console.warn('Failed to parse JSON:', val);
        return val;
      }
    }
    return val;
  };

  const extractLastAssistantMessage = (history: RealtimeItem[] = []): RealtimeItem | undefined => {
    if (!Array.isArray(history)) return undefined;
    // Iterate backwards without mutating the array
    for (let i = history.length - 1; i >= 0; i--) {
      const item = history[i];
      if (item.type === 'message' && item.role === 'assistant') {
        return item;
      }
    }
    return undefined;
  };

  const extractModeration = (obj: unknown): unknown => {
    const o = obj as Record<string, unknown>;
    if (o && typeof o === 'object') {
      if ('moderationCategory' in o) return o;
      if ('outputInfo' in o) return extractModeration(o.outputInfo);
      if ('output' in o) return extractModeration(o.output);
      if ('result' in o) return extractModeration(o.result);
    }
    return undefined;
  };

  // Temporary helper until the guardrail_tripped event includes the itemId in the next version of the SDK
  const sketchilyDetectGuardrailMessage = (text: string) => {
    return text.match(/Failure Details: (\{.*?\})/)?.[1];
  };

  /* ----------------------- event handlers ------------------------- */

  function handleAgentToolStart(details: unknown, _agent: unknown, functionCall: unknown) {
    const fc = functionCall as { name?: string };
    const d = details as { context?: { history?: MessageContent[] } };
    const lastFunctionCall = extractFunctionCallByName(fc.name || '', d?.context?.history || []);
    const function_name = lastFunctionCall?.name;
    const function_args = lastFunctionCall?.arguments;

    addTranscriptBreadcrumb(
      `function call: ${function_name}`,
      function_args ? JSON.parse(function_args) : undefined
    );
  }
  function handleAgentToolEnd(details: unknown, _agent: unknown, _functionCall: unknown, result: unknown) {
    const fc = _functionCall as { name?: string };
    const d = details as { context?: { history?: MessageContent[] } };
    const lastFunctionCall = extractFunctionCallByName(fc.name || '', d?.context?.history || []);
    addTranscriptBreadcrumb(
      `function call result: ${lastFunctionCall?.name}`,
      maybeParseJson(result)
    );
  }

  function handleHistoryAdded(item: RealtimeItem) {
    if (!item || item.type !== 'message') return;

    const messageItem = item as { itemId?: string; role?: string; content?: MessageContent[] };
    const { itemId, role, content = [] } = messageItem;
    if (itemId && role) {
      const isUser = role === "user";
      let text = extractMessageText(content as MessageContent[]);

      if (isUser && !text) {
        text = "[Transcribing...]";
      }

      // If the guardrail has been tripped, this message is a message that gets sent to the 
      // assistant to correct it, so we add it as a breadcrumb instead of a message.
      const guardrailMessage = sketchilyDetectGuardrailMessage(text);
      if (guardrailMessage) {
        const failureDetails = JSON.parse(guardrailMessage);
        addTranscriptBreadcrumb('Output Guardrail Active', { details: failureDetails });
      } else {
        addTranscriptMessage(itemId, role as "user" | "assistant", text);
      }
    }
  }

  function handleHistoryUpdated(items: RealtimeItem[]) {
    items.forEach((item) => {
      if (!item || item.type !== 'message') return;

      const messageItem = item as { itemId?: string; content?: MessageContent[] };
      const { itemId, content = [] } = messageItem;

      const text = extractMessageText(content as MessageContent[]);

      if (text) {
        updateTranscriptMessage(itemId || '', text, false);
      }
    });
  }

  function handleTranscriptionDelta(item: RealtimeItem) {
    const transcriptItem = item as { item_id?: string; delta?: string };
    const itemId = transcriptItem.item_id;
    const deltaText = transcriptItem.delta || "";
    if (itemId) {
      updateTranscriptMessage(itemId, deltaText, true);
    }
  }

  function handleTranscriptionCompleted(item: RealtimeItem) {
    // History updates don't reliably end in a completed item,
    // so we need to handle finishing up when the transcription is completed.
    const transcriptData = item as { item_id?: string; transcript?: string };
    const itemId = transcriptData.item_id;
    const finalTranscript =
        !transcriptData.transcript || transcriptData.transcript === "\n"
        ? "[inaudible]"
        : transcriptData.transcript;
    if (itemId) {
      updateTranscriptMessage(itemId, finalTranscript, false);
      // Use the ref to get the latest transcriptItems
      const transcriptItem = transcriptItems.find((i) => i.itemId === itemId);
      updateTranscriptItem(itemId, { status: 'DONE' });

      // If guardrailResult still pending, mark PASS.
      if (transcriptItem?.guardrailResult?.status === 'IN_PROGRESS') {
        updateTranscriptItem(itemId, {
          guardrailResult: {
            status: 'DONE',
            category: 'NONE',
            rationale: '',
          },
        });
      }
    }
  }

  function handleGuardrailTripped(details: unknown, _agent: unknown, guardrail: unknown) {
    const g = guardrail as { result?: { output?: { outputInfo?: unknown } } };
    const moderation = extractModeration(g?.result?.output?.outputInfo);
    logServerEvent({ type: 'guardrail_tripped', payload: moderation });

    // find the last assistant message in details.context.history
    const d = details as { context?: { history?: RealtimeItem[] } };
    const lastAssistant = extractLastAssistantMessage(d?.context?.history || []);

    if (lastAssistant && moderation) {
      const mod = moderation as { moderationCategory?: string; moderationRationale?: string; testText?: string };
      const category = mod.moderationCategory ?? 'NONE';
      const rationale = mod.moderationRationale ?? '';
      const offendingText: string | undefined = mod?.testText;

      const messageItem = lastAssistant as { itemId?: string };
      updateTranscriptItem(messageItem.itemId || '', {
        guardrailResult: {
          status: 'DONE',
          category: category as "OFFENSIVE" | "OFF_BRAND" | "VIOLENCE" | "NONE",
          rationale,
          testText: offendingText,
        },
      });
    }
  }

  const handlersRef = useRef({
    handleAgentToolStart,
    handleAgentToolEnd,
    handleHistoryUpdated,
    handleHistoryAdded,
    handleTranscriptionDelta,
    handleTranscriptionCompleted,
    handleGuardrailTripped,
  });

  // Keep ref synchronized with latest handler implementations (prevents stale closures)
  // Handlers recreate on every render with fresh closures to context values
  handlersRef.current = {
    handleAgentToolStart,
    handleAgentToolEnd,
    handleHistoryUpdated,
    handleHistoryAdded,
    handleTranscriptionDelta,
    handleTranscriptionCompleted,
    handleGuardrailTripped,
  };

  return handlersRef;
}