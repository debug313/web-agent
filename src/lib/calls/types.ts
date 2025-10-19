/**
 * Types for Twilio phone call integration
 * Based on the outbound calling architecture
 */

export interface CallContext {
  // Core call information
  phoneNumber: string;           // E.164 format
  userObjective: string;
  specificQuestions: string[];

  // Browser session context
  conversationHistory: string;   // From browser RealtimeAgent session

  // Optional contact context
  contactName?: string | null;           // Name of person/business being called
  webSearchResults?: unknown;    // Previous research from web tools

  // Caller identity
  callerName?: string | null;           // Name of person on whose behalf we're calling
  additionalNotes?: string | null;      // Extra context (e.g., "Party of 4, Saturday 7pm")

  // User identity (for recording whitelist)
  userEmail?: string | null;            // Email of authenticated user making the call

  // Link to chat session
  chatSessionId?: string;                // UUID of the chat session this call originated from
}

export interface CallRecord {
  id: string;
  sid?: string;                  // Twilio Call SID (once assigned)
  status: 'pending' | 'calling' | 'in-progress' | 'completed' | 'failed' | 'cancelled';
  context: CallContext;
  startTime: number;
  endTime?: number;

  // Cancellation tracking
  cancellationRequested?: boolean;  // Flag set when user requests cancellation
  reason?: string;                   // Reason for completion/failure/cancellation

  // Results (populated after call completes)
  transcript?: string;
  summary?: string;
  answers?: Array<{
    question: string;
    answer: string;
  }>;

  // Error tracking
  error?: string;
}

// Type for call summary to pass between sessions
export interface CallSummary {
  id: string;
  contactName?: string | null;
  phoneNumber: string;
  date: number;
  summary: string;
  keyFindings: string[];
}