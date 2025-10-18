const https = require('https');

const SUPABASE_URL = 'sscuixijsmjdarkpcxux.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'SUPABASE_SERVICE_ROLE_REDACTED';

function supabaseRequest(table, query) {
  return new Promise((resolve, reject) => {
    const path = `/rest/v1/${table}?${query}`;

    const options = {
      hostname: SUPABASE_URL,
      path: path,
      method: 'GET',
      headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error(`Parse error: ${data.substring(0, 200)}`));
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

(async () => {
  try {
    console.log('DATABASE STATE ANALYSIS');
    console.log('='.repeat(80));
    console.log('');

    const userId = 'e9612794-5fb3-458d-9f5d-8cc05d26986c';
    const email = 'chancewoodle@gmail.com';

    console.log(`Checking user_usage table for:`);
    console.log(`  user_id: ${userId}`);
    console.log(`  email: ${email}`);
    console.log('');

    // Try to fetch user by user_id
    const query = `user_id=eq.${userId}&select=*`;
    const users = await supabaseRequest('user_usage', query);

    console.log('Query Result:');
    console.log('-'.repeat(80));

    if (!Array.isArray(users)) {
      console.log('Unexpected response format:', users);
      return;
    }

    if (users.length === 0) {
      console.log('❌ USER NOT FOUND IN DATABASE');
      console.log('');
      console.log('ROOT CAUSE IDENTIFIED:');
      console.log('The webhook handler uses UPDATE query, which requires the user to exist.');
      console.log('Since the user does not exist, UPDATE affects 0 rows and returns "success"');
      console.log('without actually inserting any data.');
      console.log('');
      console.log('SOLUTION:');
      console.log('1. Change webhook handler to use UPSERT instead of UPDATE');
      console.log('2. Or ensure user is created in user_usage table during signup');
      console.log('3. For immediate fix: Manually insert user into user_usage table');
      console.log('');
      console.log('Manual fix SQL:');
      console.log(`
INSERT INTO user_usage (
  user_id,
  email,
  stripe_customer_id,
  stripe_price_id,
  subscription_status,
  total_tokens_granted,
  text_input_tokens,
  text_output_tokens,
  audio_input_tokens,
  audio_output_tokens,
  text_input_cached_tokens,
  audio_input_cached_tokens,
  created_at,
  updated_at
) VALUES (
  '${userId}',
  '${email}',
  'cus_TBwfPpXDvTRtRw',
  'price_1SFJpjHXTjPUMyJTtF5jnxvq',
  'active',
  200000,
  0, 0, 0, 0, 0, 0,
  NOW(),
  NOW()
);
      `);

    } else {
      console.log('✓ USER FOUND IN DATABASE');
      console.log('');

      const user = users[0];

      console.log('Current Database State:');
      console.log(`  user_id: ${user.user_id}`);
      console.log(`  email: ${user.email}`);
      console.log(`  stripe_customer_id: ${user.stripe_customer_id || '[NULL]'}`);
      console.log(`  stripe_price_id: ${user.stripe_price_id || '[NULL]'}`);
      console.log(`  subscription_status: ${user.subscription_status || '[NULL]'}`);
      console.log(`  total_tokens_granted: ${user.total_tokens_granted}`);
      console.log(`  created_at: ${user.created_at}`);
      console.log(`  updated_at: ${user.updated_at}`);
      console.log('');

      // Check if values are what we expect after webhook
      const expectedCustomerId = 'cus_TBwfPpXDvTRtRw';
      const expectedPriceId = 'price_1SFJpjHXTjPUMyJTtF5jnxvq';
      const expectedTokens = 200000;

      console.log('Expected Values After Webhook:');
      console.log(`  stripe_customer_id: ${expectedCustomerId}`);
      console.log(`  stripe_price_id: ${expectedPriceId}`);
      console.log(`  subscription_status: active`);
      console.log(`  total_tokens_granted: ${expectedTokens}`);
      console.log('');

      console.log('Comparison:');
      console.log('-'.repeat(80));

      if (user.stripe_customer_id !== expectedCustomerId) {
        console.log(`❌ stripe_customer_id MISMATCH`);
        console.log(`   Expected: ${expectedCustomerId}`);
        console.log(`   Actual: ${user.stripe_customer_id || '[NULL]'}`);
      } else {
        console.log(`✓ stripe_customer_id is correct`);
      }

      if (user.stripe_price_id !== expectedPriceId) {
        console.log(`❌ stripe_price_id MISMATCH`);
        console.log(`   Expected: ${expectedPriceId}`);
        console.log(`   Actual: ${user.stripe_price_id || '[NULL]'}`);
      } else {
        console.log(`✓ stripe_price_id is correct`);
      }

      if (user.subscription_status !== 'active') {
        console.log(`❌ subscription_status MISMATCH`);
        console.log(`   Expected: active`);
        console.log(`   Actual: ${user.subscription_status || '[NULL]'}`);
      } else {
        console.log(`✓ subscription_status is correct`);
      }

      if (user.total_tokens_granted !== expectedTokens) {
        console.log(`❌ total_tokens_granted MISMATCH`);
        console.log(`   Expected: ${expectedTokens}`);
        console.log(`   Actual: ${user.total_tokens_granted}`);
      } else {
        console.log(`✓ total_tokens_granted is correct`);
      }

      console.log('');

      // Check if updated_at is recent
      const updatedAt = new Date(user.updated_at);
      const webhookTime = new Date('2025-10-07T11:09:47Z');
      const timeDiff = Math.abs(updatedAt - webhookTime);
      const minutesDiff = timeDiff / 1000 / 60;

      console.log('Timing Analysis:');
      console.log(`  Webhook time: ${webhookTime.toISOString()}`);
      console.log(`  Last updated: ${updatedAt.toISOString()}`);
      console.log(`  Time difference: ${minutesDiff.toFixed(2)} minutes`);

      if (minutesDiff < 5) {
        console.log(`  ✓ Updated within 5 minutes of webhook (likely related)`);
      } else {
        console.log(`  ❌ NOT updated recently (webhook may not have processed)`);
      }
    }

  } catch (error) {
    console.error('\nERROR:', error.message);
    console.log('\nNote: If you see "Parse error" or HTML response, this might be:');
    console.log('  1. Corporate network blocking Supabase API');
    console.log('  2. RLS policy preventing access');
    console.log('  3. Wrong API endpoint or credentials');
    console.log('\nIn this case, check database manually in Supabase Dashboard.');
  }
})();
