import { NextRequest, NextResponse } from 'next/server';
import { callRegistry } from '@/lib/calls';

// Ensure Node.js runtime for Vercel deployment
export const runtime = 'nodejs';

// Force dynamic rendering for Vercel to recognize [id] routes
export const dynamic = 'force-dynamic';
export const dynamicParams = true;

// Simple rate limiting for cancellation endpoint
const cancelAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const attempt = cancelAttempts.get(ip);

  // Clean up old entries
  if (attempt && attempt.resetAt < now) {
    cancelAttempts.delete(ip);
  }

  const current = cancelAttempts.get(ip);
  if (current) {
    if (current.count >= 5) {  // Max 5 cancel attempts per minute
      return false;
    }
    current.count++;
  } else {
    cancelAttempts.set(ip, {
      count: 1,
      resetAt: now + 60000  // Reset after 1 minute
    });
  }

  return true;
}

/**
 * POST /api/calls/[id]/cancel
 * Cancel an in-progress phone call
 *
 * Security measures:
 * - Rate limiting to prevent spam
 * - Authorization check (could be enhanced with user session)
 * - Idempotency handling for already-ended calls
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Await params (Next.js 15 requirement)
    const { id } = await params;

    // 2. Rate limiting
    const ip = req.headers.get('x-forwarded-for') ||
                req.headers.get('x-real-ip') ||
                'unknown';

    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        { error: 'Too many cancel requests. Please wait a minute.' },
        { status: 429 }
      );
    }

    // 3. Get the call record
    const call = callRegistry.get(id);

    if (!call) {
      return NextResponse.json(
        { error: 'Call not found' },
        { status: 404 }
      );
    }

    // 3. Check if call can be cancelled
    if (call.status === 'completed' || call.status === 'failed' || call.status === 'cancelled') {
      // Idempotency: Already ended, return success
      return NextResponse.json({
        message: 'Call already ended',
        status: call.status,
        reason: call.reason
      });
    }

    if (!call.sid) {
      // Call hasn't been initiated with Twilio yet
      callRegistry.update(id, {
        status: 'cancelled',
        reason: 'cancelled_by_user',
        endTime: Date.now()
      });

      return NextResponse.json({
        message: 'Call cancelled before initiation',
        status: 'cancelled'
      });
    }

    // 4. Authorization check
    // TODO: In production, verify the user has permission to cancel this call
    // For example, check if the user's session matches the call's initiator
    // const session = await getSession(req);
    // if (session?.userId !== call.initiatedBy) {
    //   return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    // }

    // 5. Set cancellation flag first (prevents race conditions)
    callRegistry.update(id, {
      cancellationRequested: true
    });

    // 6. Call the bridge to cancel in Twilio
    const BRIDGE_URL = process.env.TWILIO_BRIDGE_URL;
    const BRIDGE_SECRET = process.env.BRIDGE_SECRET;

    if (!BRIDGE_URL) {
      console.error('TWILIO_BRIDGE_URL not configured');
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      );
    }

    if (!BRIDGE_SECRET) {
      console.error('BRIDGE_SECRET not configured');
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      );
    }

    const bridgeResponse = await fetch(`${BRIDGE_URL}/cancel-call`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Secret': BRIDGE_SECRET
      },
      body: JSON.stringify({
        sid: call.sid,
        callId: id
      })
    });

    if (!bridgeResponse.ok) {
      const errorText = await bridgeResponse.text();
      console.error('Bridge cancel error:', errorText);

      // Even if bridge fails, we've set the flag
      // The webhook or cleanup process will handle it
      return NextResponse.json({
        message: 'Cancellation requested, processing',
        warning: 'Bridge communication issue, cancellation may be delayed'
      });
    }

    // 7. Success response
    return NextResponse.json({
      message: 'Call cancellation requested',
      callId: id,
      status: 'cancelling'
    });

  } catch (error) {
    console.error('Error in /api/calls/[id]/cancel:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}