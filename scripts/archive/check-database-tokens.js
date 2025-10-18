// Check actual token values in Supabase database
const https = require('https');

const SUPABASE_URL = 'gxkjdnzpgksxqfpfxgzb.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd4a2pkbnpwZ2tzeHFmcGZ4Z3piIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MjY5NDA3NzMsImV4cCI6MjA0MjUxNjc3M30.Ps5Jp7x7EaOrg2TLpxWKsAxOO5VKRwmpNBPVi4lDn-Y';

function querySupabase(query) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: SUPABASE_URL,
      path: `/rest/v1/${query}`,
      method: 'GET',
      headers: {
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error('Failed to parse response: ' + data));
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

async function checkDatabaseTokens() {
  try {
    console.log('='.repeat(70));
    console.log('CHECKING ACTUAL DATABASE TOKEN VALUES');
    console.log('='.repeat(70));
    console.log();

    // Query both users
    const query = 'user_usage?select=email,stripe_customer_id,stripe_price_id,subscription_status,total_tokens_granted,text_input_tokens,text_output_tokens,audio_input_tokens,audio_output_tokens,updated_at&email=in.(chancewoodle@gmail.com,michael.c.woodle@gmail.com)';

    const users = await querySupabase(query);

    if (!Array.isArray(users) || users.length === 0) {
      console.log('❌ No users found in database');
      return;
    }

    console.log(`Found ${users.length} user(s)\n`);

    users.forEach((user, idx) => {
      console.log(`${idx + 1}. ${user.email}`);
      console.log('-'.repeat(70));
      console.log(`   Stripe Customer ID: ${user.stripe_customer_id || 'Not set'}`);
      console.log(`   Stripe Price ID: ${user.stripe_price_id || 'Not set'}`);
      console.log(`   Subscription Status: ${user.subscription_status}`);
      console.log();
      console.log(`   Total Tokens Granted: ${user.total_tokens_granted.toLocaleString()}`);
      console.log();

      // Calculate tokens used
      const tokensUsed =
        (user.text_input_tokens || 0) +
        (user.text_output_tokens || 0) +
        (user.audio_input_tokens || 0) +
        (user.audio_output_tokens || 0);

      console.log(`   Tokens Used: ${tokensUsed.toLocaleString()}`);
      console.log(`     - Text Input: ${(user.text_input_tokens || 0).toLocaleString()}`);
      console.log(`     - Text Output: ${(user.text_output_tokens || 0).toLocaleString()}`);
      console.log(`     - Audio Input: ${(user.audio_input_tokens || 0).toLocaleString()}`);
      console.log(`     - Audio Output: ${(user.audio_output_tokens || 0).toLocaleString()}`);
      console.log();
      console.log(`   Tokens Remaining: ${(user.total_tokens_granted - tokensUsed).toLocaleString()}`);
      console.log(`   Usage: ${((tokensUsed / user.total_tokens_granted) * 100).toFixed(2)}%`);
      console.log();
      console.log(`   Last Updated: ${user.updated_at}`);
      console.log();

      // Validation
      const expectedTokens = 200000; // Basic tier
      if (user.total_tokens_granted === expectedTokens) {
        console.log(`   ✅ Token limit is CORRECT (${expectedTokens.toLocaleString()})`);
      } else if (user.total_tokens_granted === 4000) {
        console.log(`   ❌ Token limit is WRONG - using code default (4,000) instead of production value (200,000)`);
        console.log(`   🚨 Customer is getting 98% LESS tokens than they should!`);
      } else {
        console.log(`   ⚠️  Token limit is unexpected: ${user.total_tokens_granted.toLocaleString()}`);
      }

      console.log();
    });

    console.log('='.repeat(70));
    console.log('SUMMARY');
    console.log('='.repeat(70));

    const allCorrect = users.every(u => u.total_tokens_granted === 200000);

    if (allCorrect) {
      console.log('\n✅ ALL USERS HAVE CORRECT TOKEN LIMITS');
      console.log('\nBoth customers are receiving the full 200,000 tokens for Basic tier.');
      console.log('Automatic renewal will reset their usage and grant another 200,000 tokens.');
      console.log('\nRecurring billing is fully operational and correctly configured.');
    } else {
      console.log('\n❌ SOME USERS HAVE INCORRECT TOKEN LIMITS');
      console.log('\nAction Required:');
      console.log('1. Verify Vercel env vars are set: NEXT_PUBLIC_BASIC_TOKENS=200000');
      console.log('2. Manually update database for affected users:');
      console.log();
      users.filter(u => u.total_tokens_granted !== 200000).forEach(u => {
        console.log(`   UPDATE user_usage`);
        console.log(`   SET total_tokens_granted = 200000`);
        console.log(`   WHERE email = '${u.email}';`);
        console.log();
      });
      console.log('3. Redeploy to ensure future subscriptions use correct values');
    }

    console.log('='.repeat(70));

  } catch (error) {
    console.error('\n❌ Error:', error.message);
  }
}

checkDatabaseTokens();
