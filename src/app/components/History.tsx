import { RealtimeItem, TransportEvent } from '@openai/agents/realtime';
import { TextMessage } from './messages/TextMessage';
import { FunctionCallMessage } from './messages/FunctionCall';

export type HistoryProps = {
  history: RealtimeItem[];
  events: TransportEvent[];
};

export function History({ history, events }: HistoryProps) {
  // Find the index of the last AI message
  const lastAiMessageIndex = history.reduce((lastIndex, item, currentIndex) => {
    if (item.type === 'message' && item.role === 'assistant') {
      return currentIndex;
    }
    return lastIndex;
  }, -1);
  return (
    <div
      className="space-y-4 w-full"
      id="chatHistory"
    >
      {history.map((item, index) => {
        if (item.type === 'function_call') {
          return <FunctionCallMessage message={item} key={item.itemId} />;
        }

        if (item.type === 'mcp_call' || item.type === 'mcp_tool_call') {
          return <FunctionCallMessage message={item} key={item.itemId} />;
        }

        if (item.type === 'message') {
          const isLastAiMessage = index === lastAiMessageIndex && item.role === 'assistant';
          return (
            <TextMessage
              text={
                item.content.length > 0
                  ? item.content
                      .map((content) => {
                        if (
                          content.type === 'output_text' ||
                          content.type === 'input_text'
                        ) {
                          return content.text;
                        }
                        if (
                          content.type === 'input_audio' ||
                          content.type === 'output_audio'
                        ) {
                          return content.transcript ?? '';
                        }
                        return '';
                      })
                      .join('\n')
                  : ''
              }
              isUser={item.role === 'user'}
              showOrb={isLastAiMessage}
              events={events}
              key={item.itemId}
            />
          );
        }

        return null;
      })}
    </div>
  );
}
