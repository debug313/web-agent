'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { ChatSessionRecord } from '@/lib/chat-sessions/types';
import { History } from '@/app/components/History';
import { RealtimeItem } from '@openai/agents/realtime';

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

  const messages = Array.isArray(session.messages) ? session.messages : [];

  return (
    <div className="fixed inset-0 bg-black text-[#ececec] flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-semibold">Chat Session</h1>
              <p className="text-sm text-[#a0a0a0] mt-1">
                {new Date(session.created_at).toLocaleString()}
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => router.push(`/?resume=${id}`)}
                className="px-4 py-2 bg-[#8B5CF6] hover:bg-[#7C3AED] rounded-lg transition-colors"
              >
                Resume Chat
              </button>
              <button
                onClick={() => router.push('/history')}
                className="px-4 py-2 bg-[#2f2f2f] hover:bg-[#3a3a3a] rounded-lg transition-colors"
              >
                Back to History
              </button>
            </div>
          </div>

          {messages.length === 0 ? (
            <div className="text-center py-12 text-[#a0a0a0]">
              No messages in this session.
            </div>
          ) : (
            <History history={messages as RealtimeItem[]} events={[]} />
          )}
        </div>
      </div>
    </div>
  );
}
