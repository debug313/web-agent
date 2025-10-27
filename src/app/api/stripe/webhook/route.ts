// Webhook handler - updated 2025-10-04 with new signing secret
import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createServerSupabaseClient } from '@/lib/supabase-server';
import { USAGE_CONFIG } from '@/lib/config';

// Test: Moving Stripe initialization back to module level
// Trim env var to handle any trailing whitespace/newlines
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY?.trim() || '', {
  apiVersion: '2025-08-27.basil',
});

// Disable body parsing, we need raw body for signature verification
export const runtime = 'nodejs';

// Track processed events to prevent duplicates
const processedEvents = new Set<string>();

export async function POST(req: NextRequest) {
  let event: Stripe.Event;

  try {
    // Get raw body as text for signature verification
    const body = await req.text();

    // Get Stripe signature from headers
    const signature = req.headers.get('stripe-signature');

    if (!signature) {
      console.error('No stripe-signature header found');
      return NextResponse.json(
        { error: 'No signature header' },
        { status: 400 }
      );
    }

    // Get webhook secret from environment
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

    if (!webhookSecret) {
      console.error('STRIPE_WEBHOOK_SECRET not configured');
      return NextResponse.json(
        { error: 'Webhook secret not configured' },
        { status: 500 }
      );
    }

    // Verify webhook signature and construct event
    try {
      event = stripe.webhooks.constructEvent(
        body,
        signature,
        webhookSecret
      );
    } catch (err) {
      console.error('Webhook signature verification failed:', err);
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 400 }
      );
    }

    // Prevent duplicate processing
    if (processedEvents.has(event.id)) {
      console.log(`Event ${event.id} already processed, skipping`);
      return NextResponse.json({ received: true });
    }

    // Log event for debugging
    console.log(`Processing webhook event: ${event.type} (${event.id})`);

    // Handle different event types
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;

        // 2025-10-27: Check if this is a token purchase (mode=payment) or subscription
        if (session.mode === 'payment') {
          // TOKEN PURCHASE (new pay-as-you-go model)
          const email = session.customer_email || session.customer_details?.email;
          const stripeCustomerId = session.customer as string;
          const tokenCount = parseInt(session.metadata?.token_count || '50000');

          if (!email) {
            console.error('No email found in token purchase checkout session');
            break;
          }

          console.log(`Token purchase completed for email: ${email}, tokens: ${tokenCount}`);

          // Create or update user in Supabase
          const serverSupabase = createServerSupabaseClient();

          // First, check if user already exists with this email
          const { data: existingUser } = await serverSupabase
            .from('user_usage')
            .select('*')
            .eq('email', email.toLowerCase())
            .single();

          if (existingUser) {
            // User exists - add tokens to their account
            const { error } = await serverSupabase
              .from('user_usage')
              .update({
                purchased_tokens: (existingUser.purchased_tokens || 0) + tokenCount,
                total_tokens_granted: (existingUser.total_tokens_granted || 0) + tokenCount,
                stripe_customer_id: stripeCustomerId,  // Update customer ID if not set
                updated_at: new Date().toISOString()
              })
              .eq('email', email.toLowerCase());

            if (error) {
              console.error('Failed to add tokens to existing user:', error);
            } else {
              console.log(`Added ${tokenCount} tokens to existing user: ${email}`);
            }
          } else {
            // New user - create Supabase auth user first, then usage record
            // Note: We can't create auth users directly from webhook without user interaction
            // Instead, create usage record and let user authenticate later
            const { error } = await serverSupabase
              .from('user_usage')
              .insert({
                email: email.toLowerCase(),
                purchased_tokens: tokenCount,
                total_tokens_granted: tokenCount,
                stripe_customer_id: stripeCustomerId,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
              });

            if (error) {
              console.error('Failed to create user usage record for token purchase:', error);
            } else {
              console.log(`Created new user usage record for: ${email} with ${tokenCount} tokens`);
            }
          }
          break;
        }

        // SUBSCRIPTION (existing flow)
        const userId = session.metadata?.user_id;
        const email = session.metadata?.email || session.customer_email;

        if (!userId || !email) {
          console.error('Missing user_id or email in checkout session metadata');
          break;
        }

        // Get subscription details
        const subscription = await stripe.subscriptions.retrieve(session.subscription as string);
        const priceId = subscription.items.data[0]?.price.id;

        // Determine tier based on price ID
        let tokensGranted = USAGE_CONFIG.TOTAL_FREE_TOKENS;
        let tier = 'basic';

        if (priceId === process.env.STRIPE_PRO_PRICE_ID?.trim()) {
          tokensGranted = USAGE_CONFIG.PRO_TIER_TOKENS;
          tier = 'pro';
        } else if (priceId === process.env.STRIPE_BASIC_PRICE_ID?.trim()) {
          tokensGranted = USAGE_CONFIG.BASIC_TIER_TOKENS;
          tier = 'basic';
        }

        // Update user in Supabase
        const serverSupabase = createServerSupabaseClient();
        const { error } = await serverSupabase
          .from('user_usage')
          .update({
            subscription_status: 'active',  // LEGACY: kept for compatibility, price_id is the real tier tracker
            stripe_customer_id: session.customer as string,
            stripe_price_id: priceId,  // Store the price ID for tier identification (PRIMARY)
            total_tokens_granted: tokensGranted,
            updated_at: new Date().toISOString()
          })
          .eq('user_id', userId);

        if (error) {
          console.error('Failed to update user subscription status:', error);
          // TODO 10-21-25: Return 500 status here so Stripe retries the webhook
          // Current behavior: Returns 200 even on DB failure, causing users to pay but not get access
          // Should be: return NextResponse.json({ error: 'Database update failed' }, { status: 500 });
        } else {
          console.log(`Subscription activated for user ${userId} (${tier} tier)`);
        }
        break;
      }

      case 'invoice.payment_succeeded': {
        // Subscription renewed (monthly payment)
        const invoice = event.data.object as Stripe.Invoice;

        // Skip first invoice (already handled by checkout.session.completed)
        if (invoice.billing_reason === 'subscription_create') {
          break;
        }

        const customerId = invoice.customer as string;

        // Find user by Stripe customer ID
        const serverSupabase2 = createServerSupabaseClient();
        const { data: user, error: fetchError } = await serverSupabase2
          .from('user_usage')
          .select('*')
          .eq('stripe_customer_id', customerId)
          .single();

        if (fetchError || !user) {
          console.error('Could not find user for customer:', customerId);
          break;
        }

        // Reset usage for new billing period
        const { error: updateError } = await serverSupabase2
          .from('user_usage')
          .update({
            // Reset all token usage for the new billing cycle
            text_input_tokens: 0,
            text_output_tokens: 0,
            audio_input_tokens: 0,
            audio_output_tokens: 0,
            text_input_cached_tokens: 0,
            audio_input_cached_tokens: 0,
            updated_at: new Date().toISOString()
          })
          .eq('stripe_customer_id', customerId);

        if (updateError) {
          console.error('Failed to reset user usage:', updateError);
          // TODO 10-21-25: Return 500 status here so Stripe retries the webhook
          // Current behavior: Returns 200 even on DB failure, causing token reset to fail silently
        } else {
          console.log(`Usage reset for customer ${customerId} after renewal (tokens cleared)`);
        }
        break;
      }

      case 'customer.subscription.updated': {
        // Handle subscription changes (upgrades, downgrades, plan switches)
        const subscription = event.data.object as Stripe.Subscription;
        const customerId = subscription.customer as string;

        // Get the new price ID from the subscription items
        const newPriceId = subscription.items.data[0]?.price.id;

        // 10-6-25: Calculate token limit based on new price ID (same logic as checkout.session.completed)
        let tokensGranted = USAGE_CONFIG.TOTAL_FREE_TOKENS;
        let tier = 'free';

        if (newPriceId === process.env.STRIPE_PRO_PRICE_ID?.trim()) {
          tokensGranted = USAGE_CONFIG.PRO_TIER_TOKENS;
          tier = 'pro';
        } else if (newPriceId === process.env.STRIPE_BASIC_PRICE_ID?.trim()) {
          tokensGranted = USAGE_CONFIG.BASIC_TIER_TOKENS;
          tier = 'basic';
        }

        // Update user's price_id and token limit when subscription changes
        const serverSupabase = createServerSupabaseClient();
        const { error } = await serverSupabase
          .from('user_usage')
          .update({
            stripe_price_id: newPriceId,
            total_tokens_granted: tokensGranted,  // 10-6-25: Update token limit on tier change
            // LEGACY: keeping subscription_status update for compatibility
            // TODO: Consider removing subscription_status field after confirming price_id is sufficient
            subscription_status: subscription.status === 'active' ? 'active' : 'cancelled',
            updated_at: new Date().toISOString()
          })
          .eq('stripe_customer_id', customerId);

        if (error) {
          console.error('Failed to update subscription changes:', error);
          // TODO 10-21-25: Return 500 status here so Stripe retries the webhook
          // Current behavior: Returns 200 even on DB failure, tier changes not applied
        } else {
          console.log(`Subscription updated for customer ${customerId}: ${newPriceId} (${tier} tier, ${tokensGranted} tokens)`);
        }
        break;
      }

      case 'customer.subscription.deleted': {
        // Subscription cancelled or expired
        const subscription = event.data.object as Stripe.Subscription;
        const customerId = subscription.customer as string;

        // Update user status to cancelled
        const serverSupabase3 = createServerSupabaseClient();
        const { error } = await serverSupabase3
          .from('user_usage')
          .update({
            subscription_status: 'cancelled',  // LEGACY: kept for compatibility
            stripe_price_id: null,  // Clear the price ID when subscription is cancelled (PRIMARY)
            total_tokens_granted: USAGE_CONFIG.TOTAL_FREE_TOKENS, // Back to free tier tokens
            updated_at: new Date().toISOString()
          })
          .eq('stripe_customer_id', customerId);

        if (error) {
          console.error('Failed to update cancelled subscription:', error);
          // TODO 10-21-25: Return 500 status here so Stripe retries the webhook
          // Current behavior: Returns 200 even on DB failure, user keeps premium access after cancellation
        } else {
          console.log(`Subscription cancelled for customer ${customerId}`);
        }
        break;
      }

      case 'invoice.payment_failed': {
        // Payment failed (card declined, etc.)
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = invoice.customer as string;

        // Log the failure (you might want to send an email here)
        console.warn(`Payment failed for customer ${customerId}`);

        // Optionally update user status to 'past_due'
        // For MVP, we'll let Stripe handle retries
        break;
      }

      default:
        // Unhandled event type (not an error, just not relevant to us)
        console.log(`Unhandled event type: ${event.type}`);
    }

    // Mark event as processed
    processedEvents.add(event.id);

    // Clean up old events after 100 entries to prevent memory leak
    if (processedEvents.size > 100) {
      const eventsArray = Array.from(processedEvents);
      eventsArray.slice(0, 50).forEach(id => processedEvents.delete(id));
    }

    // Return 200 to acknowledge receipt
    return NextResponse.json({ received: true });

  } catch (error) {
    console.error('Webhook handler error:', error);
    return NextResponse.json(
      { error: 'Webhook handler failed' },
      { status: 500 }
    );
  }
}