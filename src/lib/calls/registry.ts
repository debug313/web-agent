/**
 * In-memory registry for managing phone call records
 * MVP implementation using Map - can be replaced with Redis/DB later
 */

import { CallContext, CallRecord } from './types';

// Global variables to persist across warm function invocations
// This is a workaround for Vercel serverless functions
// Module-level variables should persist in warm Lambda/Edge functions
declare global {
  var __callRegistryGlobal: {
    calls: Map<string, CallRecord>;
    sidToId: Map<string, string>;
    initialized: number;
    accessCount: number;
  } | undefined;
}

if (!global.__callRegistryGlobal) {
  console.log(`[DEBUG-GLOBAL] Creating new global registry at: ${new Date().toISOString()}`);
  global.__callRegistryGlobal = {
    calls: new Map<string, CallRecord>(),
    sidToId: new Map<string, string>(),
    initialized: Date.now(),
    accessCount: 0
  };
} else {
  console.log(`[DEBUG-GLOBAL] Reusing existing global registry from: ${new Date(global.__callRegistryGlobal.initialized).toISOString()}`);
  console.log(`[DEBUG-GLOBAL] Previous access count: ${global.__callRegistryGlobal.accessCount}`);
  console.log(`[DEBUG-GLOBAL] Existing calls: ${global.__callRegistryGlobal.calls.size}`);
}

global.__callRegistryGlobal.accessCount++;

const globalRegistry = global.__callRegistryGlobal;

class CallRegistry {
  // Use global maps instead of instance variables for persistence
  private calls = globalRegistry.calls;
  private sidToId = globalRegistry.sidToId;

  /**
   * Create a new call record
   */
  create(context: CallContext): string {
    console.log(`[DEBUG-REGISTRY] create() called with context:`, JSON.stringify(context));
    console.log(`[DEBUG-REGISTRY] Current registry size before create: ${this.calls.size}`);
    console.log(`[DEBUG-REGISTRY] Global registry initialized: ${new Date(globalRegistry.initialized).toISOString()}`);
    console.log(`[DEBUG-REGISTRY] Using same global? ${this.calls === globalRegistry.calls}`);

    const id = `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    console.log(`[DEBUG-REGISTRY] Generated call ID: ${id}`);

    const callRecord: CallRecord = {
      id,
      status: 'pending',
      context,
      startTime: Date.now()
    };

    this.calls.set(id, callRecord);
    globalRegistry.calls.set(id, callRecord); // Also set directly on global
    console.log(`[DEBUG-REGISTRY] Call record added to map. New size: ${this.calls.size}`);
    console.log(`[DEBUG-REGISTRY] Global registry size: ${globalRegistry.calls.size}`);

    // Verify it was actually added
    const verifyAdded = this.calls.get(id);
    const verifyGlobal = globalRegistry.calls.get(id);
    console.log(`[DEBUG-REGISTRY] Verification - call exists after add: ${!!verifyAdded}`);
    console.log(`[DEBUG-REGISTRY] Verification - call exists in global: ${!!verifyGlobal}`);

    return id;
  }

  /**
   * Update an existing call record
   */
  update(id: string, updates: Partial<CallRecord>): boolean {
    const call = this.calls.get(id);
    if (!call) {
      console.warn(`CallRegistry: Attempted to update non-existent call ${id}`);
      return false;
    }

    // Merge updates
    const updatedCall = { ...call, ...updates };

    // If we're adding a Twilio SID, update the mapping
    if (updates.sid && updates.sid !== call.sid) {
      // Remove old mapping if it exists
      if (call.sid) {
        this.sidToId.delete(call.sid);
        globalRegistry.sidToId.delete(call.sid); // Also update global
      }
      // Add new mapping
      this.sidToId.set(updates.sid, id);
      globalRegistry.sidToId.set(updates.sid, id); // Also update global
    }

    // If status is changing to completed/failed/cancelled, set endTime
    if ((updates.status === 'completed' || updates.status === 'failed' || updates.status === 'cancelled') && !call.endTime) {
      updatedCall.endTime = Date.now();
    }

    this.calls.set(id, updatedCall);
    globalRegistry.calls.set(id, updatedCall); // Also update global
    console.log(`[DEBUG-REGISTRY] Updated call ${id}, new global size: ${globalRegistry.calls.size}`);
    return true;
  }

  /**
   * Get a call record by ID
   */
  get(id: string): CallRecord | undefined {
    console.log(`[DEBUG-REGISTRY] get() called for ID: ${id}`);
    console.log(`[DEBUG-REGISTRY] Current registry size: ${this.calls.size}`);
    console.log(`[DEBUG-REGISTRY] Global registry size: ${globalRegistry.calls.size}`);
    console.log(`[DEBUG-REGISTRY] Global initialized: ${new Date(globalRegistry.initialized).toISOString()}`);
    console.log(`[DEBUG-REGISTRY] Using same global? ${this.calls === globalRegistry.calls}`);
    console.log(`[DEBUG-REGISTRY] All call IDs in registry:`, Array.from(this.calls.keys()));
    console.log(`[DEBUG-REGISTRY] All call IDs in global:`, Array.from(globalRegistry.calls.keys()));

    const call = this.calls.get(id);
    const globalCall = globalRegistry.calls.get(id);
    console.log(`[DEBUG-REGISTRY] Found call in instance: ${!!call}`);
    console.log(`[DEBUG-REGISTRY] Found call in global: ${!!globalCall}`);

    return call || globalCall;
  }

  /**
   * Get a call record by Twilio SID
   */
  getBySid(sid: string): CallRecord | undefined {
    const id = this.sidToId.get(sid);
    if (!id) return undefined;
    return this.calls.get(id);
  }

  /**
   * Get all calls with a specific status
   */
  getByStatus(status: CallRecord['status']): CallRecord[] {
    const results: CallRecord[] = [];
    for (const call of this.calls.values()) {
      if (call.status === status) {
        results.push(call);
      }
    }
    return results;
  }

  /**
   * Delete old completed/failed calls (cleanup)
   * Keeps calls from the last 24 hours
   */
  cleanup(): number {
    const cutoffTime = Date.now() - (24 * 60 * 60 * 1000);  // 24 hours ago
    let deleted = 0;

    for (const [id, call] of this.calls.entries()) {
      if ((call.status === 'completed' || call.status === 'failed' || call.status === 'cancelled') &&
          call.startTime < cutoffTime) {
        this.calls.delete(id);
        if (call.sid) {
          this.sidToId.delete(call.sid);
        }
        deleted++;
      }
    }

    return deleted;
  }

  /**
   * Get store statistics
   */
  getStats() {
    const stats = {
      total: this.calls.size,
      pending: 0,
      calling: 0,
      inProgress: 0,
      completed: 0,
      failed: 0,
      cancelled: 0
    };

    for (const call of this.calls.values()) {
      switch (call.status) {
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

// Debug logging for registry initialization
console.log('[DEBUG] CallRegistry singleton initialized at:', new Date().toISOString());
console.log(`[DEBUG] Global access count is now: ${globalRegistry.accessCount}`);
console.log(`[DEBUG] Global has ${globalRegistry.calls.size} existing calls`);

// Optional: Set up periodic cleanup (every hour)
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const deleted = callRegistry.cleanup();
    if (deleted > 0) {
      console.log(`CallRegistry: Cleaned up ${deleted} old call records`);
    }
  }, 60 * 60 * 1000);  // Run every hour
}