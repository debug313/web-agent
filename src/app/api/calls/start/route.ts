import { NextRequest, NextResponse } from 'next/server';
import { callRegistry } from '@/lib/calls';
import { CallContext } from '@/lib/calls/types';
import { z } from 'zod';

// Debug logging for module loading
console.log(`[DEBUG-MODULE] start/route.ts loaded. Registry exists: ${!!callRegistry}`);

// Ensure Node.js runtime for Vercel deployment
export const runtime = 'nodejs';

// Simple rate limiting for MVP
const attempts = new Map<string, number>();
const rateLimit = {
  check(ip: string, max: number): boolean {
    const count = attempts.get(ip) || 0;
    if (count >= max) return false;
    attempts.set(ip, count + 1);
    setTimeout(() => attempts.delete(ip), 60000); // Reset after 1 min
    return true;
  }
};

// OPTIONAL: Authorization check (commented out for development)
// Uncomment and modify for production TCPA compliance
/*
import twilio from 'twilio';

async function isNumberAllowed(to: string): Promise<boolean> {
  try {
    // Check consent map for explicitly allowed numbers
    const consentMap: Record<string, boolean> = {
      // "+18005551212": true,  // Add numbers you have permission to call
    };
    if (consentMap[to]) return true;

    // Check if it's a Twilio phone number in account (e.g., Dev Phone)
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    const incomingNumbers = await client.incomingPhoneNumbers.list({ phoneNumber: to });
    if (incomingNumbers.length > 0) return true;

    // Check if it's a verified outgoing caller ID
    const outgoingCallerIds = await client.outgoingCallerIds.list({ phoneNumber: to });
    if (outgoingCallerIds.length > 0) return true;

    return false;
  } catch (error) {
    console.error('Error checking phone number:', error);
    return false;
  }
}
*/

const phoneRegex = /^\+[1-9]\d{1,14}$/;  // E.164 validation
const schema = z.object({
  phoneNumber: z.string().regex(phoneRegex, 'Phone number must be in E.164 format'),
  userObjective: z.string().min(10).max(2000).trim(),
  specificQuestions: z.array(z.string().max(500)).max(10),  // Each question max 500 chars
  conversationHistory: z.string()
    .min(1, 'Conversation history is required')
    .max(10000, 'Conversation history exceeds 10,000 characters')
    .trim(),  // Required with strict validation
  contactName: z.string().max(100).trim().nullable().optional(),
  webSearchResults: z.any().optional(),  // Consider adding .max() for safety
  callerName: z.string().max(100).trim().nullable().optional(),
  additionalNotes: z.string().max(500).trim().nullable().optional()
});

export async function POST(req: NextRequest) {
  try {
    // 1. Rate limiting
    const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'unknown';
    if (!rateLimit.check(ip, 5)) {
      return NextResponse.json(
        { error: 'Rate limited. Please wait a minute before trying again.' },
        { status: 429 }
      );
    }

    // 2. Parse and validate input
    const body = await req.json();
    const parsed = schema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.errors },
        { status: 400 }
      );
    }

    // 2a. OPTIONAL: Check authorization (commented for development)
    /*
    const isAllowed = await isNumberAllowed(parsed.data.phoneNumber);
    if (!isAllowed) {
      return NextResponse.json(
        { error: 'Number not authorized for calling' },
        { status: 403 }
      );
    }
    */

    // 3. Create call record
    // No cast needed - types are now properly aligned!
    console.log(`[DEBUG-START] About to call callRegistry.create()`);
    let callId: string;
    try {
      callId = callRegistry.create(parsed.data);
      console.log(`[DEBUG-START] callRegistry.create() returned ID: ${callId}`);
    } catch (error) {
      console.error(`[DEBUG-START] Error calling callRegistry.create():`, error);
      throw error;
    }

    // Debug logging
    console.log(`[DEBUG-START] About to call callRegistry.getStats()`);
    let stats;
    try {
      stats = callRegistry.getStats();
      console.log(`[DEBUG-START] getStats() returned:`, JSON.stringify(stats));
    } catch (error) {
      console.error(`[DEBUG-START] Error calling getStats():`, error);
    }

    console.log(`[DEBUG] Call created with ID: ${callId}`);
    console.log(`[DEBUG] Registry stats after creation:`, JSON.stringify(stats));
    console.log(`[DEBUG] Call details:`, parsed.data.phoneNumber, parsed.data.contactName);

    // Additional verification
    console.log(`[DEBUG-START] Verifying call exists in registry...`);
    const verifyCall = callRegistry.get(callId);
    console.log(`[DEBUG-START] Call verification result: ${!!verifyCall}`);

    // 4. Send to bridge WITH AUTH
    const BRIDGE_URL = process.env.TWILIO_BRIDGE_URL;
    const BRIDGE_SECRET = process.env.BRIDGE_SECRET;

    if (!BRIDGE_URL) {
      console.error('TWILIO_BRIDGE_URL not configured');
      callRegistry.update(callId, {
        status: 'failed',
        error: 'Bridge URL not configured'
      });
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      );
    }

    if (!BRIDGE_SECRET) {
      console.error('BRIDGE_SECRET not configured');
      callRegistry.update(callId, {
        status: 'failed',
        error: 'Bridge configuration error'
      });
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      );
    }

    const response = await fetch(`${BRIDGE_URL}/start-call`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Secret': BRIDGE_SECRET
      },
      body: JSON.stringify({
        callId,
        to: parsed.data.phoneNumber,
        context: parsed.data
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Bridge error:', errorText);

      callRegistry.update(callId, {
        status: 'failed',
        error: `Bridge error: ${response.status}`
      });

      return NextResponse.json(
        { error: 'Failed to start call', details: errorText },
        { status: 500 }
      );
    }

    // 5. Read the bridge response to get the Twilio SID
    const bridgeResponse = await response.json();

    // 6. Update status to calling WITH the Twilio SID
    callRegistry.update(callId, {
      status: 'calling',
      sid: bridgeResponse.sid  // Store Twilio's call identifier
    });

    // 7. Return call ID and SID to client
    return NextResponse.json({
      callId,
      sid: bridgeResponse.sid,  // Include SID in response for client tracking
      status: 'calling',
      message: `Initiating call to ${parsed.data.contactName || parsed.data.phoneNumber}`
    });

  } catch (error) {
    console.error('Error in /api/calls/start:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}