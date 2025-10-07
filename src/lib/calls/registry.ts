/**
 * Supabase-backed registry for managing phone call records
 * Replaced in-memory Map storage for Vercel serverless compatibility
 *
 * Migration date: 2025-10-02
 * Reason: Global variables don't persist across Vercel instances
 */

import { CallContext, CallRecord } from './types';
import { createServerSupabaseClient } from '@/lib/supabase-server';

// Database row type (matches phone_calls table schema)
interface PhoneCallRow {
  id: string;
  sid: string | null;
  status: string;
  context: CallContext;
  start_time: number;
  end_time: number | null;
  cancellation_requested: boolean;
  reason: string | null;
  transcript: string | null;
  summary: string | null;
  answers: Array<{ question: string; answer: string }> | null;
  error: string | null;
  created_at: string;
  updated_at: string;
}

class CallRegistry {
  /**
   * Get Supabase client (creates new instance per call for serverless)
   */
  private getClient() {
    return createServerSupabaseClient();
  }

  /**
   * Map database row to CallRecord
   */
  private mapToCallRecord(row: PhoneCallRow): CallRecord {
    return {
      id: row.id,
      sid: row.sid || undefined,
      status: row.status as CallRecord['status'],
      context: row.context,
      startTime: row.start_time,
      endTime: row.end_time || undefined,
      cancellationRequested: row.cancellation_requested,
      reason: row.reason || undefined,
      transcript: row.transcript || undefined,
      summary: row.summary || undefined,
      answers: row.answers || undefined,
      error: row.error || undefined
    };
  }

  /**
   * Map CallRecord to database row format
   */
  private mapToRow(id: string, context: CallContext, updates?: Partial<CallRecord>): Partial<PhoneCallRow> {
    const row: Partial<PhoneCallRow> = {
      id,
      context,
      start_time: Date.now()
    };

    if (updates) {
      if (updates.sid !== undefined) row.sid = updates.sid;
      if (updates.status !== undefined) row.status = updates.status;
      if (updates.endTime !== undefined) row.end_time = updates.endTime;
      if (updates.cancellationRequested !== undefined) row.cancellation_requested = updates.cancellationRequested;
      if (updates.reason !== undefined) row.reason = updates.reason;
      if (updates.transcript !== undefined) row.transcript = updates.transcript;
      if (updates.summary !== undefined) row.summary = updates.summary;
      if (updates.answers !== undefined) row.answers = updates.answers;
      if (updates.error !== undefined) row.error = updates.error;
    }

    return row;
  }

  /**
   * Create a new call record
   */
  async create(context: CallContext): Promise<string> {
    const id = `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const supabase = this.getClient();

    const { error } = await supabase
      .from('phone_calls')
      .insert({
        id,
        status: 'pending',
        context,
        start_time: Date.now(),
        cancellation_requested: false
      });

    if (error) {
      console.error('CallRegistry.create error:', error);
      throw new Error(`Failed to create call record: ${error.message}`);
    }

    return id;
  }

  /**
   * Update an existing call record
   */
  async update(id: string, updates: Partial<CallRecord>): Promise<boolean> {
    const supabase = this.getClient();

    // Build update object
    const updateData: Partial<PhoneCallRow> = {};

    if (updates.sid !== undefined) updateData.sid = updates.sid;
    if (updates.status !== undefined) updateData.status = updates.status;
    if (updates.endTime !== undefined) updateData.end_time = updates.endTime;
    if (updates.cancellationRequested !== undefined) updateData.cancellation_requested = updates.cancellationRequested;
    if (updates.reason !== undefined) updateData.reason = updates.reason;
    if (updates.transcript !== undefined) updateData.transcript = updates.transcript;
    if (updates.summary !== undefined) updateData.summary = updates.summary;
    if (updates.answers !== undefined) updateData.answers = updates.answers;
    if (updates.error !== undefined) updateData.error = updates.error;

    // Auto-set endTime for terminal statuses
    if (updates.status && ['completed', 'failed', 'cancelled'].includes(updates.status) && !updates.endTime) {
      updateData.end_time = Date.now();
    }

    const { error } = await supabase
      .from('phone_calls')
      .update(updateData)
      .eq('id', id);

    if (error) {
      console.error(`CallRegistry.update error for ${id}:`, error);
      return false;
    }

    return true;
  }

  /**
   * Get a call record by ID
   */
  async get(id: string): Promise<CallRecord | undefined> {
    const supabase = this.getClient();

    const { data, error } = await supabase
      .from('phone_calls')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // Not found - return undefined
        return undefined;
      }
      console.error(`CallRegistry.get error for ${id}:`, error);
      return undefined;
    }

    return this.mapToCallRecord(data as PhoneCallRow);
  }

  /**
   * Get a call record by Twilio SID
   */
  async getBySid(sid: string): Promise<CallRecord | undefined> {
    const supabase = this.getClient();

    const { data, error } = await supabase
      .from('phone_calls')
      .select('*')
      .eq('sid', sid)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return undefined;
      }
      console.error(`CallRegistry.getBySid error for ${sid}:`, error);
      return undefined;
    }

    return this.mapToCallRecord(data as PhoneCallRow);
  }

  /**
   * Get all calls with a specific status
   */
  async getByStatus(status: CallRecord['status']): Promise<CallRecord[]> {
    const supabase = this.getClient();

    const { data, error } = await supabase
      .from('phone_calls')
      .select('*')
      .eq('status', status);

    if (error) {
      console.error(`CallRegistry.getByStatus error for ${status}:`, error);
      return [];
    }

    return (data as PhoneCallRow[]).map(row => this.mapToCallRecord(row));
  }

  /**
   * Delete old completed/failed calls (cleanup)
   * Keeps calls from the last 24 hours
   */
  async cleanup(): Promise<number> {
    const supabase = this.getClient();
    const cutoffTime = Date.now() - (24 * 60 * 60 * 1000);  // 24 hours ago

    const { data, error } = await supabase
      .from('phone_calls')
      .delete()
      .in('status', ['completed', 'failed', 'cancelled'])
      .lt('start_time', cutoffTime)
      .select('id');

    if (error) {
      console.error('CallRegistry.cleanup error:', error);
      return 0;
    }

    return data?.length || 0;
  }

  /**
   * Get store statistics
   */
  async getStats() {
    const supabase = this.getClient();

    const { data, error } = await supabase
      .from('phone_calls')
      .select('status');

    if (error) {
      console.error('CallRegistry.getStats error:', error);
      return {
        total: 0,
        pending: 0,
        calling: 0,
        inProgress: 0,
        completed: 0,
        failed: 0,
        cancelled: 0
      };
    }

    const stats = {
      total: data.length,
      pending: 0,
      calling: 0,
      inProgress: 0,
      completed: 0,
      failed: 0,
      cancelled: 0
    };

    for (const row of data) {
      switch (row.status) {
        case 'pending':
          stats.pending++;
          break;
        case 'calling':
          stats.calling++;
          break;
        case 'in-progress':
          stats.inProgress++;
          break;
        case 'completed':
          stats.completed++;
          break;
        case 'failed':
          stats.failed++;
          break;
        case 'cancelled':
          stats.cancelled++;
          break;
      }
    }

    return stats;
  }
}

// Export singleton instance
export const callRegistry = new CallRegistry();

// Note: Periodic cleanup removed - consider using Supabase cron jobs or scheduled functions
// Old implementation used setInterval which doesn't work reliably in serverless
