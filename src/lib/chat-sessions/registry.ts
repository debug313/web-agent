/**
 * Supabase-backed registry for managing chat session records
 * Follows the same pattern as CallRegistry for consistency
 */

import { ChatSessionRecord } from './types';
import { createServerSupabaseClient } from '@/lib/supabase-server';

class ChatSessionRegistry {
  /**
   * Get Supabase client (creates new instance per call for serverless)
   */
  private getClient() {
    return createServerSupabaseClient();
  }

  /**
   * Create a new chat session
   */
  async create(userId: string): Promise<string> {
    const supabase = this.getClient();

    const { data, error } = await supabase
      .from('chat_sessions')
      .insert({
        user_id: userId,
        messages: []
      })
      .select('id')
      .single();

    if (error) {
      console.error('ChatSessionRegistry.create error:', error);
      throw new Error(`Failed to create chat session: ${error.message}`);
    }

    return data.id;
  }

  /**
   * Update an existing chat session with new messages
   */
  async update(id: string, messages: unknown[]): Promise<boolean> {
    const supabase = this.getClient();

    const { error } = await supabase
      .from('chat_sessions')
      .update({
        messages,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (error) {
      console.error(`ChatSessionRegistry.update error for ${id}:`, error);
      return false;
    }

    return true;
  }

  /**
   * Get a chat session by ID
   */
  async get(id: string): Promise<ChatSessionRecord | undefined> {
    const supabase = this.getClient();

    const { data, error } = await supabase
      .from('chat_sessions')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // Not found - return undefined
        return undefined;
      }
      console.error(`ChatSessionRegistry.get error for ${id}:`, error);
      return undefined;
    }

    return data as ChatSessionRecord;
  }

  /**
   * List all chat sessions for a user
   */
  async listByUser(userId: string): Promise<ChatSessionRecord[]> {
    const supabase = this.getClient();

    const { data, error } = await supabase
      .from('chat_sessions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error(`ChatSessionRegistry.listByUser error for ${userId}:`, error);
      return [];
    }

    return data as ChatSessionRecord[];
  }

  /**
   * Delete a chat session
   */
  async delete(id: string): Promise<boolean> {
    const supabase = this.getClient();

    const { error } = await supabase
      .from('chat_sessions')
      .delete()
      .eq('id', id);

    if (error) {
      console.error(`ChatSessionRegistry.delete error for ${id}:`, error);
      return false;
    }

    return true;
  }
}

// Export singleton instance
export const chatSessionRegistry = new ChatSessionRegistry();
