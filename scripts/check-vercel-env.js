const https = require('https');

const VERCEL_TOKEN = process.env.VERCEL_TOKEN;
const PROJECT_ID = process.env.VERCEL_PROJECT_ID;

function vercelRequest(path) {
  return new Promise((resolve, reject) => {
    https.request({
      hostname: 'api.vercel.com',
      path: path,
      method: 'GET',
      headers: { 'Authorization': `Bearer ${VERCEL_TOKEN}` }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error(`Failed to parse: ${data.substring(0, 200)}`));
        }
      });
    }).on('error', reject).end();
  });
}

(async () => {
  try {
    console.log('VERCEL PRODUCTION ENVIRONMENT VARIABLES:');
    console.log('='.repeat(70));

    const data = await vercelRequest(`/v9/projects/${PROJECT_ID}/env`);

    if (data.error) {
      console.log('ERROR:', data.error.message);
      return;
    }

    // Filter for production environment
    const prodEnvs = data.envs.filter(env =>
      env.target && env.target.includes('production')
    );

    console.log(`\nFound ${prodEnvs.length} production environment variables:\n`);

    // Group by key categories
    const stripeVars = prodEnvs.filter(e => e.key.includes('STRIPE'));
    const otherVars = prodEnvs.filter(e => !e.key.includes('STRIPE'));

    console.log('STRIPE-RELATED VARIABLES:');
    stripeVars.forEach(env => {
      console.log(`\n${env.key}:`);
      console.log(`  Targets: ${env.target.join(', ')}`);
      if (env.value) {
        const val = env.value;
        // Mask secrets but show first/last chars
        if (env.key.includes('SECRET') || env.key.includes('KEY')) {
          if (val.length > 20) {
            console.log(`  Value: ${val.substring(0, 20)}...${val.substring(val.length - 6)}`);
          } else {
            console.log(`  Value: ${val.substring(0, 10)}...`);
          }
        } else {
          console.log(`  Value: ${val}`);
        }
      } else {
        console.log(`  Value: [encrypted - not accessible via API]`);
      }
    });

    console.log('\n\nOTHER VARIABLES:');
    otherVars.slice(0, 5).forEach(env => {
      console.log(`  - ${env.key}`);
    });

  } catch (error) {
    console.error('ERROR:', error.message);
  }
})();
