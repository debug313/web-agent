/**
 * Comprehensive Webhook Diagnostics
 * Investigates webhook configuration and delivery issues
 * Uses native https module to avoid dependencies
 */

const https = require('https');

// Use test mode keys from .env.local for investigation
const TEST_SECRET = 'sk_test_REDACTED';
const LIVE_SECRET = 'sk_live_REDACTED';

// Use live mode since that's where the issue occurred
const STRIPE_KEY = LIVE_SECRET;
const MODE = STRIPE_KEY.startsWith('sk_live') ? 'LIVE' : 'TEST';

function stripeRequest(path, method = 'GET', body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.stripe.com',
      path: path,
      method: method,
      headers: {
        'Authorization': `Bearer ${STRIPE_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    };

    if (body && method === 'POST') {
      options.headers['Content-Length'] = Buffer.byteLength(body);
    }

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (res.statusCode >= 400) {
            reject(new Error(`Stripe API error (${res.statusCode}): ${parsed.error?.message || 'Unknown error'}`));
          } else {
            resolve(parsed);
          }
        } catch (e) {
          reject(new Error(`Failed to parse response: ${e.message}`));
        }
      });
    });

    req.on('error', reject);

    if (body && method === 'POST') {
      req.write(body);
    }

    req.end();
  });
}

async function diagnose() {
  console.log('='.repeat(70));
  console.log(`STRIPE WEBHOOK DIAGNOSTIC REPORT - ${MODE} MODE`);
  console.log('Generated:', new Date().toISOString());
  console.log('='.repeat(70));
  console.log();

  try {
    // ========================================
    // 1. CHECK WEBHOOK ENDPOINTS
    // ========================================
    console.log('1. WEBHOOK ENDPOINTS CONFIGURATION');
    console.log('-'.repeat(70));

    const endpoints = await stripeRequest('/v1/webhook_endpoints?limit=10');
    console.log(`Found ${endpoints.data.length} webhook endpoint(s)\n`);

    if (endpoints.data.length === 0) {
      console.log('❌ ERROR: No webhook endpoints configured!');
      console.log('This is critical - webhooks cannot be delivered without an endpoint.\n');
    } else {
      const productionEndpoint = endpoints.data.find(ep =>
        ep.url.includes('agentalex.ai')
      );

      endpoints.data.forEach((ep, i) => {
        const isProd = ep.url.includes('agentalex.ai');
        console.log(`${isProd ? '>>> ' : '    '}Endpoint ${i + 1} ${isProd ? '(PRODUCTION)' : ''}:`);
        console.log(`    URL: ${ep.url}`);
        console.log(`    Status: ${ep.status}`);
        console.log(`    API Version: ${ep.api_version || 'default'}`);
        console.log(`    Created: ${new Date(ep.created * 1000).toISOString()}`);
        console.log(`    Enabled Events (${ep.enabled_events.length}):`);

        // Check for required events
        const requiredEvents = [
          'checkout.session.completed',
          'customer.subscription.created',
          'customer.subscription.updated',
          'customer.subscription.deleted',
          'invoice.payment_succeeded',
          'invoice.payment_failed'
        ];

        requiredEvents.forEach(evt => {
          const has = ep.enabled_events.includes(evt);
          console.log(`      ${has ? '✅' : '❌'} ${evt}`);
        });
        console.log();
      });

      // Check for duplicate URLs
      const urls = endpoints.data.map(ep => ep.url);
      const duplicateUrls = urls.filter((url, idx) => urls.indexOf(url) !== idx);
      if (duplicateUrls.length > 0) {
        console.log('⚠️  WARNING: Duplicate webhook endpoints detected!');
        const unique = [...new Set(duplicateUrls)];
        unique.forEach(url => {
          const count = urls.filter(u => u === url).length;
          console.log(`    ${url} (${count} times)`);
        });
        console.log('This can cause race conditions and missed webhooks.\n');
      }

      // Check if customer.subscription.created is missing
      if (productionEndpoint && !productionEndpoint.enabled_events.includes('customer.subscription.created')) {
        console.log('❌ CRITICAL: Production endpoint missing customer.subscription.created event!');
        console.log('This event is crucial for initial subscription setup.\n');
      }
    }

    // ========================================
    // 2. CHECK RECENT EVENTS
    // ========================================
    console.log('\n2. RECENT SUBSCRIPTION EVENTS');
    console.log('-'.repeat(70));

    // Fetch multiple event types
    const eventTypes = [
      'checkout.session.completed',
      'customer.subscription.created',
      'customer.subscription.updated',
      'invoice.payment_succeeded'
    ];

    let allEvents = [];
    for (const eventType of eventTypes) {
      try {
        const result = await stripeRequest(`/v1/events?limit=10&type=${eventType}`);
        allEvents = allEvents.concat(result.data || []);
      } catch (err) {
        console.log(`⚠️  Could not fetch ${eventType} events:`, err.message);
      }
    }

    // Sort by most recent
    allEvents.sort((a, b) => b.created - a.created);
    console.log(`Found ${allEvents.length} total subscription events\n`);

    if (allEvents.length > 0) {
      console.log('Most Recent 10 Events:\n');
      allEvents.slice(0, 10).forEach((event, i) => {
        const obj = event.data.object;
        const customerEmail = obj.customer_email || obj.email || 'N/A';
        const customerId = obj.customer || 'N/A';

        console.log(`${i + 1}. ${event.type}`);
        console.log(`   Event ID: ${event.id}`);
        console.log(`   Created: ${new Date(event.created * 1000).toISOString()}`);
        console.log(`   Customer: ${customerId}`);
        console.log(`   Email: ${customerEmail}`);

        // Check webhook delivery
        if (event.request) {
          console.log(`   Webhook Delivered: ✅ Yes`);
          if (event.request.idempotency_key) {
            console.log(`   Idempotency Key: ${event.request.idempotency_key}`);
          }
        } else {
          console.log(`   Webhook Delivered: ❌ NO - Event not delivered to any endpoint!`);
        }

        // Event-specific details
        if (event.type === 'checkout.session.completed') {
          console.log(`   Subscription ID: ${obj.subscription || 'N/A'}`);
          console.log(`   Payment Status: ${obj.payment_status}`);
        }
        if (event.type === 'customer.subscription.created') {
          console.log(`   Subscription ID: ${obj.id}`);
          console.log(`   Status: ${obj.status}`);
          console.log(`   Price ID: ${obj.items?.data[0]?.price?.id || 'N/A'}`);
        }

        console.log();
      });
    }

    // ========================================
    // 3. CHECK SPECIFIC CUSTOMER
    // ========================================
    console.log('\n3. SPECIFIC CUSTOMER CHECK (chancewoodle@gmail.com)');
    console.log('-'.repeat(70));

    // Look for events related to this customer
    const customerEvents = allEvents.filter(event => {
      const obj = event.data.object;
      return obj.customer === 'cus_TBwfPpXDvTRtRw' ||
             obj.customer_email === 'chancewoodle@gmail.com';
    });

    if (customerEvents.length > 0) {
      console.log(`Found ${customerEvents.length} event(s) for this customer:\n`);

      customerEvents.forEach((event, i) => {
        console.log(`${i + 1}. ${event.type} - ${new Date(event.created * 1000).toISOString()}`);
        console.log(`   Event ID: ${event.id}`);
        console.log(`   Delivered: ${event.request ? '✅ Yes' : '❌ No'}`);

        if (!event.request) {
          console.log(`   ⚠️  This event was NEVER delivered to any webhook endpoint!`);
        }
        console.log();
      });

      // Check if subscription was created
      const subCreated = customerEvents.find(e => e.type === 'customer.subscription.created');
      const checkoutCompleted = customerEvents.find(e => e.type === 'checkout.session.completed');

      if (checkoutCompleted && !checkoutCompleted.request) {
        console.log('❌ PROBLEM IDENTIFIED: checkout.session.completed event was NOT delivered!');
        console.log('   This means the database was never updated with subscription info.\n');
      }

      if (subCreated && !subCreated.request) {
        console.log('❌ PROBLEM: customer.subscription.created event was NOT delivered!');
        console.log('   This is a backup event that should also trigger database updates.\n');
      }
    } else {
      console.log('No events found for chancewoodle@gmail.com');
      console.log('This might indicate the subscription was in test mode or a different account.\n');
    }

    // ========================================
    // 4. SUMMARY & RECOMMENDATIONS
    // ========================================
    console.log('\n4. SUMMARY & RECOMMENDATIONS');
    console.log('-'.repeat(70));

    const issues = [];
    const warnings = [];

    // Check for no endpoints
    if (endpoints.data.length === 0) {
      issues.push('No webhook endpoints configured');
    }

    // Check for missing events
    const prodEndpoint = endpoints.data.find(ep => ep.url.includes('agentalex.ai'));
    if (prodEndpoint && !prodEndpoint.enabled_events.includes('customer.subscription.created')) {
      issues.push('Production endpoint missing customer.subscription.created event');
    }

    // Check for duplicates
    const urls = endpoints.data.map(ep => ep.url);
    const hasDuplicates = urls.some((url, idx) => urls.indexOf(url) !== idx);
    if (hasDuplicates) {
      warnings.push('Duplicate webhook endpoints detected');
    }

    // Check for undelivered events
    const undeliveredEvents = allEvents.filter(e => !e.request).length;
    if (undeliveredEvents > 0) {
      issues.push(`${undeliveredEvents} events were not delivered to any webhook`);
    }

    if (issues.length > 0) {
      console.log('\n❌ CRITICAL ISSUES FOUND:');
      issues.forEach((issue, i) => console.log(`   ${i + 1}. ${issue}`));
    }

    if (warnings.length > 0) {
      console.log('\n⚠️  WARNINGS:');
      warnings.forEach((warning, i) => console.log(`   ${i + 1}. ${warning}`));
    }

    if (issues.length === 0 && warnings.length === 0) {
      console.log('\n✅ Configuration appears healthy!');
      console.log('If webhooks are still not working, check:');
      console.log('  - Vercel deployment logs for errors');
      console.log('  - STRIPE_WEBHOOK_SECRET environment variable');
      console.log('  - Webhook endpoint URL is accessible (not behind firewall)');
    } else {
      console.log('\n📋 RECOMMENDED ACTIONS:');
      console.log('1. Add customer.subscription.created to enabled events');
      console.log('2. Remove duplicate webhook endpoints if present');
      console.log('3. Verify webhook secret in Vercel production matches Stripe');
      console.log('4. Test webhook endpoint manually: curl -X POST https://agentalex.ai/api/stripe/webhook');
      console.log('5. Check Vercel function logs for webhook attempts and errors');
    }

  } catch (error) {
    console.error('\n❌ DIAGNOSTIC ERROR:', error.message);
    if (error.stack) {
      console.error('\nStack trace:', error.stack);
    }
  }

  console.log('\n' + '='.repeat(70));
  console.log('End of diagnostic report');
  console.log('='.repeat(70));
}

// Run diagnostics
diagnose().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
