const https = require('https');

const VERCEL_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL29pZGMudmVyY2VsLmNvbS9taWNoYWVscy1wcm9qZWN0cy00ODA1NmIxNSIsInN1YiI6Im93bmVyOm1pY2hhZWxzLXByb2plY3RzLTQ4MDU2YjE1OnByb2plY3Q6d2ViLWFnZW50OmVudmlyb25tZW50OmRldmVsb3BtZW50Iiwic2NvcGUiOiJvd25lcjptaWNoYWVscy1wcm9qZWN0cy00ODA1NmIxNTpwcm9qZWN0OndlYi1hZ2VudDplbnZpcm9ubWVudDpkZXZlbG9wbWVudCIsImF1ZCI6Imh0dHBzOi8vdmVyY2VsLmNvbS9taWNoYWVscy1wcm9qZWN0cy00ODA1NmIxNSIsIm93bmVyIjoibWljaGFlbHMtcHJvamVjdHMtNDgwNTZiMTUiLCJvd25lcl9pZCI6InRlYW1fenRsdVdOUEZtSFFxS2lOaWd2VEdJMHBxIiwicHJvamVjdCI6IndlYi1hZ2VudCIsInByb2plY3RfaWQiOiJwcmpfQk96MFptdXBoOEVITlRKblNVWUhMeHJCNkthUCIsImVudmlyb25tZW50IjoiZGV2ZWxvcG1lbnQiLCJ1c2VyX2lkIjoib2o4QUt5WlIxTUhHcVNpQldDeUQwOHdCIiwibmJmIjoxNzU5NDQzNTkzLCJpYXQiOjE3NTk0NDM1OTMsImV4cCI6MTc1OTQ4Njc5M30.avlZ39AQbHLzKSoXLmid7TYfN4bXqCq1i_bY8yN1zTaoXuebSDW5_FJS8CqOrVQ5vBJVY9Topx6ybhLnJMHr-FXu43YqRJiY3bF8f4qPAR5KHOzgA1akxzpISyBTVWrFb7RfWrd3e86lD_abTjY686UShUUikqK_zafpNIGIIBuvrdxGdNcC35E7t3d5Dpj7GSChzSRYBbFJ5FNCpGzq-flL6_cRjexzPNYjVTDbrPiBRlw8pmBdtKmlhIDbPHUxvJfHBE8Bbx4XzCa8OlzO45vux2WizKAdf-FBZHhPc5VCX8zJx40k6tT9V0DcGQvelR-6sMBeAMF-rY7XJuWqZQ';
const PROJECT_ID = 'prj_BOz0Zmuph8EHNTJnSUYHLxrB6KaP';

// Webhook event time: 2025-10-07 11:09:47-48 UTC
// Unix timestamp: 1728298187000 - 1728298188000
const WEBHOOK_TIME_START = 1728298180000; // A few seconds before
const WEBHOOK_TIME_END = 1728298200000;   // A few seconds after

console.log('=== CHECKING VERCEL PRODUCTION LOGS ===\n');
console.log('Looking for webhook delivery attempts around subscription time');
console.log('Time range: 2025-10-07 11:09:40 - 11:10:00 UTC\n');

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
      timeout: 30000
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

async function checkLogs() {
  try {
    console.log('Attempting to fetch deployment logs...\n');

    // Try to get recent deployments first
    const deployments = await makeRequest(`/v6/deployments?projectId=${PROJECT_ID}&limit=5&target=production`);

    if (deployments.deployments && deployments.deployments.length > 0) {
      console.log(`Found ${deployments.deployments.length} recent production deployments:\n`);

      deployments.deployments.forEach((dep, i) => {
        const created = new Date(dep.created);
        console.log(`${i + 1}. ${dep.url}`);
        console.log(`   Created: ${created.toISOString()}`);
        console.log(`   State: ${dep.state}`);
        console.log(`   ID: ${dep.id}\n`);
      });

      // Get the most recent production deployment
      const latestDeployment = deployments.deployments[0];
      console.log(`\nFetching logs for latest deployment: ${latestDeployment.id}...\n`);

      try {
        // Try to get deployment events/logs
        const events = await makeRequest(`/v2/deployments/${latestDeployment.id}/events`);

        if (events && Array.isArray(events)) {
          console.log(`Found ${events.length} events\n`);

          // Filter for webhook-related events
          const webhookEvents = events.filter(e => {
            const text = JSON.stringify(e).toLowerCase();
            return text.includes('webhook') ||
                   text.includes('stripe') ||
                   text.includes('/api/stripe/webhook');
          });

          if (webhookEvents.length > 0) {
            console.log(`Found ${webhookEvents.length} webhook-related events:\n`);
            webhookEvents.forEach(e => {
              console.log(JSON.stringify(e, null, 2));
              console.log('─'.repeat(60));
            });
          } else {
            console.log('No webhook-related events found in deployment logs');
          }

          // Show recent function invocations
          console.log('\n\nRecent function invocations:');
          const functionEvents = events.filter(e => e.type === 'function-invocation' || e.type === 'function');
          console.log(`Found ${functionEvents.length} function invocations`);

          functionEvents.slice(0, 10).forEach(e => {
            console.log(`\n${e.type}: ${e.payload?.path || 'N/A'}`);
            console.log(`  Status: ${e.payload?.statusCode || 'N/A'}`);
            console.log(`  Time: ${new Date(e.created || e.timestamp).toISOString()}`);
          });

        } else {
          console.log('Response format unexpected:', events);
        }
      } catch (logError) {
        console.log('Could not fetch deployment events:', logError.message);

        // Try alternative log endpoint
        console.log('\nTrying alternative logs endpoint...\n');

        try {
          const logs = await makeRequest(`/v2/deployments/${latestDeployment.id}/logs`);
          console.log('Logs response:', JSON.stringify(logs, null, 2));
        } catch (e) {
          console.log('Alternative endpoint also failed:', e.message);
        }
      }

    } else {
      console.log('No deployments found or unexpected response:', deployments);
    }

  } catch (error) {
    console.error('\n❌ Error:', error.message);

    if (error.message.includes('403')) {
      console.log('\n⚠️  Token does not have permission to access production logs');
      console.log('   (Token is scoped for development environment only)');
      console.log('\n📋 MANUAL STEPS TO CHECK LOGS:');
      console.log('   1. Go to: https://vercel.com/michaels-projects-48056b15/web-agent');
      console.log('   2. Click: Logs (top navigation)');
      console.log('   3. Filter: Production');
      console.log('   4. Search: "webhook" or "stripe"');
      console.log('   5. Look for errors around: 2025-10-07 11:09 UTC');
    } else if (error.message.includes('401')) {
      console.log('\n⚠️  Token is invalid or expired');
    }
  }
}

checkLogs().then(() => {
  console.log('\n=== END LOG CHECK ===');
}).catch(console.error);
