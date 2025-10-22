'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { ChatSessionRecord } from '@/lib/chat-sessions/types';

export default function HistoryPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<ChatSessionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSessions();
  }, []);

  const loadSessions = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        router.push('/');
        return;
      }

      const response = await fetch('/api/chat-sessions', {
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        setSessions(data);
      }
    } catch (error) {
      console.error('Failed to load sessions:', error);
    } finally {
      setLoading(false);
    }
  };

  const deleteSession = async (id: string) => {
    if (!confirm('Delete this chat session?')) return;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const response = await fetch(`/api/chat-sessions/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      });

      if (response.ok) {
        loadSessions();
      }
    } catch (error) {
      console.error('Failed to delete session:', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black text-[#ececec] flex items-center justify-center">
        <div>Loading...</div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black text-[#ececec] flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-semibold">Chat History</h1>
            <button
              onClick={() => router.push('/')}
              className="px-4 py-2 bg-[#2f2f2f] hover:bg-[#3a3a3a] rounded-lg transition-colors"
            >
              Back to Chat
            </button>
          </div>

          {sessions.length === 0 ? (
            <div className="text-center py-12 text-[#a0a0a0]">
              <p>No chat history yet.</p>
              <p className="text-sm mt-2">Your conversations will appear here after you connect.</p>
            </div>
          ) : (
            <div className="space-y-3 pb-6">
            {sessions.map(session => (
              <div
                key={session.id}
                className="p-4 bg-[#2f2f2f] hover:bg-[#3a3a3a] rounded-lg transition-colors flex justify-between items-center"
              >
                <div className="flex-1">
                  <div className="text-sm text-[#a0a0a0]">
                    {new Date(session.created_at).toLocaleString()}
                  </div>
                  <div className="text-xs text-[#666] mt-1">
                    {Array.isArray(session.messages) ? session.messages.length : 0} messages
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => router.push(`/history/${session.id}`)}
                    className="px-4 py-2 bg-[#8B5CF6] hover:bg-[#7C3AED] rounded-lg text-sm transition-colors"
                  >
                    View
                  </button>
                  <button
                    onClick={() => deleteSession(session.id)}
                    className="px-4 py-2 bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg text-sm transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
