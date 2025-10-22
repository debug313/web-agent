'use client';
import {
  RealtimeItem,
  OutputGuardrailTripwireTriggered,
  TransportEvent,
} from '@openai/agents/realtime';
import { History } from '@/app/components/History';
import { Button } from '@/app/components/ui/Button';
import { ParticleWaveOrb } from '@/app/components/ParticleWaveOrb';
import { AtmosphericBackground } from '@/app/components/AtmosphericBackground';
import { useEffect, useState, useRef } from 'react';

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
  onCameraClick?: () => void;
  onHistoryClick?: () => void;
  onNewChat?: () => void;
  tokenDisplay?: string;
};

export function App({
  title = 'Agent Alex',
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
  onCameraClick,
  onHistoryClick,
  onNewChat,
  tokenDisplay = 'Not signed in',  // Changed from 'Anonymous: 0/2000' - no anonymous users
}: AppProps) {
  const [mounted, setMounted] = useState(false);
  const [showDebugLocal, setShowDebugLocal] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (history && history.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [history]);

  // Use passed showDebug if provided, otherwise use local state
  const debugVisible = showDebug || showDebugLocal;

  return (
    <div className="fixed inset-0 flex flex-col bg-black text-[#ececec]">
      {/* Atmospheric Background Streaks */}
      <AtmosphericBackground />

      <div className="relative z-10 flex flex-col h-full max-w-4xl mx-auto w-full">
        {/* Header - Fixed at top */}
        <header className="flex-shrink-0 flex justify-between items-center px-4 py-4 border-b border-[#404040]/50 backdrop-blur-sm bg-black/30">
          <h1
            className="text-xl font-semibold cursor-pointer select-none"
            onClick={onTitleClick}
          >
            {title}
          </h1>
          <div className="flex gap-2 relative">
            {/* Menu button */}
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="p-2 rounded-lg bg-[#2f2f2f]/40 hover:bg-[#3a3a3a]/60 transition-colors"
              aria-label="Menu"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            {/* Dropdown menu */}
            {showMenu && (
              <div className="absolute top-12 right-0 bg-[#2f2f2f] border border-[#404040] rounded-lg shadow-lg z-50 min-w-[160px]">
                <button
                  onClick={() => { onHistoryClick?.(); setShowMenu(false); }}
                  className="block w-full px-4 py-3 text-left text-sm hover:bg-[#3a3a3a] transition-colors border-b border-[#404040]"
                >
                  Chat History
                </button>
                <button
                  onClick={() => { onNewChat?.(); setShowMenu(false); }}
                  className="block w-full px-4 py-3 text-left text-sm hover:bg-[#3a3a3a] transition-colors"
                >
                  New Chat
                </button>
              </div>
            )}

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
          </div>
        </header>

        {/* Particle Wave Orb - Fixed at top center, always visible */}
        {isConnected && (
          <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50">
            <ParticleWaveOrb events={events} isConnected={isConnected} />
          </div>
        )}

        {/* Messages Area - Fixed when disconnected, scrollable when connected */}
        <main className={`flex-1 min-h-0 px-4 pb-6 ${isConnected ? 'overflow-y-auto' : 'overflow-hidden'}`}>
          <div className="max-w-3xl mx-auto">
            {/* Spacer to prevent content from going under orb */}
            {isConnected && <div className="h-40" />}
            {outputGuardrailResult && (
              <div className="mb-4 p-3 border border-[#404040]/50 rounded-lg bg-[#2f2f2f]/30 backdrop-blur-sm text-sm">
                <span className="font-semibold">Guardrail:</span>{' '}
                {outputGuardrailResult?.message ||
                  JSON.stringify(outputGuardrailResult)}
              </div>
            )}

            {history && history.length > 0 ? (
              <>
                <History history={history} events={events} />
                <div ref={messagesEndRef} />
              </>
            ) : (
              <div className="flex items-center justify-center py-12">
                <div className="max-w-2xl mx-auto text-center">
                  <h2 className="text-lg font-medium mb-6 text-[#ececec]">What can I help with?</h2>

                  {/* Getting Started Bubble */}
                  <div className="mb-4 p-4 bg-[#2f2f2f]/30 backdrop-blur-sm border border-[#404040]/50 rounded-xl text-left shadow-lg shadow-purple-900/10">
                    <div className="text-sm text-[#ececec] font-medium mb-1">Getting Started</div>
                    <div className="text-sm text-[#a0a0a0]">
                      Press &quot;Connect&quot; and say hello to start the conversation
                    </div>
                  </div>

                  {/* Capabilities Section */}
                  <div className="mb-6 p-4 bg-[#2f2f2f]/20 backdrop-blur-sm border border-[#404040]/30 rounded-xl text-left">
                    <div className="text-sm text-[#ececec] font-medium mb-3">What I can do</div>
                    <div className="space-y-2 text-sm text-[#a0a0a0]">
                      <div className="flex items-start gap-2">
                        <span className="text-[#8B5CF6] mt-0.5">•</span>
                        <span>Make phone calls to any number</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-[#8B5CF6] mt-0.5">•</span>
                        <span>Search the web for businesses and information</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-[#8B5CF6] mt-0.5">•</span>
                        <span>Understand images via camera</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-[#8B5CF6] mt-0.5">•</span>
                        <span>Speak and understand multiple languages</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-[#8B5CF6] mt-0.5">•</span>
                        <span>Plan complex multi-step tasks</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Debug Panels - Scrollable with messages */}
          {debugVisible && mounted && (
            <div className="max-w-3xl mx-auto border-t border-[#404040] pt-6 mt-6">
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
        </main>

        {/* Example Prompts - Horizontal scroll above input */}
        {!isConnected && (
          <div className="flex-shrink-0 px-4 pb-3">
            <div className="max-w-3xl mx-auto">
              <div className="text-sm text-[#a0a0a0] mb-2">Try asking me to:</div>
              <div className="flex gap-3 overflow-x-auto pb-2">
                <div className="flex-shrink-0 p-3 bg-[#2f2f2f]/20 backdrop-blur-sm border border-[#404040]/30 rounded-xl hover:bg-[#2f2f2f]/40 hover:border-[#6366F1]/30 transition-all cursor-pointer min-w-[300px]">
                  <div className="text-sm text-[#ececec]">&quot;Call my gym at [phone number] and cancel my membership&quot;</div>
                </div>
                <div className="flex-shrink-0 p-3 bg-[#2f2f2f]/20 backdrop-blur-sm border border-[#404040]/30 rounded-xl hover:bg-[#2f2f2f]/40 hover:border-[#6366F1]/30 transition-all cursor-pointer min-w-[300px]">
                  <div className="text-sm text-[#ececec]">&quot;Call this auto shop at [phone number] and ask about oil change pricing&quot;</div>
                </div>
                <div className="flex-shrink-0 p-3 bg-[#2f2f2f]/20 backdrop-blur-sm border border-[#404040]/30 rounded-xl hover:bg-[#2f2f2f]/40 hover:border-[#6366F1]/30 transition-all cursor-pointer min-w-[300px]">
                  <div className="text-sm text-[#ececec]">&quot;Look up [pizza/coffee/sushi] places near me&quot;</div>
                </div>
                <div className="flex-shrink-0 p-3 bg-[#2f2f2f]/20 backdrop-blur-sm border border-[#404040]/30 rounded-xl hover:bg-[#2f2f2f]/40 hover:border-[#6366F1]/30 transition-all cursor-pointer min-w-[300px]">
                  <div className="text-sm text-[#ececec]">&quot;Prank call my friend at [phone number] and tell him he won a Tesla robot&quot;</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Input Area - Fixed at bottom, always visible */}
        <div className="flex-shrink-0 border-t border-[#404040]/50 bg-black/30 backdrop-blur-md">
          <div className="max-w-3xl mx-auto px-4 py-3">
            {isConnected ? (
              <>
                {/* Text Input Row - Only when connected */}
                <div className="flex gap-2 mb-3">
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
                    className="flex-1 px-4 py-3 bg-[#2f2f2f]/40 backdrop-blur-sm border border-[#404040]/50 rounded-xl text-[#ececec] placeholder-[#a0a0a0] focus:outline-none focus:border-[#8B5CF6] focus:shadow-lg focus:shadow-[#8B5CF6]/30 transition-all"
                  />
                  <Button
                    onClick={onSendText}
                    disabled={!userText.trim()}
                    variant="primary"
                    className="px-6 text-sm rounded-xl shadow-lg shadow-purple-900/20"
                  >
                    Send
                  </Button>
                </div>

                {/* Action Buttons Row - Connected */}
                <div className="flex gap-3 items-center">
                  <Button
                    onClick={connect}
                    variant="stop"
                    className="text-sm text-[#ececec]"
                  >
                    Disconnect
                  </Button>

                  <button
                    onClick={onCameraClick}
                    className="flex items-center gap-2 px-4 py-2 bg-[#2f2f2f]/40 backdrop-blur-sm border border-[#404040]/50 rounded-xl text-sm text-[#ececec] hover:bg-[#3a3a3a]/60 hover:border-[#6366F1]/40 transition-all"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    Camera
                  </button>

                  <div className="flex items-center gap-2 px-4 py-2 bg-[#2f2f2f]/30 backdrop-blur-sm border border-[#404040]/40 rounded-xl text-xs text-[#a0a0a0]">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                    {tokenDisplay}
                  </div>
                </div>
              </>
            ) : (
              /* Just Connect button when disconnected */
              <div className="flex justify-end">
                <Button
                  onClick={connect}
                  variant="primary"
                  className="text-sm text-[#ececec]"
                >
                  Connect
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
