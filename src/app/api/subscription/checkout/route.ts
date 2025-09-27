import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { supabase } from '@/lib/supabase';
import { createServerSupabaseClient } from '@/lib/supabase-server';

// Test: Moving Stripe initialization back to module level
// Now that env vars are properly formatted (no trailing \n)
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2025-08-27.basil',
});

// Ensure Node.js runtime
export const runtime = 'nodejs';

// Rate limiting
const checkoutAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const attempt = checkoutAttempts.get(ip);

  if (attempt && attempt.resetAt < now) {
    checkoutAttempts.delete(ip);
  }

  const current = checkoutAttempts.get(ip);
  if (current) {
    if (current.count >= 3) {  // Max 3 checkout attempts per minute
      return false;
    }
    current.count++;
  } else {
    checkoutAttempts.set(ip, {
      count: 1,
      resetAt: now + 60000  // Reset after 1 minute
    });
  }

  return true;
}

export async function POST(req: NextRequest) {
  try {
    // COMMENTED OUT FOR TESTING: Initialize Stripe with API key (fixed env vars)
    // if (!process.env.STRIPE_SECRET_KEY) {
    //   console.error('STRIPE_SECRET_KEY is not defined');
    //   return NextResponse.json(
    //     { error: 'Payment system not configured' },
    //     { status: 500 }
    //   );
    // }

    // const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    //   apiVersion: '2025-08-27.basil',
    // });

    // 1. Rate limiting
    const ip = req.headers.get('x-forwarded-for') ||
                req.headers.get('x-real-ip') ||
                'unknown';

    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        { error: 'Too many checkout attempts. Please wait a minute.' },
        { status: 429 }
      );
    }

    // 2. Get user session from Authorization header
    const authHeader = req.headers.get('authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Missing or invalid authorization header' },
        { status: 401 }
      );
    }

    const token = authHeader.replace('Bearer ', '');

    // Validate token and get user
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Invalid authentication token' },
        { status: 401 }
      );
    }

    // 3. Get user's usage record using service role client
    const serverSupabase = createServerSupabaseClient();
    const { data: userUsage, error: fetchError } = await serverSupabase
      .from('user_usage')
      .select('*')
      .eq('user_id', user.id)
      .single();

    if (fetchError || !userUsage) {
      console.error('Error fetching user usage:', fetchError);
      return NextResponse.json(
        { error: 'Could not find user usage record' },
        { status: 404 }
      );
    }

    // 4. Check if user already has active subscription
    if (userUsage.subscription_status === 'active') {
      return NextResponse.json(
        { error: 'You already have an active subscription' },
        { status: 400 }
      );
    }

    // 5. Parse request body for tier selection
    const body = await req.json();
    const { tier } = body as { tier: 'basic' | 'pro' };

    if (!tier || !['basic', 'pro'].includes(tier)) {
      return NextResponse.json(
        { error: 'Invalid subscription tier' },
        { status: 400 }
      );
    }

    // 6. Get the appropriate price ID
    const priceId = tier === 'pro'
      ? process.env.STRIPE_PRO_PRICE_ID
      : process.env.STRIPE_BASIC_PRICE_ID;

    if (!priceId) {
      console.error(`Price ID not configured for ${tier} tier`);
      return NextResponse.json(
        { error: 'Subscription tier not configured' },
        { status: 500 }
      );
    }

    // 7. Create Stripe Checkout Session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      mode: 'subscription',
      // Pre-fill customer email
      customer_email: user.email,
      // Store user info in metadata for webhook processing
      metadata: {
        user_id: user.id,
        email: user.email || '',
        tier: tier
      },
      // Success and cancel URLs
      success_url: `${process.env.NEXT_PUBLIC_APP_URL || req.headers.get('origin')}/?subscription=success`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL || req.headers.get('origin')}/?subscription=cancelled`,
      // Allow promotion codes (optional)
      allow_promotion_codes: true,
      // Billing address collection (recommended for tax/fraud prevention)
      billing_address_collection: 'auto',
      // Configure trial period (optional - remove for immediate billing)
      // subscription_data: {
      //   trial_period_days: 7,
      // },
    });

    // 8. Log checkout session creation
    console.log(`Checkout session created for user ${user.id} (${tier} tier): ${session.id}`);

    // 9. Return checkout URL for redirect
    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
      tier: tier
    });

  } catch (error) {
    console.error('Error creating checkout session:', error);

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

// Customer Portal endpoint for managing subscriptions
export async function GET(req: NextRequest) {
  try {
    // COMMENTED OUT FOR TESTING: Initialize Stripe with API key
    // if (!process.env.STRIPE_SECRET_KEY) {
    //   console.error('STRIPE_SECRET_KEY is not defined');
    //   return NextResponse.json(
    //     { error: 'Payment system not configured' },
    //     { status: 500 }
    //   );
    // }

    // const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    //   apiVersion: '2025-08-27.basil',
    // });

    // Get user session from Authorization header
    const authHeader = req.headers.get('authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Missing or invalid authorization header' },
        { status: 401 }
      );
    }

    const token = authHeader.replace('Bearer ', '');

    // Validate token and get user
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Invalid authentication token' },
        { status: 401 }
      );
    }

    // Get user's Stripe customer ID using service role client
    const serverSupabase = createServerSupabaseClient();
    const { data: userUsage, error: fetchError } = await serverSupabase
      .from('user_usage')
      .select('stripe_customer_id')
      .eq('user_id', user.id)
      .single();

    if (fetchError || !userUsage || !userUsage.stripe_customer_id) {
      return NextResponse.json(
        { error: 'No active subscription found' },
        { status: 404 }
      );
    }

    // Create portal session
    const portalSession = await stripe.billingPortal.sessions.create({
      customer: userUsage.stripe_customer_id,
      return_url: `${process.env.NEXT_PUBLIC_APP_URL || req.headers.get('origin')}/`,
    });

    // Return portal URL
    return NextResponse.json({
      url: portalSession.url
    });

  } catch (error) {
    console.error('Error creating portal session:', error);
    return NextResponse.json(
      { error: 'Failed to create portal session' },
      { status: 500 }
    );
  }
}