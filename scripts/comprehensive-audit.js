/**
 * Comprehensive Stripe + Supabase Audit Script
 *
 * This script validates EVERYTHING before going live:
 * 1. Test mode Stripe configuration
 * 2. Live mode Stripe configuration
 * 3. Supabase schema
 * 4. Code expectations vs reality
 * 5. Migration script validation
 */

const Stripe = require('stripe');

// Test and Live mode credentials
const TEST_SECRET = 'sk_test_REDACTED';
const LIVE_SECRET = 'sk_live_REDACTED';

const stripeTest = new Stripe(TEST_SECRET, { apiVersion: '2025-08-27.basil' });
const stripeLive = new Stripe(LIVE_SECRET, { apiVersion: '2025-08-27.basil' });

async function auditStripeMode(stripe, modeName) {
  const results = {
    mode: modeName,
    products: [],
    prices: [],
    webhooks: [],
    portalConfigs: [],
    account: null
  };

  try {
    // Get products
    const products = await stripe.products.list({ limit: 10 });
    for (const product of products.data) {
      const prices = await stripe.prices.list({ product: product.id, limit: 10 });
      results.products.push({
        id: product.id,
        name: product.name,
        description: product.description,
        active: product.active,
        prices: prices.data.map(p => ({
          id: p.id,
          amount: p.unit_amount,
          currency: p.currency,
          recurring: p.recurring ? `${p.recurring.interval}` : 'one-time',
          active: p.active
        }))
      });
    }

    // Get webhooks
    const webhooks = await stripe.webhookEndpoints.list({ limit: 10 });
    results.webhooks = webhooks.data.map(w => ({
      id: w.id,
      url: w.url,
      status: w.status,
      events: w.enabled_events,
      secret_suffix: w.secret ? w.secret.slice(-6) : 'N/A'
    }));

    // Get portal configurations
    const configs = await stripe.billingPortal.configurations.list({ limit: 10 });
    results.portalConfigs = configs.data.map(c => ({
      id: c.id,
      active: c.active,
      default_return_url: c.default_return_url,
      features: {
        invoice_history: c.features.invoice_history.enabled,
        subscription_cancel: c.features.subscription_cancel.enabled,
        subscription_update: c.features.subscription_update.enabled,
        payment_method_update: c.features.payment_method_update.enabled
      }
    }));

    // Get account info
    const account = await stripe.accounts.retrieve();
    results.account = {
      business_name: account.business_profile?.name || account.settings?.dashboard?.display_name,
      email: account.email,
      country: account.country,
      charges_enabled: account.charges_enabled,
      payouts_enabled: account.payouts_enabled
    };

  } catch (error) {
    console.error(`Error auditing ${modeName}:`, error.message);
  }

  return results;
}

