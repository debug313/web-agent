/**
 * Stripe Test vs Live Mode Explorer
 *
 * This script compares your test mode and live mode Stripe configurations
 * to help you migrate from test to production.
 */

const Stripe = require('stripe');

// Test mode credentials (from .env.local)
const TEST_SECRET = 'sk_test_REDACTED';

// Live mode credentials (provided by user)
const LIVE_SECRET = 'sk_live_REDACTED';
const LIVE_PUBLISHABLE = 'pk_live_51SBkwSHXTjPUMyJTIYP5s2OQAhbChGDvmwoaBIZ4huMAvn9rdFLmyfumwJvPeqBVpiZswAAZZCCKviqpuENuzefm00gt9dDdOd';

// Initialize Stripe clients
const stripeTest = new Stripe(TEST_SECRET, { apiVersion: '2025-08-27.basil' });
const stripeLive = new Stripe(LIVE_SECRET, { apiVersion: '2025-08-27.basil' });

async function exploreMode(stripe, modeName) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`${modeName.toUpperCase()} MODE`);
  console.log('='.repeat(60));

  try {
    // List products
    console.log('\n📦 Products:');
    const products = await stripe.products.list({ limit: 10 });

    if (products.data.length === 0) {
      console.log('  ⚠️  No products found');
    } else {
      for (const product of products.data) {
        console.log(`\n  • ${product.name} (${product.id})`);
        console.log(`    Description: ${product.description || 'N/A'}`);
        console.log(`    Active: ${product.active}`);
        console.log(`    Created: ${new Date(product.created * 1000).toLocaleString()}`);

        // Get prices for this product
        const prices = await stripe.prices.list({ product: product.id, limit: 10 });
        console.log(`    Prices:`);
        for (const price of prices.data) {
          const amount = price.unit_amount ? `$${(price.unit_amount / 100).toFixed(2)}` : 'Custom';
          const interval = price.recurring ? `/${price.recurring.interval}` : 'one-time';
          console.log(`      - ${price.id}: ${amount} ${price.currency.toUpperCase()} ${interval}`);
          console.log(`        Active: ${price.active}`);
        }
      }
    }

    // List webhook endpoints
    console.log('\n🔗 Webhook Endpoints:');
    const webhooks = await stripe.webhookEndpoints.list({ limit: 10 });

    if (webhooks.data.length === 0) {
      console.log('  ⚠️  No webhook endpoints found');
    } else {
      for (const webhook of webhooks.data) {
        console.log(`\n  • ${webhook.url}`);
        console.log(`    ID: ${webhook.id}`);
        console.log(`    Status: ${webhook.status}`);
        console.log(`    Events: ${webhook.enabled_events.join(', ')}`);
        console.log(`    Secret: whsec_*** (hidden)`);
      }
    }

    // List billing portal configurations
    console.log('\n🏠 Customer Portal Configurations:');
    const configs = await stripe.billingPortal.configurations.list({ limit: 10 });

    if (configs.data.length === 0) {
      console.log('  ⚠️  No portal configurations found');
    } else {
      for (const config of configs.data) {
        console.log(`\n  • ${config.id}`);
        console.log(`    Active: ${config.active}`);
        console.log(`    Default return URL: ${config.default_return_url || 'Not set'}`);
        console.log(`    Features:`);
        console.log(`      - Invoice history: ${config.features.invoice_history.enabled}`);
        console.log(`      - Subscription cancel: ${config.features.subscription_cancel.enabled}`);
        console.log(`      - Subscription update: ${config.features.subscription_update.enabled}`);
      }
    }

    // Account info
    console.log('\n👤 Account Info:');
    const account = await stripe.accounts.retrieve();
    console.log(`  Business name: ${account.business_profile?.name || account.settings?.dashboard?.display_name || 'N/A'}`);
    console.log(`  Email: ${account.email || 'N/A'}`);
    console.log(`  Country: ${account.country}`);
    console.log(`  Charges enabled: ${account.charges_enabled}`);
    console.log(`  Payouts enabled: ${account.payouts_enabled}`);

  } catch (error) {
    console.error(`\n❌ Error exploring ${modeName} mode:`, error.message);
    if (error.type === 'StripeAuthenticationError') {
      console.error('   Check that your API key is correct and has proper permissions.');
    }
  }
}

async function compareAndReport() {
  console.log('\n' + '='.repeat(60));
  console.log('STRIPE CONFIGURATION EXPLORER');
  console.log('='.repeat(60));

  // Explore test mode
  await exploreMode(stripeTest, 'test');

  // Explore live mode
  await exploreMode(stripeLive, 'live');

  // Generate migration checklist
  console.log('\n' + '='.repeat(60));
  console.log('MIGRATION CHECKLIST');
  console.log('='.repeat(60));
  console.log('\nBased on the comparison above, you need to ensure:');
  console.log('  [ ] Products in live mode match test mode (names, descriptions)');
  console.log('  [ ] Prices in live mode match test mode (amounts, intervals)');
  console.log('  [ ] Webhook endpoint created in live mode');
  console.log('  [ ] Portal configuration created in live mode');
  console.log('  [ ] Account is fully activated (charges_enabled: true)');
  console.log('\nLive mode credentials to add to Vercel:');
  console.log(`  STRIPE_SECRET_KEY=${LIVE_SECRET}`);
  console.log(`  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=${LIVE_PUBLISHABLE}`);
  console.log('\nNote: Price IDs and webhook secrets will be different in live mode!');
  console.log('You\'ll need to copy those from the output above.\n');
}

// Run the comparison
compareAndReport().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
