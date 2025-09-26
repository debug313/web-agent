import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Ensure Node.js runtime for Vercel deployment
export const runtime = 'nodejs';

/**
 * POST /api/usage/sync
 * Synchronizes usage data to Supabase when browser is closing.
 * Called via navigator.sendBeacon for reliability during page unload.
 */
export async function POST(req: NextRequest) {
  try {
    // Parse the beacon data
    const data = await req.json();

    // Validate required fields
    if (!data.userId || typeof data.usage !== 'number') {
      return NextResponse.json(
        { error: 'Missing userId or usage' },
        { status: 400 }
      );
    }

    // Ensure usage is within reasonable bounds (0 to 1 hour for MVP)
    const usage = Math.min(Math.max(0, data.usage), 3600);

    // Initialize Supabase client
    // Use service role key if available for server-side operations
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY ||
                        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
      console.error('Supabase configuration missing');
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    // Update user's usage in database
    const { error } = await supabase
      .from('user_usage')
      .update({
        free_seconds_used: usage,
        updated_at: new Date().toISOString()
      })
      .eq('user_id', data.userId);

    if (error) {
      console.error('Failed to update usage:', error);
      // Don't expose database errors to client
      return NextResponse.json(
        { error: 'Failed to update usage' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      usage: usage,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    // Log error but don't expose internals
    console.error('Error in /api/usage/sync:', error);

    // Silent fail is acceptable for beacon endpoints
    // The localStorage backup will handle recovery
    return NextResponse.json(
      { success: false },
      { status: 200 }  // Return 200 to prevent beacon retry
    );
  }
}