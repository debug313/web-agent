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
  seconds_used: number;
  total_seconds_granted: number;
  subscription_status: 'free' | 'active' | 'cancelled';
  stripe_customer_id: string | null;
  created_at: string;
  updated_at: string;
}