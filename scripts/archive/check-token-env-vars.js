// Check if production has correct token limit environment variables
const https = require('https');

const VERCEL_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL29pZGMudmVyY2VsLmNvbS9taWNoYWVscy1wcm9qZWN0cy00ODA1NmIxNSIsInN1YiI6Im93bmVyOm1pY2hhZWxzLXByb2plY3RzLTQ4MDU2YjE1OnByb2plY3Q6d2ViLWFnZW50OmVudmlyb25tZW50OmRldmVsb3BtZW50Iiwic2NvcGUiOiJvd25lcjptaWNoYWVscy1wcm9qZWN0cy00ODA1NmIxNTpwcm9qZWN0OndlYi1hZ2VudDplbnZpcm9ubWVudDpkZXZlbG9wbWVudCIsImF1ZCI6Imh0dHBzOi8vdmVyY2VsLmNvbS9taWNoYWVscy1wcm9qZWN0cy00ODA1NmIxNSIsIm93bmVyIjoibWljaGFlbHMtcHJvamVjdHMtNDgwNTZiMTUiLCJvd25lcl9pZCI6InRlYW1fenRsdVdOUEZtSFFxS2lOaWd2VEdJMHBxIiwicHJvamVjdCI6IndlYi1hZ2VudCIsInByb2plY3RfaWQiOiJwcmpfQk96MFptdXBoOEVITlRKblNVWUhMeHJCNkthUCIsImVudmlyb25tZW50IjoiZGV2ZWxvcG1lbnQiLCJ1c2VyX2lkIjoib2o4QUt5WlIxTUhHcVNpQldDeUQwOHdCIiwibmJmIjoxNzU5NDQzNTkzLCJpYXQiOjE3NTk0NDM1OTMsImV4cCI6MTc1OTQ4Njc5M30.avlZ39AQbHLzKSoXLmid7TYfN4bXqCq1i_bY8yN1zTaoXuebSDW5_FJS8CqOrVQ5vBJVY9Topx6ybhLnJMHr-FXu43YqRJiY3bF8f4qPAR5KHOzgA1akxzpISyBTVWrFb7RfWrd3e86lD_abTjY686UShUUikqK_zafpNIGIIBuvrdxGdNcC35E7t3d5Dpj7GSChzSRYBbFJ5FNCpGzq-flL6_cRjexzPNYjVTDbrPiBRlw8pmBdtKmlhIDbPHUxvJfHBE8Bbx4XzCa8OlzO45vux2WizKAdf-FBZHhPc5VCX8zJx40k6tT9V0DcGQvelR-6sMBeAMF-rY7XJuWqZQ';
const PROJECT_ID = 'prj_BOz0Zmuph8EHNTJnSUYHLxrB6KaP';

// Expected production values
const EXPECTED_VALUES = {
  'NEXT_PUBLIC_ANONYMOUS_TOKEN_LIMIT': '25000',
  'NEXT_PUBLIC_EMAIL_BONUS_TOKENS': '25000',
  'NEXT_PUBLIC_BASIC_TOKENS': '200000',
  'NEXT_PUBLIC_PRO_TOKENS': '500000'
};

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
      timeout: 15000
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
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

async function checkTokenEnvVars() {
  try {
    console.log('='.repeat(70));
    console.log('CHECKING TOKEN LIMIT ENVIRONMENT VARIABLES IN PRODUCTION');
    console.log('='.repeat(70));
    console.log(`\nProject ID: ${PROJECT_ID}`);
    console.log('Environment: Production\n');

    // Get all production env vars
    const response = await makeRequest(`/v9/projects/${PROJECT_ID}/env?target=production`);

    if (!response || !response.envs) {
      console.log('❌ Could not fetch environment variables');
      console.log('Response:', JSON.stringify(response, null, 2));
      return;
    }

    console.log(`Found ${response.envs.length} total environment variables\n`);

    console.log('-'.repeat(70));
    console.log('TOKEN LIMIT CONFIGURATION CHECK');
    console.log('-'.repeat(70));

    let allCorrect = true;

    for (const [key, expectedValue] of Object.entries(EXPECTED_VALUES)) {
      const envVar = response.envs.find(env => env.key === key && env.target.includes('production'));

      console.log(`\n${key}:`);

      if (!envVar) {
        console.log(`  Status: ❌ NOT SET`);
        console.log(`  Expected: ${expectedValue}`);
        console.log(`  Actual: MISSING`);
        console.log(`  Impact: Will use code default (WRONG for production!)`);
        allCorrect = false;
      } else {
        const actualValue = envVar.value;
        const matches = actualValue === expectedValue;

        console.log(`  Status: ${matches ? '✅ CORRECT' : '❌ WRONG'}`);
        console.log(`  Expected: ${expectedValue}`);
        console.log(`  Actual: ${actualValue}`);

        if (!matches) {
          console.log(`  Impact: Customers getting ${actualValue} tokens instead of ${expectedValue}!`);
          allCorrect = false;
        }
      }
    }

    console.log('\n' + '='.repeat(70));

    if (allCorrect) {
      console.log('✅ ALL TOKEN LIMITS CONFIGURED CORRECTLY');
      console.log('\nProduction token limits:');
      console.log('  - Anonymous: 25,000 tokens');
      console.log('  - Email verified: 50,000 tokens (25k + 25k bonus)');
      console.log('  - Basic tier: 200,000 tokens');
      console.log('  - Pro tier: 500,000 tokens');
    } else {
      console.log('❌ TOKEN LIMITS INCORRECTLY CONFIGURED');
      console.log('\n🚨 CRITICAL ISSUE:');
      console.log('Production is using code defaults (4,000 Basic / 4,500 Pro)');
      console.log('instead of production values (200,000 Basic / 500,000 Pro)');
      console.log('\nPaying customers are only getting 2% of their expected tokens!');
      console.log('\nAction Required:');
      console.log('Set the missing/incorrect environment variables in Vercel:');
      console.log('https://vercel.com/michaels-projects-48056b15/web-agent/settings/environment-variables');
    }

    console.log('='.repeat(70));

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (error.message.includes('401')) {
      console.log('\nThe Vercel token may have expired or lacks permission.');
      console.log('Get a new token from: https://vercel.com/account/tokens');
    }
  }
}

checkTokenEnvVars();
