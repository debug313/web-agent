const https = require('https');

const VERCEL_TOKEN = process.env.VERCEL_TOKEN;
const PROJECT_ID = process.env.VERCEL_PROJECT_ID;

if (!VERCEL_TOKEN || !PROJECT_ID) {
  console.error('Missing VERCEL_TOKEN or VERCEL_PROJECT_ID');
  process.exit(1);
}

function vercelRequest(path) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.vercel.com',
      path: path,
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${VERCEL_TOKEN}`,
        'Content-Type': 'application/json'
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (res.statusCode >= 400) {
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
        } else {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(new Error(`Parse error: ${e.message}`));
          }
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

(async () => {
  try {
    console.log('VERCEL PRODUCTION ENVIRONMENT VARIABLES');
    console.log('='.repeat(80));
    console.log(`Project ID: ${PROJECT_ID}`);
    console.log('');

    // Get environment variables
    const data = await vercelRequest(`/v9/projects/${PROJECT_ID}/env`);

    if (!data.envs) {
      console.log('No environment variables found or unexpected response format');
      console.log(JSON.stringify(data, null, 2));
      return;
    }

    // Filter for production environment
    const prodEnvs = data.envs.filter(env => {
      return env.target && env.target.includes('production');
    });

    console.log(`Total environment variables: ${data.envs.length}`);
    console.log(`Production environment variables: ${prodEnvs.length}`);
    console.log('');

    // Group by Stripe-related and others
    const stripeVars = prodEnvs.filter(e => e.key.includes('STRIPE'));
    const supabaseVars = prodEnvs.filter(e => e.key.includes('SUPABASE'));
    const otherVars = prodEnvs.filter(e => !e.key.includes('STRIPE') && !e.key.includes('SUPABASE'));

    // Display Stripe variables
    console.log('STRIPE-RELATED VARIABLES:');
    console.log('-'.repeat(80));

    if (stripeVars.length === 0) {
      console.log('  NO STRIPE VARIABLES FOUND IN PRODUCTION!');
      console.log('  This is likely the root cause of the issue.');
    } else {
      stripeVars.forEach(env => {
        console.log(`\n${env.key}`);
        console.log(`  Target: ${env.target.join(', ')}`);
        console.log(`  Type: ${env.type}`);

        if (env.value) {
          const val = env.value;
          // Show partial values for secrets
          if (env.key.includes('SECRET') || env.key.includes('WEBHOOK')) {
            console.log(`  Value: ${val.substring(0, 15)}...${val.substring(val.length - 8)}`);
          } else if (env.key.includes('PRICE_ID')) {
            // Show full price IDs - we need to verify these
            console.log(`  Value: ${val}`);
          } else if (env.key.includes('KEY')) {
            console.log(`  Value: ${val.substring(0, 20)}...${val.substring(val.length - 6)}`);
          } else {
            console.log(`  Value: ${val}`);
          }
        } else {
          console.log(`  Value: [encrypted/hidden]`);
        }
      });
    }

    // Display Supabase variables
    console.log('\n\nSUPABASE-RELATED VARIABLES:');
    console.log('-'.repeat(80));
    supabaseVars.forEach(env => {
      console.log(`  - ${env.key}`);
    });

    // Display other variables
    console.log('\n\nOTHER VARIABLES:');
    console.log('-'.repeat(80));
    otherVars.slice(0, 10).forEach(env => {
      console.log(`  - ${env.key}`);
    });

    // Analysis
    console.log('\n\nANALYSIS:');
    console.log('='.repeat(80));

    const requiredStripeVars = [
      'STRIPE_WEBHOOK_SECRET',
      'STRIPE_SECRET_KEY',
      'STRIPE_BASIC_PRICE_ID',
      'STRIPE_PRO_PRICE_ID',
      'NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID',
      'NEXT_PUBLIC_STRIPE_PRO_PRICE_ID'
    ];

    const missingVars = [];
    const presentVars = [];

    requiredStripeVars.forEach(varName => {
      const found = stripeVars.find(v => v.key === varName);
      if (found) {
        presentVars.push(varName);
      } else {
        missingVars.push(varName);
      }
    });

    if (missingVars.length > 0) {
      console.log('\nMISSING CRITICAL VARIABLES:');
      missingVars.forEach(v => console.log(`  X ${v}`));
      console.log('\nThis is the root cause! These variables are required for webhook processing.');
    }

    if (presentVars.length > 0) {
      console.log('\nPRESENT VARIABLES:');
      presentVars.forEach(v => console.log(`  ✓ ${v}`));
    }

    // Check for price ID values
    const basicPriceId = stripeVars.find(v => v.key === 'STRIPE_BASIC_PRICE_ID');
    const proPriceId = stripeVars.find(v => v.key === 'STRIPE_PRO_PRICE_ID');

    console.log('\n\nPRICE ID VERIFICATION:');
    console.log('-'.repeat(80));
    console.log('Expected LIVE mode price IDs:');
    console.log('  STRIPE_BASIC_PRICE_ID: price_1SFJpjHXTjPUMyJTtF5jnxvq');
    console.log('  STRIPE_PRO_PRICE_ID: price_1SFJpcHXTjPUMyJTgaKmjVax');
    console.log('');
    console.log('Actual values in Vercel production:');
    console.log(`  STRIPE_BASIC_PRICE_ID: ${basicPriceId ? basicPriceId.value || '[encrypted]' : '[NOT SET]'}`);
    console.log(`  STRIPE_PRO_PRICE_ID: ${proPriceId ? proPriceId.value || '[encrypted]' : '[NOT SET]'}`);

    if (basicPriceId && basicPriceId.value) {
      if (basicPriceId.value === 'price_1SFJpjHXTjPUMyJTtF5jnxvq') {
        console.log('\n  ✓ STRIPE_BASIC_PRICE_ID is CORRECT (live mode)');
      } else if (basicPriceId.value.startsWith('price_1SBl')) {
        console.log('\n  X STRIPE_BASIC_PRICE_ID is TEST MODE! (should be live mode)');
      } else {
        console.log('\n  ? STRIPE_BASIC_PRICE_ID has unexpected value');
      }
    }

    if (proPriceId && proPriceId.value) {
      if (proPriceId.value === 'price_1SFJpcHXTjPUMyJTgaKmjVax') {
        console.log('  ✓ STRIPE_PRO_PRICE_ID is CORRECT (live mode)');
      } else if (proPriceId.value.startsWith('price_1SBl')) {
        console.log('  X STRIPE_PRO_PRICE_ID is TEST MODE! (should be live mode)');
      } else {
        console.log('  ? STRIPE_PRO_PRICE_ID has unexpected value');
      }
    }

  } catch (error) {
    console.error('\nERROR:', error.message);

    if (error.message.includes('401') || error.message.includes('403')) {
      console.error('\nAuthentication failed. The VERCEL_TOKEN may not have permission to read env vars.');
    }
  }
})();
