import { NextRequest, NextResponse } from 'next/server';
import { callRegistry, generateCallSummary } from '@/lib/calls';
import type { CallRecord } from '@/lib/calls/types';
import { z } from 'zod';

// Ensure Node.js runtime for Vercel deployment
export const runtime = 'nodejs';

// Force dynamic rendering for Vercel to recognize [id] routes
export const dynamic = 'force-dynamic';
export const dynamicParams = true;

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

    // Debug logging
    const stats = callRegistry.getStats();
    console.log(`[DEBUG] POST /api/calls/${id}/webhook - Request received`);
    console.log(`[DEBUG] Registry stats:`, JSON.stringify(stats));

    // 2. Verify bridge authentication
    const bridgeSecret = req.headers.get('x-bridge-secret');
    if (!bridgeSecret || bridgeSecret.trim() !== process.env.BRIDGE_SECRET?.trim()) {
      console.warn('Webhook authentication failed for call:', id);
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 3. Get the call record
    console.log(`[DEBUG] Looking for call ID in webhook: ${id}`);
    const call = callRegistry.get(id);
    console.log(`[DEBUG] Call found in webhook: ${!!call}`, call ? `status: ${call.status}` : 'N/A');

    if (!call) {
      console.error(`[DEBUG] Webhook: Call not found for ID: ${id}`);
      console.error(`[DEBUG] Total calls in registry: ${stats.total}`);
      return NextResponse.json(
        { error: 'Call not found' },
        { status: 404 }
      );
    }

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

    // 4. Check for cancellation flag
    const wasCancelled = call.cancellationRequested === true;

    // 5. Update call record based on status and cancellation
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

    // 6. Apply updates to registry
    const updateSuccess = callRegistry.update(id, updates);

    if (!updateSuccess) {
      console.error('Failed to update call record:', id);
      return NextResponse.json(
        { error: 'Failed to update call record' },
        { status: 500 }
      );
    }

    // 6. Log the update for debugging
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