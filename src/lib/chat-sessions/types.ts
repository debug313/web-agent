/**
 * Types for AI chat session storage
 * Stores WebRTC conversation history for later retrieval
 */

export interface ChatSessionRecord {
  id: string;
  user_id: string;
  messages: unknown[];  // RealtimeItem[] from OpenAI SDK - stored as JSON
  created_at: string;
  updated_at: string;
}
