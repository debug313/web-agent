import { createClient } from '@supabase/supabase-js';

// Ensure environment variables are defined
if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
  throw new Error('Missing env.NEXT_PUBLIC_SUPABASE_URL');
}
if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  throw new Error('Missing env.NEXT_PUBLIC_SUPABASE_ANON_KEY');
}

// Create a single supabase client for interacting with your database
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  {
    auth: {
      // Persist session in localStorage
      persistSession: true,
      // Auto-refresh token before expiry
      autoRefreshToken: true,
      // Detect session from URL (for OAuth callbacks)
      detectSessionInUrl: true,
    },
  }
);

// Type definitions for our database tables
export interface UserUsage {
  id: string;
  user_id: string;
  email: string;
  // DEPRECATED: Legacy timer fields - not actively tracked or enforced
  // Database columns still exist for backward compatibility but are not used
  // Application uses token-based tracking instead (see fields below)
  seconds_used: number;  // DEPRECATED - always 0, reset monthly but never incremented
  total_seconds_granted: number;  // DEPRECATED - not used for limit calculations
  subscription_status: 'free' | 'active' | 'cancelled';
  stripe_customer_id: string | null;
  stripe_price_id: string | null;  // Added for tier identification
  created_at: string;
  updated_at: string;
  // Token tracking fields (ACTIVE - this is what determines usage limits)
  text_input_tokens: number;
  text_input_cached_tokens: number;
  text_output_tokens: number;
  audio_input_tokens: number;
  audio_input_cached_tokens: number;
  audio_output_tokens: number;
  total_tokens_granted: number;
}