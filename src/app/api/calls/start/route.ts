import { NextRequest, NextResponse } from 'next/server';
import { callRegistry } from '@/lib/calls';
import { CallContext } from '@/lib/calls/types';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';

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
  additionalNotes: z.string().max(500).trim().nullable().optional(),
  chatSessionId: z.string().uuid().optional()  // Link to chat session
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

    // 2. Get authenticated user (for recording whitelist)
    const authHeader = req.headers.get('authorization');
    let userEmail: string | null = null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.replace('Bearer ', '');
      const { data: { user } } = await supabase.auth.getUser(token);
      userEmail = user?.email || null;
    }

    // 3. Parse and validate input
    const body = await req.json();
    const parsed = schema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.errors },
        { status: 400 }
      );
    }

    // 3a. OPTIONAL: Check authorization (commented for development)
    /*
    const isAllowed = await isNumberAllowed(parsed.data.phoneNumber);
    if (!isAllowed) {
      return NextResponse.json(
        { error: 'Number not authorized for calling' },
        { status: 403 }
      );
    }
    */

    // 4. Create call record with user email and chat session link
    const callId = await callRegistry.create({
      ...parsed.data,
      userEmail,
      chatSessionId: parsed.data.chatSessionId
    });

    // 5. Send to bridge WITH AUTH
    const BRIDGE_URL = process.env.TWILIO_BRIDGE_URL;
    const BRIDGE_SECRET = process.env.BRIDGE_SECRET;

    if (!BRIDGE_URL) {
      console.error('TWILIO_BRIDGE_URL not configured');
      await callRegistry.update(callId, {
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
      await callRegistry.update(callId, {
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
        context: {
          ...parsed.data,
          userEmail,
          chatSessionId: parsed.data.chatSessionId
        }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Bridge error:', errorText);

      await callRegistry.update(callId, {
        status: 'failed',
        error: `Bridge error: ${response.status}`
      });

      return NextResponse.json(
        { error: 'Failed to start call', details: errorText },
        { status: 500 }
      );
    }

    // 6. Read the bridge response to get the Twilio SID
    const bridgeResponse = await response.json();

    // 7. Update status to calling WITH the Twilio SID
    await callRegistry.update(callId, {
      status: 'calling',
      sid: bridgeResponse.sid  // Store Twilio's call identifier
    });

    // 8. Return call ID and SID to client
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