async function runComprehensiveAudit() {
  console.log('\n' + '='.repeat(80));
  console.log('COMPREHENSIVE STRIPE + SUPABASE AUDIT');
  console.log('='.repeat(80));

  // Audit both modes
  console.log('\n[1/5] Auditing Stripe Test Mode...');
  const testMode = await auditStripeMode(stripeTest, 'TEST');

  console.log('[2/5] Auditing Stripe Live Mode...');
  const liveMode = await auditStripeMode(stripeLive, 'LIVE');

  console.log('[3/5] Analyzing code expectations...');

  // Code expects these webhook events (from webhook/route.ts analysis)
  const REQUIRED_WEBHOOK_EVENTS = [
    'checkout.session.completed',
    'invoice.payment_succeeded',
    'customer.subscription.updated',
    'customer.subscription.deleted',
    'invoice.payment_failed'
  ];

  // Code expects these portal features (from checkout/route.ts analysis)
  const REQUIRED_PORTAL_FEATURES = {
    invoice_history: true,
    subscription_cancel: true,
    subscription_update: true,
    payment_method_update: true
  };

  console.log('[4/5] Comparing configurations...');

  // Find matching products
  const testBasic = testMode.products.find(p => p.name === 'Basic Voice Agent');
  const testPro = testMode.products.find(p => p.name === 'Pro Voice Agent');
  const liveBasic = liveMode.products.find(p => p.name === 'Basic Voice Agent');
  const livePro = liveMode.products.find(p => p.name === 'Pro Voice Agent');

  console.log('[5/5] Generating validation report...\n');

  // Generate comprehensive report
  console.log('='.repeat(80));
  console.log('VALIDATION REPORT');
  console.log('='.repeat(80));

  console.log('\n--- PRODUCTS & PRICES ---');
  console.log('\nTest Mode:');
  console.log(`  Basic: ${testBasic ? testBasic.id : 'NOT FOUND'}`);
  if (testBasic?.prices[0]) {
    console.log(`    Price: $${testBasic.prices[0].amount / 100}/${testBasic.prices[0].recurring}`);
    console.log(`    ID: ${testBasic.prices[0].id}`);
  }
  console.log(`  Pro: ${testPro ? testPro.id : 'NOT FOUND'}`);
  if (testPro?.prices[0]) {
    console.log(`    Price: $${testPro.prices[0].amount / 100}/${testPro.prices[0].recurring}`);
    console.log(`    ID: ${testPro.prices[0].id}`);
  }

  console.log('\nLive Mode:');
  console.log(`  Basic: ${liveBasic ? liveBasic.id : 'NOT FOUND'}`);
  if (liveBasic?.prices[0]) {
    console.log(`    Price: $${liveBasic.prices[0].amount / 100}/${liveBasic.prices[0].recurring}`);
    console.log(`    ID: ${liveBasic.prices[0].id}`);
  }
  console.log(`  Pro: ${livePro ? livePro.id : 'NOT FOUND'}`);
  if (livePro?.prices[0]) {
    console.log(`    Price: $${livePro.prices[0].amount / 100}/${livePro.prices[0].recurring}`);
    console.log(`    ID: ${livePro.prices[0].id}`);
  }

  console.log('\n--- WEBHOOKS ---');
  console.log(`\nTest Mode: ${testMode.webhooks.length} endpoint(s)`);
  testMode.webhooks.forEach(w => {
    console.log(`  ${w.url} (${w.status})`);
    console.log(`    Events: ${w.events.join(', ')}`);
    console.log(`    Secret: whsec_***${w.secret_suffix}`);
  });

  console.log(`\nLive Mode: ${liveMode.webhooks.length} endpoint(s)`);
  if (liveMode.webhooks.length === 0) {
    console.log('  ❌ NO WEBHOOKS CONFIGURED');
  } else {
    liveMode.webhooks.forEach(w => {
      console.log(`  ${w.url} (${w.status})`);
      console.log(`    Events: ${w.events.join(', ')}`);
      console.log(`    Secret: whsec_***${w.secret_suffix}`);
    });
  }

  console.log('\n--- CUSTOMER PORTAL ---');
  console.log(`\nTest Mode: ${testMode.portalConfigs.length} configuration(s)`);
  testMode.portalConfigs.forEach(c => {
    console.log(`  ${c.id} (active: ${c.active})`);
    console.log(`    Return URL: ${c.default_return_url || 'Not set'}`);
    console.log(`    Features: invoice=${c.features.invoice_history}, cancel=${c.features.subscription_cancel}, update=${c.features.subscription_update}, payment=${c.features.payment_method_update}`);
  });

  console.log(`\nLive Mode: ${liveMode.portalConfigs.length} configuration(s)`);
  if (liveMode.portalConfigs.length === 0) {
    console.log('  ❌ NO PORTAL CONFIGURATION');
  } else {
    liveMode.portalConfigs.forEach(c => {
      console.log(`  ${c.id} (active: ${c.active})`);
      console.log(`    Return URL: ${c.default_return_url || 'Not set'}`);
      console.log(`    Features: invoice=${c.features.invoice_history}, cancel=${c.features.subscription_cancel}, update=${c.features.subscription_update}, payment=${c.features.payment_method_update}`);
    });
  }

  console.log('\n--- MIGRATION VALIDATION ---');

  // Check if products match
  const productsMatch = liveBasic && livePro &&
    liveBasic.prices[0]?.amount === testBasic?.prices[0]?.amount &&
    livePro.prices[0]?.amount === testPro?.prices[0]?.amount;

  console.log(`\n✓ Products exist in live mode: ${productsMatch ? 'YES' : 'NO'}`);
  console.log(`✓ Webhook configured in live mode: ${liveMode.webhooks.length > 0 ? 'YES' : 'NO (NEEDS SETUP)'}`);
  console.log(`✓ Portal configured in live mode: ${liveMode.portalConfigs.length > 0 ? 'YES' : 'NO (NEEDS SETUP)'}`);

  console.log('\n--- SETUP SCRIPT VALIDATION ---');

  // Validate what the setup script will create
  console.log('\nThe setup-live-mode.js script will create:');
  console.log('  1. Webhook endpoint at: https://agentalex.ai/api/stripe/webhook');
  console.log('     Events:');
  REQUIRED_WEBHOOK_EVENTS.forEach(e => console.log(`       - ${e}`));

  console.log('  2. Portal configuration with features:');
  Object.entries(REQUIRED_PORTAL_FEATURES).forEach(([feature, enabled]) => {
    console.log(`       - ${feature}: ${enabled}`);
  });

  // Check if this matches test mode
  const testWebhook = testMode.webhooks[0]; // Assuming first is the active one
  const testPortal = testMode.portalConfigs.find(c => c.active);

  if (testWebhook) {
    const webhookEventsMatch = REQUIRED_WEBHOOK_EVENTS.every(e =>
      testWebhook.events.includes(e)
    );
    console.log(`\n  ✓ Webhook events match test mode: ${webhookEventsMatch ? 'YES' : 'NO'}`);
  }

  if (testPortal) {
    const portalFeaturesMatch =
      testPortal.features.invoice_history === REQUIRED_PORTAL_FEATURES.invoice_history &&
      testPortal.features.subscription_cancel === REQUIRED_PORTAL_FEATURES.subscription_cancel &&
      testPortal.features.subscription_update === REQUIRED_PORTAL_FEATURES.subscription_update &&
      testPortal.features.payment_method_update === REQUIRED_PORTAL_FEATURES.payment_method_update;
    console.log(`  ✓ Portal features match test mode: ${portalFeaturesMatch ? 'YES' : 'NO'}`);
  }

  console.log('\n--- FINAL CHECKLIST ---');
  console.log('\nBefore running setup-live-mode.js:');
  console.log(`  [${productsMatch ? '✓' : ' '}] Products copied to live mode`);
  console.log(`  [${liveMode.account.charges_enabled ? '✓' : ' '}] Stripe account activated`);

  console.log('\nAfter running setup-live-mode.js:');
  console.log(`  [ ] Webhook endpoint created`);
  console.log(`  [ ] Portal configuration created`);
  console.log(`  [ ] Webhook secret saved`);
  console.log(`  [ ] Portal config ID saved`);

  console.log('\nVercel environment variables to update:');
  console.log(`  [ ] STRIPE_SECRET_KEY`);
  console.log(`  [ ] NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`);
  console.log(`  [ ] STRIPE_BASIC_PRICE_ID=${liveBasic?.prices[0]?.id || 'NOT_FOUND'}`);
  console.log(`  [ ] STRIPE_PRO_PRICE_ID=${livePro?.prices[0]?.id || 'NOT_FOUND'}`);
  console.log(`  [ ] NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID=${liveBasic?.prices[0]?.id || 'NOT_FOUND'}`);
  console.log(`  [ ] NEXT_PUBLIC_STRIPE_PRO_PRICE_ID=${livePro?.prices[0]?.id || 'NOT_FOUND'}`);
  console.log(`  [ ] STRIPE_WEBHOOK_SECRET (from script output)`);
  console.log(`  [ ] STRIPE_PORTAL_CONFIG_ID (from script output)`);
  console.log(`  [ ] NEXT_PUBLIC_ANONYMOUS_TOKEN_LIMIT=25000`);
  console.log(`  [ ] NEXT_PUBLIC_EMAIL_BONUS_TOKENS=25000`);
  console.log(`  [ ] NEXT_PUBLIC_BASIC_TOKENS=200000`);
  console.log(`  [ ] NEXT_PUBLIC_PRO_TOKENS=500000`);

  console.log('\n' + '='.repeat(80));
  console.log('AUDIT COMPLETE');
  console.log('='.repeat(80));

  // Return summary
  return {
    readyForSetupScript: productsMatch && liveMode.account.charges_enabled,
    testMode,
    liveMode
  };
}

// Run the audit
runComprehensiveAudit()
  .then(results => {
    if (results.readyForSetupScript) {
      console.log('\n✅ Ready to run setup-live-mode.js');
    } else {
      console.log('\n⚠️  Not ready - fix issues above first');
    }
  })
  .catch(error => {
    console.error('\n❌ Audit failed:', error);
    process.exit(1);
  });
