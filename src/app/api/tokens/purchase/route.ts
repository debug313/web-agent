import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';

// Initialize Stripe with live key
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY?.trim() || '', {
  apiVersion: '2025-08-27.basil',
});

export const runtime = 'nodejs';

// Rate limiting
const purchaseAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const attempt = purchaseAttempts.get(ip);

  if (attempt && attempt.resetAt < now) {
    purchaseAttempts.delete(ip);
  }

  const current = purchaseAttempts.get(ip);
  if (current) {
    if (current.count >= 5) {  // Max 5 purchase attempts per minute
      return false;
    }
    current.count++;
  } else {
    purchaseAttempts.set(ip, {
      count: 1,
      resetAt: now + 60000  // Reset after 1 minute
    });
  }

  return true;
}

export async function POST(req: NextRequest) {
  try {
    // Check if Stripe is configured
    if (!process.env.STRIPE_SECRET_KEY) {
      console.error('STRIPE_SECRET_KEY is not defined');
      return NextResponse.json(
        { error: 'Payment system not configured' },
        { status: 500 }
      );
    }

    // Rate limiting
    const ip = req.headers.get('x-forwarded-for') ||
                req.headers.get('x-real-ip') ||
                'unknown';

    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        { error: 'Too many purchase attempts. Please wait a minute.' },
        { status: 429 }
      );
    }

    // Get token pack price ID from env
    const tokenPackPriceId = process.env.STRIPE_TOKEN_PACK_PRICE_ID?.trim();

    if (!tokenPackPriceId) {
      console.error('STRIPE_TOKEN_PACK_PRICE_ID not configured');
      return NextResponse.json(
        { error: 'Token pack not configured' },
        { status: 500 }
      );
    }

    // 2025-10-27: Get userId from request body (from signup flow)
    const body = await req.json();
    const { userId } = body;

    if (!userId) {
      return NextResponse.json(
        { error: 'Missing user ID. Please complete signup first.' },
        { status: 400 }
      );
    }

    console.log(`Token purchase requested by user: ${userId}`);

    // Create Stripe Checkout Session
    // 2025-10-27: One-time payment with userId in metadata to link payment to auth user
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price: tokenPackPriceId,
          quantity: 1,
        },
      ],
      mode: 'payment',  // One-time payment, not subscription
      // Collect customer email (no pre-authentication required)
      customer_creation: 'always',  // Always create a Stripe customer
      // Metadata for webhook processing
      metadata: {
        user_id: userId,  // KEY: Pass authenticated user ID to webhook
        token_count: '50000',
        type: 'token_pack',
      },
      // Success and cancel URLs
      success_url: `${process.env.NEXT_PUBLIC_APP_URL?.trim() || req.headers.get('origin')}/?purchase=success`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL?.trim() || req.headers.get('origin')}/?purchase=cancelled`,
      // Allow promotion codes
      allow_promotion_codes: true,
      // Automatic tax calculation
      automatic_tax: { enabled: true },
    });

    console.log(`Token purchase checkout session created: ${session.id} for user: ${userId}`);

    // Return checkout URL for redirect
    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
    });

  } catch (error) {
    console.error('Error creating token purchase checkout:', error);

    // Handle Stripe-specific errors
    if (error instanceof Stripe.errors.StripeError) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to create checkout session' },
      { status: 500 }
    );
  }
}
