'use client';
import {
  RealtimeItem,
  OutputGuardrailTripwireTriggered,
  TransportEvent,
} from '@openai/agents/realtime';
import { History } from '@/app/components/History';
import { Button } from '@/app/components/ui/Button';
import { useEffect, useState } from 'react';

export type AppProps = {
  title?: string;
  isConnected: boolean;
  isMuted: boolean;
  toggleMute: () => void;
  connect: () => void;
  history?: RealtimeItem[];
  // Using 'any' to match OpenAI SDK pattern - guardrail metadata varies by implementation
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  outputGuardrailResult?: OutputGuardrailTripwireTriggered<any> | null;
  events: TransportEvent[];
  mcpTools?: string[];
  userText?: string;
  setUserText?: (text: string) => void;
  onSendText?: () => void;
  showDebug?: boolean;
  showDebugButton?: boolean;
  onTitleClick?: () => void;
};

export function App({
  title = 'Personal Assistant',
  isConnected,
  isMuted,
  toggleMute,
  connect,
  history,
  outputGuardrailResult,
  events,
  mcpTools = [],
  userText = '',
  setUserText,
  onSendText,
  showDebug = false,
  showDebugButton = false,
  onTitleClick,
}: AppProps) {
  const [mounted, setMounted] = useState(false);
  const [showDebugLocal, setShowDebugLocal] = useState(false);
  useEffect(() => setMounted(true), []);

  // Use passed showDebug if provided, otherwise use local state
  const debugVisible = showDebug || showDebugLocal;
  return (
    <div className="min-h-screen bg-[#1a1a1a] text-[#ececec]">
      <div className="max-w-4xl mx-auto px-4 py-4">
        <header className="flex justify-between items-center pb-6 border-b border-[#404040]">
          <h1
            className="text-xl font-semibold cursor-pointer select-none"
            onClick={onTitleClick}
          >
            {title}
          </h1>
          <div className="flex gap-2">
            {showDebugButton && (
              <Button
                onClick={() => setShowDebugLocal(!showDebugLocal)}
                variant="outline"
                className="text-sm text-[#ececec]"
              >
                Debug
              </Button>
            )}
            {isConnected && (
              <Button
                onClick={toggleMute}
                variant={isMuted ? 'primary' : 'outline'}
                className="text-sm text-[#ececec]"
              >
                {isMuted ? 'Unmute' : 'Mute'}
              </Button>
            )}
            <Button
              onClick={connect}
              variant={isConnected ? 'stop' : 'primary'}
              className="text-sm text-[#ececec]"
            >
              {isConnected ? 'Disconnect' : 'Connect'}
            </Button>
          </div>
        </header>
        {/* Main Chat Area */}
        <main className="py-6">
          <div className="max-w-3xl mx-auto">
            {outputGuardrailResult && (
              <div className="mb-4 p-3 border border-[#404040] rounded-lg bg-[#2f2f2f] text-sm">
                <span className="font-semibold">Guardrail:</span>{' '}
                {outputGuardrailResult?.message ||
                  JSON.stringify(outputGuardrailResult)}
              </div>
            )}

            {history && history.length > 0 ? (
              <History history={history} />
            ) : (
              <div className="flex items-center justify-center py-12">
                <div className="max-w-2xl mx-auto text-center">
                  <h2 className="text-lg font-medium mb-6 text-[#ececec]">What can I help with?</h2>

                  {/* Getting Started Bubble */}
                  <div className="mb-6 p-4 bg-[#2f2f2f] border border-[#404040] rounded-lg text-left">
                    <div className="text-sm text-[#ececec] font-medium mb-1">Getting Started</div>
                    <div className="text-sm text-[#a0a0a0]">
                      Press &quot;Connect&quot; and say hello to start the conversation
                    </div>
                  </div>

                  {/* Example Usage Bubbles */}
                  <div className="space-y-3">
                    <div className="text-sm text-[#a0a0a0] mb-4">Try asking me to:</div>

                    <div className="p-3 bg-[#2f2f2f]/50 border border-[#404040]/50 rounded-lg text-left hover:bg-[#2f2f2f] hover:border-[#404040] transition-colors cursor-pointer">
                      <div className="text-sm text-[#ececec]">&quot;Call my gym at [phone number] and cancel my membership&quot;</div>
                    </div>

                    <div className="p-3 bg-[#2f2f2f]/50 border border-[#404040]/50 rounded-lg text-left hover:bg-[#2f2f2f] hover:border-[#404040] transition-colors cursor-pointer">
                      <div className="text-sm text-[#ececec]">&quot;Call this auto shop at [phone number] and ask about oil change pricing&quot;</div>
                    </div>

                    <div className="p-3 bg-[#2f2f2f]/50 border border-[#404040]/50 rounded-lg text-left hover:bg-[#2f2f2f] hover:border-[#404040] transition-colors cursor-pointer">
                      <div className="text-sm text-[#ececec]">&quot;Look up [pizza/coffee/sushi] places near me&quot;</div>
                    </div>

                    <div className="p-3 bg-[#2f2f2f]/50 border border-[#404040]/50 rounded-lg text-left hover:bg-[#2f2f2f] hover:border-[#404040] transition-colors cursor-pointer">
                      <div className="text-sm text-[#ececec]">&quot;Prank call my friend at [phone number] and tell him he won a Tesla robot&quot;</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Text Input */}
            {isConnected && (
              <div className="mt-6 flex gap-2">
                <input
                  type="text"
                  value={userText}
                  onChange={(e) => setUserText?.(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && onSendText) {
                      onSendText();
                    }
                  }}
                  placeholder="Type a message..."
                  className="flex-1 px-4 py-2 bg-[#2f2f2f] border border-[#404040] rounded-lg text-[#ececec] placeholder-[#a0a0a0] focus:outline-none focus:border-[#606060]"
                  disabled={!isConnected}
                />
                <Button
                  onClick={onSendText}
                  disabled={!isConnected || !userText.trim()}
                  variant="primary"
                  className="px-6 text-sm text-gray-900"
                >
                  Send
                </Button>
              </div>
            )}
          </div>
        </main>

        {/* Debug Panels - Hidden by Default */}
        {debugVisible && mounted && (
          <div className="border-t border-[#404040] pt-6 mt-6">
            <div className="grid gap-4 md:grid-cols-2">
              {/* MCP Tools */}
              <div className="p-4 border border-[#404040] rounded-lg bg-[#2f2f2f]">
                <h3 className="text-sm font-semibold mb-3">MCP Tools</h3>
                {mcpTools.length === 0 ? (
                  <p className="text-xs text-[#a0a0a0]">None</p>
                ) : (
                  <ul className="space-y-1">
                    {mcpTools.map((name) => (
                      <li className="text-xs" key={name}>
                        {name}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Raw Events */}
              <div className="p-4 border border-[#404040] rounded-lg bg-[#2f2f2f]">
                <h3 className="text-sm font-semibold mb-3">Raw Events</h3>
                <div className="max-h-64 overflow-y-auto text-xs">
                  {events.slice(-10).map((event, index) => (
                    <details key={index} className="mb-2">
                      <summary className="cursor-pointer text-[#a0a0a0] hover:text-[#ececec]">
                        {event.type}
                      </summary>
                      <pre className="mt-1 p-2 bg-[#1a1a1a] rounded text-[10px] overflow-x-auto">
                        {JSON.stringify(event, null, 2)}
                      </pre>
                    </details>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
