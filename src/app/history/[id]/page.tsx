'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { ChatSessionRecord } from '@/lib/chat-sessions/types';

export default function ChatSessionDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;
  const [session, setSession] = useState<ChatSessionRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) {
      loadSession();
    }
  }, [id]);

  const loadSession = async () => {
    try {
      const { data: { session: authSession } } = await supabase.auth.getSession();
      if (!authSession) {
        router.push('/');
        return;
      }

      const response = await fetch(`/api/chat-sessions/${id}`, {
        headers: {
          'Authorization': `Bearer ${authSession.access_token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        setSession(data);
      } else {
        router.push('/history');
      }
    } catch (error) {
      console.error('Failed to load session:', error);
      router.push('/history');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black text-[#ececec] flex items-center justify-center">
        <div>Loading...</div>
      </div>
    );
  }

  if (!session) {
    return null;
  }

  // Extract text from message content
  const getMessageText = (message: any) => {
    if (!message || !message.content) return '';

    if (Array.isArray(message.content)) {
      return message.content
        .map((c: any) => {
          if (c.type === 'input_text' || c.type === 'output_text') {
            return c.text || '';
          }
          if (c.type === 'input_audio' || c.type === 'output_audio') {
            return c.transcript || '';
          }
          return '';
        })
        .filter(Boolean)
        .join(' ');
    }

    return String(message.content);
  };

  const messages = Array.isArray(session.messages) ? session.messages : [];
  const messageItems = messages.filter((msg: any) => msg.type === 'message');

  return (
    <div className="min-h-screen bg-black text-[#ececec] p-4">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-semibold">Chat Session</h1>
            <p className="text-sm text-[#a0a0a0] mt-1">
              {new Date(session.created_at).toLocaleString()}
            </p>
          </div>
          <button
            onClick={() => router.push('/history')}
            className="px-4 py-2 bg-[#2f2f2f] hover:bg-[#3a3a3a] rounded-lg transition-colors"
          >
            Back to History
          </button>
        </div>

        {messageItems.length === 0 ? (
          <div className="text-center py-12 text-[#a0a0a0]">
            No messages in this session.
          </div>
        ) : (
          <div className="space-y-4">
            {messageItems.map((message: any, index: number) => {
              const text = getMessageText(message);
              const isUser = message.role === 'user';

              return (
                <div
                  key={message.id || index}
                  className={`p-4 rounded-lg ${
                    isUser
                      ? 'bg-[#8B5CF6]/20 border border-[#8B5CF6]/30'
                      : 'bg-[#2f2f2f] border border-[#404040]'
                  }`}
                >
                  <div className="text-xs text-[#a0a0a0] mb-2">
                    {isUser ? 'You' : 'Agent Alex'}
                  </div>
                  <div className="text-sm whitespace-pre-wrap">
                    {text || '[No text content]'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
