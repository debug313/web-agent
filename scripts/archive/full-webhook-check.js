const https = require('https');

const STRIPE_KEY = 'sk_live_REDACTED';

function stripeRequest(path) {
  return new Promise((resolve, reject) => {
    https.request({
      hostname: 'api.stripe.com',
      path: path,
      method: 'GET',
      headers: { 'Authorization': 'Bearer ' + STRIPE_KEY }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject).end();
  });
}

(async () => {
  console.log('FULL WEBHOOK DIAGNOSTIC:');
  console.log('='.repeat(80));
  console.log('');

  // 1. Check webhook endpoints
  console.log('1. WEBHOOK ENDPOINTS:');
  console.log('-'.repeat(80));
  const endpoints = await stripeRequest('/v1/webhook_endpoints?limit=20');

  const liveEndpoints = endpoints.data.filter(ep => ep.livemode);
  console.log('Total live mode endpoints:', liveEndpoints.length);
  console.log('');

  liveEndpoints.forEach((ep, i) => {
    console.log('Endpoint', (i+1) + ':');
    console.log('  URL:', ep.url);
    console.log('  ID:', ep.id);
    console.log('  Status:', ep.status);
    console.log('  Created:', new Date(ep.created * 1000).toISOString());
    console.log('  Events enabled:', ep.enabled_events.length);
    console.log('');
  });

  const agentalex = liveEndpoints.find(ep => ep.url.includes('agentalex.ai'));

  if (!agentalex) {
    console.log('X NO agentalex.ai endpoint found!');
    console.log('');
    return;
  }

  console.log('Active agentalex.ai endpoint:');
  console.log('  ID:', agentalex.id);
  console.log('  Status:', agentalex.status);
  console.log('');
  console.log('  Enabled events:');
  agentalex.enabled_events.forEach(evt => console.log('    -', evt));
  console.log('');

  // Check for required events
  const required = ['checkout.session.completed', 'invoice.payment_succeeded'];
  const missing = required.filter(evt => !agentalex.enabled_events.includes(evt));

  if (missing.length > 0) {
    console.log('X MISSING REQUIRED EVENTS:');
    missing.forEach(evt => console.log('  -', evt));
    console.log('');
    console.log('Add these events in Stripe Dashboard!');
    console.log('');
  } else {
    console.log('✓ All required events are enabled');
    console.log('');
  }

  // 2. Check recent events
  console.log('2. RECENT LIVE MODE EVENTS:');
  console.log('-'.repeat(80));
  const recentEvents = await stripeRequest('/v1/events?limit=10');

  const liveEvents = recentEvents.data.filter(e => e.livemode);
  console.log('Live mode events found:', liveEvents.length);
  console.log('');

  if (liveEvents.length > 0) {
    console.log('Most recent live events:');
    liveEvents.slice(0, 5).forEach(evt => {
      const date = new Date(evt.created * 1000);
      console.log('  -', evt.type);
      console.log('    ID:', evt.id);
      console.log('    Date:', date.toISOString());
      console.log('');
    });
  } else {
    console.log('No recent live mode events found.');
    console.log('This might mean no activity in live mode recently.');
    console.log('');
  }

  // 3. Check the specific event
  console.log('3. CHECKING ORIGINAL EVENT:');
  console.log('-'.repeat(80));
  try {
    const evt = await stripeRequest('/v1/events/evt_1SFYm8HXTjPUMyJT0lcFlU6B');
    console.log('✓ Event exists');
    console.log('  ID:', evt.id);
    console.log('  Type:', evt.type);
    console.log('  Created:', new Date(evt.created * 1000).toISOString());
    console.log('  Livemode:', evt.livemode);
    console.log('');

    if (evt.request) {
      console.log('  Request info:');
      console.log('    ID:', evt.request.id || 'null');
      console.log('    Idempotency:', evt.request.idempotency_key || 'null');
    }
    console.log('');
  } catch (e) {
    console.log('X Event not found');
    console.log('');
  }

  // 4. Summary
  console.log('4. WHERE TO CHECK IN STRIPE DASHBOARD:');
  console.log('-'.repeat(80));
  console.log('');
  console.log('Step 1: Verify you are in LIVE mode');
  console.log('  - Top right corner should show "Viewing live data"');
  console.log('  - Toggle should be switched to LIVE (not TEST)');
  console.log('');
  console.log('Step 2: Go to webhook logs');
  console.log('  - Developers > Webhooks');
  console.log('  - Click on: https://agentalex.ai/api/stripe/webhook');
  console.log('  - Click "Logs" or "Attempts" tab');
  console.log('');
  console.log('Step 3: What to look for');
  console.log('  - Any entries from TODAY (Oct 7, 2025)?');
  console.log('  - What are the most recent entries?');
  console.log('  - If empty: Try scrolling or refreshing');
  console.log('');
  console.log('Step 4: Try resending webhook');
  console.log('  - Go to: Developers > Events');
  console.log('  - Find: evt_1SFYm8HXTjPUMyJT0lcFlU6B');
  console.log('  - Click "Resend webhook"');
  console.log('  - Go back to webhook Logs tab');
  console.log('  - Refresh page - new entry should appear');
  console.log('');
  console.log('If STILL nothing appears:');
  console.log('  - Screenshot the webhook logs page and share it');
  console.log('  - Or describe exactly what you see');
})();
