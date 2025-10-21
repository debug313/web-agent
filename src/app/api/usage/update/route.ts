import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Initialize Supabase client with service role for server-side operations
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  }
);

export async function POST(req: NextRequest) {
  try {
    // Authenticate user
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { userId, tokenUsage, timestamp } = body;

    // Validate request
    if (!tokenUsage || typeof tokenUsage !== 'object') {
      return NextResponse.json(
        { error: 'Invalid token usage data' },
        { status: 400 }
      );
    }

    // Verify userId matches authenticated user
    if (userId && userId !== user.id) {
      return NextResponse.json(
        { error: 'Forbidden' },
        { status: 403 }
      );
    }

    // If we have a userId, update the database
    if (userId) {
      const { error } = await supabase
        .from('user_usage')
        .update({
          text_input_tokens: tokenUsage.textInput || 0,
          text_input_cached_tokens: tokenUsage.textInputCached || 0,
          text_output_tokens: tokenUsage.textOutput || 0,
          audio_input_tokens: tokenUsage.audioInput || 0,
          audio_input_cached_tokens: tokenUsage.audioInputCached || 0,
          audio_output_tokens: tokenUsage.audioOutput || 0,
          updated_at: timestamp || new Date().toISOString()
        })
        .eq('user_id', userId);

      if (error) {
        console.error('Failed to update token usage in database:', error);
        return NextResponse.json(
          { error: 'Failed to save usage data', details: error.message },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: 'Token usage saved',
        userId
      });
    }

    // LEGACY 2025-10-18: Anonymous users no longer supported
    // For anonymous users, just acknowledge receipt
    // The frontend already saves to localStorage
    // return NextResponse.json({
    //   success: true,
    //   message: 'Token usage acknowledged (anonymous user)'
    // });

    // Require authentication to save token usage
    return NextResponse.json(
      { error: 'Authentication required to save token usage' },
      { status: 401 }
    );

  } catch (error) {
    console.error('Error processing usage update:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}