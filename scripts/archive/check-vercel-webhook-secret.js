const { execSync } = require('child_process');

const VERCEL_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJodHRwczovL29pZGMudmVyY2VsLmNvbS9taWNoYWVscy1wcm9qZWN0cy00ODA1NmIxNSIsInN1YiI6Im93bmVyOm1pY2hhZWxzLXByb2plY3RzLTQ4MDU2YjE1OnByb2plY3Q6d2ViLWFnZW50OmVudmlyb25tZW50OmRldmVsb3BtZW50Iiwic2NvcGUiOiJvd25lcjptaWNoYWVscy1wcm9qZWN0cy00ODA1NmIxNTpwcm9qZWN0OndlYi1hZ2VudDplbnZpcm9ubWVudDpkZXZlbG9wbWVudCIsImF1ZCI6Imh0dHBzOi8vdmVyY2VsLmNvbS9taWNoYWVscy1wcm9qZWN0cy00ODA1NmIxNSIsIm93bmVyIjoibWljaGFlbHMtcHJvamVjdHMtNDgwNTZiMTUiLCJvd25lcl9pZCI6InRlYW1fenRsdVdOUEZtSFFxS2lOaWd2VEdJMHBxIiwicHJvamVjdCI6IndlYi1hZ2VudCIsInByb2plY3RfaWQiOiJwcmpfQk96MFptdXBoOEVITlRKblNVWUhMeHJCNkthUCIsImVudmlyb25tZW50IjoiZGV2ZWxvcG1lbnQiLCJ1c2VyX2lkIjoib2o4QUt5WlIxTUhHcVNpQldDeUQwOHdCIiwibmJmIjoxNzU5NDQzNTkzLCJpYXQiOjE3NTk0NDM1OTMsImV4cCI6MTc1OTQ4Njc5M30.avlZ39AQbHLzKSoXLmid7TYfN4bXqCq1i_bY8yN1zTaoXuebSDW5_FJS8CqOrVQ5vBJVY9Topx6ybhLnJMHr-FXu43YqRJiY3bF8f4qPAR5KHOzgA1akxzpISyBTVWrFb7RfWrd3e86lD_abTjY686UShUUikqK_zafpNIGIIBuvrdxGdNcC35E7t3d5Dpj7GSChzSRYBbFJ5FNCpGzq-flL6_cRjexzPNYjVTDbrPiBRlw8pmBdtKmlhIDbPHUxvJfHBE8Bbx4XzCa8OlzO45vux2WizKAdf-FBZHhPc5VCX8zJx40k6tT9V0DcGQvelR-6sMBeAMF-rY7XJuWqZQ';

const EXPECTED_SECRET = 'whsec_REDACTED';

console.log('=== VERCEL WEBHOOK SECRET CHECK ===\n');

try {
  console.log('Fetching production environment variables...\n');

  const output = execSync(`npx vercel env ls production --token "${VERCEL_TOKEN}"`, {
    encoding: 'utf-8',
    stdio: ['pipe', 'pipe', 'pipe']
  });

  console.log('Raw output:');
  console.log(output);
  console.log('\n' + '─'.repeat(60));

  // Parse the output to find STRIPE_WEBHOOK_SECRET
  const lines = output.split('\n');
  const webhookSecretLine = lines.find(line => line.includes('STRIPE_WEBHOOK_SECRET'));

  if (webhookSecretLine) {
    console.log('\n✅ STRIPE_WEBHOOK_SECRET found in production');
    console.log(`Line: ${webhookSecretLine}`);

    // Try to extract the value
    // The format is usually: NAME | VALUE | CREATED | UPDATED
    const parts = webhookSecretLine.split('|').map(p => p.trim());
    if (parts.length >= 2) {
      const actualValue = parts[1];
      console.log(`\nActual value: ${actualValue.substring(0, 20)}... (${actualValue.length} chars)`);
      console.log(`Expected value: ${EXPECTED_SECRET.substring(0, 20)}... (${EXPECTED_SECRET.length} chars)`);

      if (actualValue === EXPECTED_SECRET) {
        console.log('\n✅ SECRET MATCHES! This is NOT the problem.');
      } else {
        console.log('\n❌ SECRET MISMATCH! This IS the problem!');
        console.log('\nExpected: ' + EXPECTED_SECRET);
        console.log('Actual:   ' + actualValue);

        // Check for common issues
        if (actualValue.trim() === EXPECTED_SECRET) {
          console.log('\n⚠️  Has trailing/leading whitespace');
        }
        if (actualValue.includes('\n')) {
          console.log('\n⚠️  Contains newline character');
        }
        if (actualValue !== actualValue.trim()) {
          console.log('\n⚠️  Has whitespace issues');
        }
      }
    }
  } else {
    console.log('\n❌ STRIPE_WEBHOOK_SECRET NOT FOUND in production!');
    console.log('This explains why webhooks fail - the secret is missing!');
  }

} catch (error) {
  console.error('Error:', error.message);
  if (error.stdout) {
    console.log('\nStdout:', error.stdout.toString());
  }
  if (error.stderr) {
    console.log('\nStderr:', error.stderr.toString());
  }
}

console.log('\n=== END CHECK ===');
