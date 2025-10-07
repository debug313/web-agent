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

    // 3. Get the call record from Supabase (re-enabled after migration)
    const call = await callRegistry.get(id);
    if (!call) {
      // Enhanced logging to diagnose 404 issues
      const stats = callRegistry.getStats();
      console.error(`[WEBHOOK 404] Call ID not found: ${id}`);
      console.error(`[WEBHOOK 404] Registry stats:`, JSON.stringify(stats));
      console.error(`[WEBHOOK 404] This could indicate: (1) Cold start cleared registry, (2) Call was deleted, or (3) ID mismatch`);
      return NextResponse.json(
        { error: 'Call not found' },
        { status: 404 }
      );
    }

    // 4. Parse and validate webhook payload
    const body = await req.json();
    const parsed = webhookSchema.safeParse(body);

    if (!parsed.success) {
      console.error('Invalid webhook payload:', parsed.error.errors);
      return NextResponse.json(
        { error: 'Invalid payload', details: parsed.error.errors },
        { status: 400 }
      );
    }

    // 5. Check for cancellation flag
    const wasCancelled = call.cancellationRequested === true;

    // 6. Update call record based on status and cancellation
    const updates: Partial<CallRecord> = {
      status: wasCancelled && parsed.data.status === 'completed'
        ? 'cancelled'  // Override status if user cancelled
        : parsed.data.status as CallRecord['status']
    };

    // Add reason if cancelled
    if (wasCancelled && parsed.data.status === 'completed') {
      updates.reason = 'cancelled_by_user';
      updates.endTime = Date.now();
    }

    // Add transcript if provided
    if (parsed.data.transcript) {
      updates.transcript = parsed.data.transcript;
    }

    // Add summary or generate one if transcript is available
    if (parsed.data.summary) {
      updates.summary = parsed.data.summary;
    } else if (parsed.data.transcript && parsed.data.status === 'completed') {
      // Generate summary from transcript if not provided
      const { summary, answers } = generateCallSummary(
        parsed.data.transcript,
        call.context
      );
      updates.summary = summary;
      updates.answers = answers;
    }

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

    // 7. Apply updates to Supabase
    const updateSuccess = await callRegistry.update(id, updates);

    if (!updateSuccess) {
      console.error('Failed to update call record:', id);
      return NextResponse.json(
        { error: 'Failed to update call record' },
        { status: 500 }
      );
    }

    // 8. Log the update for debugging
    console.log(`Call ${id} updated to status: ${parsed.data.status}`);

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