/**
 * Stripe Live Mode Setup Script
 *
 * Creates webhook endpoint and portal configuration in live mode
 * to match your test mode setup.
 */

const Stripe = require('stripe');

// Live mode credentials
const LIVE_SECRET = 'sk_live_REDACTED';

// Your production URL (use agentalex.ai or web-agent-one.vercel.app)
const PRODUCTION_URL = 'https://agentalex.ai';  // Change if needed

// Initialize Stripe client for live mode
const stripe = new Stripe(LIVE_SECRET, { apiVersion: '2025-08-27.basil' });

async function createWebhookEndpoint() {
  console.log('\n📡 Creating webhook endpoint...');

  try {
    const webhook = await stripe.webhookEndpoints.create({
      url: `${PRODUCTION_URL}/api/stripe/webhook`,
      enabled_events: [
        'checkout.session.completed',
        'invoice.payment_succeeded',
        'customer.subscription.updated',
        'customer.subscription.deleted',
        'invoice.payment_failed',
      ],
      description: 'Production webhook for subscription management',
    });

    console.log('✅ Webhook endpoint created!');
    console.log(`   ID: ${webhook.id}`);
    console.log(`   URL: ${webhook.url}`);
    console.log(`   Status: ${webhook.status}`);
    console.log(`\n   🔑 IMPORTANT - Save this webhook secret:`);
    console.log(`   STRIPE_WEBHOOK_SECRET=${webhook.secret}`);

    return webhook;
  } catch (error) {
    console.error('❌ Error creating webhook:', error.message);
    if (error.code === 'url_invalid') {
      console.error('   Make sure your production URL is accessible from the internet.');
    }
    throw error;
  }
}

async function createPortalConfiguration() {
  console.log('\n🏠 Creating customer portal configuration...');

  try {
    const config = await stripe.billingPortal.configurations.create({
      business_profile: {
        headline: 'Manage your subscription',
      },
      default_return_url: PRODUCTION_URL,
      features: {
        invoice_history: { enabled: true },
        subscription_cancel: {
          enabled: true,
          mode: 'at_period_end',  // Cancel at end of billing period (friendlier)
          cancellation_reason: {
            enabled: true,
            options: [
              'too_expensive',
              'missing_features',
              'switched_service',
              'unused',
              'other',
            ],
          },
        },
        subscription_update: {
          enabled: true,
          default_allowed_updates: ['price'],  // Allow plan upgrades/downgrades
          proration_behavior: 'create_prorations',  // Credit/charge for mid-month changes
          products: [
            {
              product: 'prod_TBhEe72ziaUpMt',  // Basic Voice Agent
              prices: ['price_1SFJpjHXTjPUMyJTtF5jnxvq']
            },
            {
              product: 'prod_TBhETYnfrlM4Og',  // Pro Voice Agent
              prices: ['price_1SFJpcHXTjPUMyJTgaKmjVax']
            }
          ]
        },
        payment_method_update: { enabled: true },
      },
    });

    console.log('✅ Portal configuration created!');
    console.log(`   ID: ${config.id}`);
    console.log(`   Active: ${config.active}`);
    console.log(`   Return URL: ${config.default_return_url}`);
    console.log(`\n   🔑 Save this configuration ID:`);
    console.log(`   STRIPE_PORTAL_CONFIG_ID=${config.id}`);

    return config;
  } catch (error) {
    console.error('❌ Error creating portal configuration:', error.message);
    throw error;
  }
}

async function setupLiveMode() {
  console.log('='.repeat(60));
  console.log('STRIPE LIVE MODE SETUP');
  console.log('='.repeat(60));
  console.log(`\nProduction URL: ${PRODUCTION_URL}`);
  console.log('This script will create:');
  console.log('  1. Webhook endpoint');
  console.log('  2. Customer portal configuration');
  console.log('\n' + '='.repeat(60));

  try {
    // Create webhook endpoint
    const webhook = await createWebhookEndpoint();

    // Create portal configuration
    const config = await createPortalConfiguration();

    // Generate summary
    console.log('\n' + '='.repeat(60));
    console.log('✅ LIVE MODE SETUP COMPLETE');
    console.log('='.repeat(60));
    console.log('\n📝 Add these to Vercel Production environment variables:');
    console.log('\nAPI Keys:');
    console.log(`  STRIPE_SECRET_KEY=sk_live_REDACTED`);
    console.log(`  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_51SBkwSHXTjPUMyJTIYP5s2OQAhbChGDvmwoaBIZ4huMAvn9rdFLmyfumwJvPeqBVpiZswAAZZCCKviqpuENuzefm00gt9dDdOd`);
    console.log('\nPrice IDs (from earlier):');
    console.log(`  STRIPE_BASIC_PRICE_ID=price_1SFJpjHXTjPUMyJTtF5jnxvq`);
    console.log(`  STRIPE_PRO_PRICE_ID=price_1SFJpcHXTjPUMyJTgaKmjVax`);
    console.log(`  NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID=price_1SFJpjHXTjPUMyJTtF5jnxvq`);
    console.log(`  NEXT_PUBLIC_STRIPE_PRO_PRICE_ID=price_1SFJpcHXTjPUMyJTgaKmjVax`);
    console.log('\nWebhook (from this script):');
    console.log(`  STRIPE_WEBHOOK_SECRET=${webhook.secret}`);
    console.log('\nPortal Configuration (from this script):');
    console.log(`  STRIPE_PORTAL_CONFIG_ID=${config.id}`);
    console.log('\n' + '='.repeat(60));
    console.log('\n🚀 Next steps:');
    console.log('  1. Update Vercel production environment variables above');
    console.log('  2. Trigger new deployment (or it auto-deploys on push)');
    console.log('  3. Test checkout flow with real credit card');
    console.log('  4. Verify webhook events arrive in Stripe Dashboard');
    console.log('\n');

  } catch (error) {
    console.error('\n❌ Setup failed:', error.message);
    process.exit(1);
  }
}

// Run the setup
setupLiveMode();
