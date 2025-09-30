import { NextRequest, NextResponse } from 'next/server';
import { callRegistry } from '@/lib/calls';

// Debug logging for module loading
console.log(`[DEBUG-MODULE] [id]/route.ts loaded. Registry exists: ${!!callRegistry}`);

// Ensure Node.js runtime for Vercel deployment
export const runtime = 'nodejs';

// Force dynamic rendering for Vercel to recognize [id] routes
export const dynamic = 'force-dynamic';
export const dynamicParams = true;

/**
 * GET /api/calls/[id]
 * Poll the status of a phone call
 * Returns call status, transcript, summary, and answers when available
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Await params (Next.js 15 requirement)
    const { id } = await params;

    // Debug logging to diagnose 404 issues
    const stats = callRegistry.getStats();
    console.log(`[DEBUG] GET /api/calls/${id} - Request received`);
    console.log(`[DEBUG] Registry stats:`, JSON.stringify(stats));
    console.log(`[DEBUG] Looking for call ID: ${id}`);

    // Get the call record from registry
    const call = callRegistry.get(id);
    console.log(`[DEBUG] Call found: ${!!call}`, call ? `status: ${call.status}` : 'N/A');

    if (!call) {
      console.error(`[DEBUG] Call not found in registry for ID: ${id}`);
      console.error(`[DEBUG] Total calls in registry: ${stats.total}`);
      return NextResponse.json(
        { error: 'Call not found' },
        { status: 404 }
      );
    }

    // Return sanitized call data
    // Don't expose internal context or sensitive information
    const response = {
      id: call.id,
      sid: call.sid,  // Include Twilio SID for external reference
      status: call.status,
      phoneNumber: call.context.phoneNumber,
      contactName: call.context.contactName,
      startTime: call.startTime,
      endTime: call.endTime,
      duration: call.endTime ? call.endTime - call.startTime : undefined,

      // Cancellation info
      cancellationRequested: call.cancellationRequested,
      reason: call.reason,

      // Results (only available after completion)
      transcript: call.transcript,
      summary: call.summary,
      answers: call.answers,

      // Error info if failed
      error: call.error
    };

    // Add cache headers for efficient polling
    // Short cache for in-progress calls, longer for completed
    const cacheTime = (call.status === 'completed' || call.status === 'failed' || call.status === 'cancelled')
      ? 300 : 1;

    return NextResponse.json(response, {
      headers: {
        'Cache-Control': `public, max-age=${cacheTime}`,
      }
    });

  } catch (error) {
    console.error('Error in GET /api/calls/[id]:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}