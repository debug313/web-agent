const stripe = require('stripe')('sk_live_REDACTED');

async function queryLiveMode() {
  console.log('=== LIVE MODE ANALYSIS ===\n');

  // Get products
  console.log('--- PRODUCTS ---');
  const products = await stripe.products.list({ limit: 10 });
  if (products.data.length === 0) {
    console.log('No products found');
  }
  products.data.forEach(p => {
    console.log(`Product: ${p.name} (ID: ${p.id})`);
    console.log(`  Active: ${p.active}`);
    console.log(`  Description: ${p.description || 'N/A'}`);
  });

  // Get prices
  console.log('\n--- PRICES ---');
  const prices = await stripe.prices.list({ limit: 10 });
  if (prices.data.length === 0) {
    console.log('No prices found');
  }
  prices.data.forEach(p => {
    console.log(`Price ID: ${p.id}`);
    console.log(`  Product: ${p.product}`);
    console.log(`  Amount: ${p.unit_amount / 100} ${p.currency.toUpperCase()}`);
    console.log(`  Interval: ${p.recurring?.interval || 'one-time'}`);
    console.log(`  Active: ${p.active}`);
  });

  // Get webhooks
  console.log('\n--- WEBHOOK ENDPOINTS ---');
  const webhooks = await stripe.webhookEndpoints.list({ limit: 10 });
  if (webhooks.data.length === 0) {
    console.log('No webhook endpoints configured');
  }
  webhooks.data.forEach(w => {
    console.log(`Webhook: ${w.url}`);
    console.log(`  ID: ${w.id}`);
    console.log(`  Status: ${w.status}`);
    console.log(`  Events: ${w.enabled_events.join(', ')}`);
  });

  // Get portal configurations
  console.log('\n--- PORTAL CONFIGURATIONS ---');
  const configs = await stripe.billingPortal.configurations.list({ limit: 10 });
  if (configs.data.length === 0) {
    console.log('No portal configurations found');
  }
  configs.data.forEach(c => {
    console.log(`Config ID: ${c.id}`);
    console.log(`  Active: ${c.active}`);
    console.log(`  Return URL: ${c.default_return_url}`);
    console.log(`  Features:`);
    console.log(`    - Invoice history: ${c.features.invoice_history.enabled}`);
    console.log(`    - Cancel subscription: ${c.features.subscription_cancel.enabled}`);
    if (c.features.subscription_cancel.enabled) {
      console.log(`      Mode: ${c.features.subscription_cancel.mode}`);
      console.log(`      Cancellation reason: ${c.features.subscription_cancel.cancellation_reason?.enabled}`);
      if (c.features.subscription_cancel.cancellation_reason?.enabled) {
        console.log(`      Options: ${c.features.subscription_cancel.cancellation_reason.options.join(', ')}`);
      }
    }
    console.log(`    - Update subscription: ${c.features.subscription_update.enabled}`);
    if (c.features.subscription_update.enabled) {
      console.log(`      Allowed updates: ${c.features.subscription_update.default_allowed_updates.join(', ')}`);
      console.log(`      Proration: ${c.features.subscription_update.proration_behavior}`);
    }
    console.log(`    - Update payment method: ${c.features.payment_method_update.enabled}`);
  });

  // Check account status
  console.log('\n--- ACCOUNT STATUS ---');
  const account = await stripe.account.retrieve();
  console.log(`Account ID: ${account.id}`);
  console.log(`Charges enabled: ${account.charges_enabled}`);
  console.log(`Payouts enabled: ${account.payouts_enabled}`);
  console.log(`Country: ${account.country}`);
}

queryLiveMode().catch(e => console.error('Error:', e.message));
