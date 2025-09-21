import { NextRequest, NextResponse } from 'next/server';
import { callRegistry, generateCallSummary } from '@/lib/calls';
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
  { params }: { params: { id: string } }
) {
  try {
    // 1. Verify bridge authentication
    const bridgeSecret = req.headers.get('x-bridge-secret');
    if (!bridgeSecret || bridgeSecret !== process.env.BRIDGE_SECRET) {
      console.warn('Webhook authentication failed for call:', params.id);
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // 2. Get the call record
    const call = callRegistry.get(params.id);
    if (!call) {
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

    // 4. Update call record based on status
    const updates: any = {
      status: parsed.data.status
    };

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
    }

    // 5. Apply updates to registry
    const updateSuccess = callRegistry.update(params.id, updates);

    if (!updateSuccess) {
      console.error('Failed to update call record:', params.id);
      return NextResponse.json(
        { error: 'Failed to update call record' },
        { status: 500 }
      );
    }

    // 6. Log the update for debugging
    console.log(`Call ${params.id} updated to status: ${parsed.data.status}`);

    // 7. Return success response
    return NextResponse.json({
      success: true,
      id: params.id,
      status: parsed.data.status,
      message: `Call ${params.id} updated successfully`
    });

  } catch (error) {
    console.error('Error in webhook handler:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}