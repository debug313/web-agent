import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { supabase } from '@/lib/supabase';
import { createServerSupabaseClient } from '@/lib/supabase-server';

// Test: Moving Stripe initialization back to module level
// Trim env vars to handle any trailing whitespace or \n characters
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY?.trim() || '', {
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
    // Check if Stripe is configured
    if (!process.env.STRIPE_SECRET_KEY) {
      console.error('STRIPE_SECRET_KEY is not defined');
      return NextResponse.json(
        { error: 'Payment system not configured' },
        { status: 500 }
      );
    }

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

    // 4. Check if user can upgrade (based on stripe_price_id, not subscription_status)
    // LEGACY: subscription_status check removed - using stripe_price_id as single source of truth
    // TODO: Consider removing subscription_status field entirely from database after confirming

    const currentPriceId = userUsage.stripe_price_id?.trim();
    const basicPriceId = process.env.STRIPE_BASIC_PRICE_ID?.trim();
    const proPriceId = process.env.STRIPE_PRO_PRICE_ID?.trim();

    // Determine current tier based on price ID
    const isCurrentlyBasic = currentPriceId === basicPriceId;
    const isCurrentlyPro = currentPriceId === proPriceId;

    // 5. Parse request body for tier selection
    const body = await req.json();
    const { tier } = body as { tier: 'basic' | 'pro' };

    if (!tier || !['basic', 'pro'].includes(tier)) {
      return NextResponse.json(
        { error: 'Invalid subscription tier' },
        { status: 400 }
      );
    }

    // LEGACY 10-6-25: Old validation blocked Pro users and same-tier purchases
    // Now allowing all tier changes (upgrades and downgrades) via Subscriptions API
    // if (isCurrentlyPro) {
    //   // Pro users can't upgrade further
    //   return NextResponse.json(
    //     { error: 'You already have the Pro plan' },
    //     { status: 400 }
    //   );
    // }
    //
    // if (isCurrentlyBasic && tier === 'basic') {
    //   // Already on Basic, trying to buy Basic again
    //   return NextResponse.json(
    //     { error: 'You already have the Basic plan' },
    //     { status: 400 }
    //   );
    // }

    // 6. Get the appropriate price ID
    const priceId = tier === 'pro'
      ? process.env.STRIPE_PRO_PRICE_ID?.trim()
      : process.env.STRIPE_BASIC_PRICE_ID?.trim();

    if (!priceId) {
      console.error(`Price ID not configured for ${tier} tier`);
      return NextResponse.json(
        { error: 'Subscription tier not configured' },
        { status: 500 }
      );
    }

    // 10-6-25: Check if user already has same tier
    if (currentPriceId === priceId) {
      return NextResponse.json(
        { error: `You already have the ${tier === 'pro' ? 'Pro' : 'Basic'} plan` },
        { status: 400 }
      );
    }

    // 7. NEW 10-6-25: Detect if this is an upgrade/downgrade (user has existing subscription)
    const hasActiveSubscription = !!userUsage.stripe_customer_id && !!currentPriceId;

    if (hasActiveSubscription) {
      // User has active subscription - use Subscriptions API for instant tier change
      console.log(`User ${user.id} has active subscription, using Subscriptions API to change from ${currentPriceId} to ${priceId}`);

      // Get their current active subscription
      const subscriptions = await stripe.subscriptions.list({
        customer: userUsage.stripe_customer_id,
        status: 'active',
        limit: 1,
      });

      if (subscriptions.data.length === 0) {
        console.error(`No active subscription found for customer ${userUsage.stripe_customer_id}`);
        return NextResponse.json(
          { error: 'No active subscription found. Please contact support.' },
          { status: 404 }
        );
      }

      const subscription = subscriptions.data[0];

      // Update subscription to new price (immediate change with proration)
      const updatedSubscription = await stripe.subscriptions.update(subscription.id, {
        items: [{
          id: subscription.items.data[0].id,
          price: priceId,
        }],
        proration_behavior: 'create_prorations',  // Credit/charge prorated amount
      });

      console.log(`Subscription ${subscription.id} updated: ${currentPriceId} -> ${priceId} (tier: ${tier})`);

      // Return success without checkout URL (instant upgrade/downgrade)
      return NextResponse.json({
        upgraded: true,
        subscriptionId: updatedSubscription.id,
        tier: tier,
        message: `Successfully ${tier === 'pro' ? 'upgraded to' : 'changed to'} ${tier === 'pro' ? 'Pro' : 'Basic'} plan`
      });
    }

    // 8. User doesn't have subscription - create Stripe Checkout Session for new subscription
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      mode: 'subscription',
      // 10-6-25: Reuse existing customer if available, otherwise create new with email
      ...(userUsage.stripe_customer_id
        ? { customer: userUsage.stripe_customer_id }
        : { customer_email: user.email }
      ),
      // Store user info in metadata for webhook processing
      metadata: {
        user_id: user.id,
        email: user.email || '',
        tier: tier
      },
      // Success and cancel URLs
      success_url: `${process.env.NEXT_PUBLIC_APP_URL?.trim() || req.headers.get('origin')}/?subscription=success`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL?.trim() || req.headers.get('origin')}/?subscription=cancelled`,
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
    // Check if Stripe is configured
    if (!process.env.STRIPE_SECRET_KEY) {
      console.error('STRIPE_SECRET_KEY is not defined');
      return NextResponse.json(
        { error: 'Payment system not configured' },
        { status: 500 }
      );
    }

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

    // Create portal session with configuration ID
    // Build return URL with proper scheme
    let returnUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (!returnUrl) {
      const origin = req.headers.get('origin');
      if (origin && origin.startsWith('http')) {
        returnUrl = origin;
      } else {
        // Fallback to hardcoded production URL if nothing else works
        returnUrl = 'https://web-agent-one.vercel.app';
      }
    }

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: userUsage.stripe_customer_id,
      return_url: returnUrl,
      configuration: process.env.STRIPE_PORTAL_CONFIG_ID?.trim(),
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