const https = require('https');

const VERCEL_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL29pZGMudmVyY2VsLmNvbS9taWNoYWVscy1wcm9qZWN0cy00ODA1NmIxNSIsInN1YiI6Im93bmVyOm1pY2hhZWxzLXByb2plY3RzLTQ4MDU2YjE1OnByb2plY3Q6d2ViLWFnZW50OmVudmlyb25tZW50OmRldmVsb3BtZW50Iiwic2NvcGUiOiJvd25lcjptaWNoYWVscy1wcm9qZWN0cy00ODA1NmIxNTpwcm9qZWN0OndlYi1hZ2VudDplbnZpcm9ubWVudDpkZXZlbG9wbWVudCIsImF1ZCI6Imh0dHBzOi8vdmVyY2VsLmNvbS9taWNoYWVscy1wcm9qZWN0cy00ODA1NmIxNSIsIm93bmVyIjoibWljaGFlbHMtcHJvamVjdHMtNDgwNTZiMTUiLCJvd25lcl9pZCI6InRlYW1fenRsdVdOUEZtSFFxS2lOaWd2VEdJMHBxIiwicHJvamVjdCI6IndlYi1hZ2VudCIsInByb2plY3RfaWQiOiJwcmpfQk96MFptdXBoOEVITlRKblNVWUhMeHJCNkthUCIsImVudmlyb25tZW50IjoiZGV2ZWxvcG1lbnQiLCJ1c2VyX2lkIjoib2o4QUt5WlIxTUhHcVNpQldDeUQwOHdCIiwibmJmIjoxNzU5NDQzNTkzLCJpYXQiOjE3NTk0NDM1OTMsImV4cCI6MTc1OTQ4Njc5M30.avlZ39AQbHLzKSoXLmid7TYfN4bXqCq1i_bY8yN1zTaoXuebSDW5_FJS8CqOrVQ5vBJVY9Topx6ybhLnJMHr-FXu43YqRJiY3bF8f4qPAR5KHOzgA1akxzpISyBTVWrFb7RfWrd3e86lD_abTjY686UShUUikqK_zafpNIGIIBuvrdxGdNcC35E7t3d5Dpj7GSChzSRYBbFJ5FNCpGzq-flL6_cRjexzPNYjVTDbrPiBRlw8pmBdtKmlhIDbPHUxvJfHBE8Bbx4XzCa8OlzO45vux2WizKAdf-FBZHhPc5VCX8zJx40k6tT9V0DcGQvelR-6sMBeAMF-rY7XJuWqZQ';
const PROJECT_ID = 'prj_BOz0Zmuph8EHNTJnSUYHLxrB6KaP';
const EXPECTED_SECRET = 'whsec_REDACTED';

console.log('=== CHECKING VERCEL PRODUCTION ENV VARS VIA API ===\n');

function makeRequest(path) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.vercel.com',
      path: path,
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${VERCEL_TOKEN}`,
        'Content-Type': 'application/json'
      },
      timeout: 10000
    };

    const req = https.request(options, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            resolve(data);
          }
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    req.end();
  });
}

async function checkEnvVars() {
  try {
    console.log('1. Fetching all environment variables for production...');
    console.log(`   Project ID: ${PROJECT_ID}\n`);

    // Get env vars - using v9 API which should work with the token
    const envVars = await makeRequest(`/v9/projects/${PROJECT_ID}/env?decrypt=true&target=production`);

    if (!envVars || !envVars.envs) {
      console.log('Response:', JSON.stringify(envVars, null, 2));
      console.log('\n❌ Could not fetch environment variables');
      return;
    }

    console.log(`✅ Found ${envVars.envs.length} environment variables\n`);

    // Find STRIPE_WEBHOOK_SECRET
    const webhookSecret = envVars.envs.find(env => env.key === 'STRIPE_WEBHOOK_SECRET');

    if (!webhookSecret) {
      console.log('❌ STRIPE_WEBHOOK_SECRET NOT FOUND in production!');
      console.log('\nThis is the problem - the webhook secret is missing!');
      console.log('\nAll env vars:');
      envVars.envs.forEach(env => {
        console.log(`  - ${env.key} (${env.target})`);
      });
      return;
    }

    console.log('✅ STRIPE_WEBHOOK_SECRET found!\n');
    console.log('─'.repeat(60));

    const actualValue = webhookSecret.value;

    console.log(`\nActual value:   ${actualValue}`);
    console.log(`Expected value: ${EXPECTED_SECRET}`);
    console.log(`\nActual length:   ${actualValue.length} chars`);
    console.log(`Expected length: ${EXPECTED_SECRET.length} chars`);

    // Detailed comparison
    if (actualValue === EXPECTED_SECRET) {
      console.log('\n✅ ✅ ✅ SECRET MATCHES PERFECTLY! ✅ ✅ ✅');
      console.log('\nThis is NOT the problem.');
      console.log('The webhook secret is correct in Vercel production.');
    } else {
      console.log('\n❌ ❌ ❌ SECRET MISMATCH! ❌ ❌ ❌');
      console.log('\n🎯 THIS IS THE PROBLEM!');

      // Check for common issues
      if (actualValue.trim() === EXPECTED_SECRET) {
        console.log('\n⚠️  Issue: Has trailing or leading whitespace');
        console.log(`   Trimmed value would match`);
      } else if (actualValue.replace(/\n/g, '') === EXPECTED_SECRET) {
        console.log('\n⚠️  Issue: Contains newline character(s)');
      } else if (actualValue.replace(/\r/g, '') === EXPECTED_SECRET) {
        console.log('\n⚠️  Issue: Contains carriage return character(s)');
      } else {
        console.log('\n   Completely different values');

        // Character-by-character comparison
        console.log('\n   First difference at position:');
        for (let i = 0; i < Math.max(actualValue.length, EXPECTED_SECRET.length); i++) {
          if (actualValue[i] !== EXPECTED_SECRET[i]) {
            console.log(`   Position ${i}:`);
            console.log(`     Actual:   "${actualValue[i]}" (charCode: ${actualValue.charCodeAt(i) || 'N/A'})`);
            console.log(`     Expected: "${EXPECTED_SECRET[i]}" (charCode: ${EXPECTED_SECRET.charCodeAt(i) || 'N/A'})`);
            break;
          }
        }
      }

      console.log('\n\n🔧 HOW TO FIX:');
      console.log('1. Remove the incorrect value from Vercel');
      console.log('2. Add the correct value using echo -n to avoid newlines');
      console.log('3. Redeploy');
    }

    console.log('\n─'.repeat(60));
    console.log('\nOther Stripe-related env vars in production:');
    envVars.envs
      .filter(env => env.key.includes('STRIPE'))
      .forEach(env => {
        if (env.key === 'STRIPE_SECRET_KEY' || env.key === 'STRIPE_WEBHOOK_SECRET') {
          console.log(`  ${env.key}: ${env.value ? env.value.substring(0, 15) + '...' : 'N/A'}`);
        } else {
          console.log(`  ${env.key}: ${env.value || 'N/A'}`);
        }
      });

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (error.message.includes('401')) {
      console.log('\nToken is invalid or expired');
    } else if (error.message.includes('403')) {
      console.log('\nToken doesn\'t have permission to access project');
    } else if (error.message.includes('404')) {
      console.log('\nProject not found or token scope incorrect');
    }
  }
}

checkEnvVars().then(() => {
  console.log('\n=== END CHECK ===');
}).catch(console.error);
