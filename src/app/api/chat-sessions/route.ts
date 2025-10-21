import { NextRequest, NextResponse } from 'next/server';
import { chatSessionRegistry } from '@/lib/chat-sessions';
import { supabase } from '@/lib/supabase';

export const runtime = 'nodejs';

/**
 * POST /api/chat-sessions
 * Create new session or update existing session with messages
 */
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
    const { userId, sessionId, messages } = body;

    // Create new session
    if (userId && !sessionId) {
      // Verify userId matches authenticated user
      if (userId !== user.id) {
        return NextResponse.json(
          { error: 'Forbidden' },
          { status: 403 }
        );
      }

      const id = await chatSessionRegistry.create(userId);
      return NextResponse.json({ id });
    }

    // Update existing session
    if (sessionId && messages) {
      // Verify session ownership before updating
      const session = await chatSessionRegistry.get(sessionId);
      if (session && session.user_id !== user.id) {
        return NextResponse.json(
          { error: 'Forbidden' },
          { status: 403 }
        );
      }

      const success = await chatSessionRegistry.update(sessionId, messages);
      if (!success) {
        return NextResponse.json(
          { error: 'Failed to update session' },
          { status: 500 }
        );
      }
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { error: 'Invalid request - provide userId for create or sessionId+messages for update' },
      { status: 400 }
    );

  } catch (error) {
    console.error('Error in POST /api/chat-sessions:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/chat-sessions
 * List all sessions for authenticated user
 */
export async function GET(req: NextRequest) {
  try {
    // Get authenticated user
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

    // List sessions for user
    const sessions = await chatSessionRegistry.listByUser(user.id);

    return NextResponse.json(sessions);

  } catch (error) {
    console.error('Error in GET /api/chat-sessions:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
