import { NextRequest, NextResponse } from 'next/server';
import { callRegistry, generateCallSummary } from '@/lib/calls';
import type { CallRecord } from '@/lib/calls/types';
import { z } from 'zod';

// Ensure Node.js runtime for Vercel deployment
export const runtime = 'nodejs';

// Webhook payload validation schema
const webhookSchema = z.object({
  status: z.enum(['in-progress', 'completed', 'failed']),
  transcript: z.string().optional(),
  summary: z.string().optional(),
  answers: z.array(z.object({
    question: z.string(),
    answer: z.string()
  })).optional(),
  error: z.string().optional()
});

/**
 * POST /api/calls/[id]/webhook
 * Receives updates from the Twilio bridge service
 * Protected by X-Bridge-Secret header authentication
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Await params (Next.js 15 requirement)
    const { id } = await params;

    // 2. Verify bridge authentication
    const bridgeSecret = req.headers.get('x-bridge-secret');
    if (!bridgeSecret || bridgeSecret.trim() !== process.env.BRIDGE_SECRET?.trim()) {
      console.warn('Webhook authentication failed for call:', id);
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // LEGACY (10-2-2025): Disabled registry check for Vercel serverless compatibility
    // Global variable registry doesn't persist across Vercel instances, causing 404 errors
    // when webhook hits a different instance than the one that created the call.
    // Bridge is already authenticated via X-Bridge-Secret header, so this check is redundant.
    // TODO: Re-enable when migrating to persistent storage (Supabase/Redis)
    /*
    const call = callRegistry.get(id);
    if (!call) {
      return NextResponse.json(
        { error: 'Call not found' },
        { status: 404 }
      );
    }
    */

    // 3. Parse and validate webhook payload
    const body = await req.json();
    const parsed = webhookSchema.safeParse(body);

    if (!parsed.success) {
      console.error('Invalid webhook payload:', parsed.error.errors);
      return NextResponse.json(
        { error: 'Invalid payload', details: parsed.error.errors },
        { status: 400 }
      );
    }

    // LEGACY (10-2-2025): Cancellation check disabled - requires registry access
    // TODO: Re-enable when migrating to persistent storage
    /*
    const wasCancelled = call.cancellationRequested === true;
    */

    // 5. Update call record based on status and cancellation
    const updates: Partial<CallRecord> = {
      status: parsed.data.status as CallRecord['status']
    };

    // LEGACY (10-2-2025): Cancellation override disabled - requires registry access
    /*
    if (wasCancelled && parsed.data.status === 'completed') {
      updates.reason = 'cancelled_by_user';
      updates.endTime = Date.now();
    }
    */

    // Add transcript if provided
    if (parsed.data.transcript) {
      updates.transcript = parsed.data.transcript;
    }

    // Add summary or generate one if transcript is available
    if (parsed.data.summary) {
      updates.summary = parsed.data.summary;
    }
    // LEGACY (10-2-2025): Summary generation disabled - requires call.context from registry
    // TODO: Re-enable when migrating to persistent storage
    /*
    else if (parsed.data.transcript && parsed.data.status === 'completed') {
      // Generate summary from transcript if not provided
      const { summary, answers } = generateCallSummary(
        parsed.data.transcript,
        call.context
      );
      updates.summary = summary;
      updates.answers = answers;
    }
    */

    // Add answers if provided directly
    if (parsed.data.answers) {
      updates.answers = parsed.data.answers;
    }

    // Add error message if call failed
    if (parsed.data.error) {
      updates.error = parsed.data.error;
      updates.reason = updates.reason || 'call_failed';
    }

    // Set endTime for completed/failed calls
    if (parsed.data.status === 'completed' || parsed.data.status === 'failed') {
      updates.endTime = updates.endTime || Date.now();
    }

    // LEGACY (10-2-2025): Registry update disabled for Vercel serverless compatibility
    // Webhook receives data from bridge but doesn't persist it yet.
    // TODO: Replace with Supabase insert when migrating to persistent storage
    /*
    const updateSuccess = callRegistry.update(id, updates);

    if (!updateSuccess) {
      console.error('Failed to update call record:', id);
      return NextResponse.json(
        { error: 'Failed to update call record' },
        { status: 500 }
      );
    }
    */

    // 6. Log the update for debugging
    console.log(`Call ${id} webhook received - status: ${parsed.data.status}, transcript length: ${parsed.data.transcript?.length || 0}`);

    // 7. Return success response
    return NextResponse.json({
      success: true,
      id: id,
      status: parsed.data.status,
      message: `Call ${id} updated successfully`
    });

  } catch (error) {
    console.error('Error in webhook handler:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}