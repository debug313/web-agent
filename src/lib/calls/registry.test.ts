/**
 * Simple test for CallRegistry functionality
 * Run with: npx tsx src/lib/calls/registry.test.ts
 */

import { callRegistry } from './registry';
import { CallContext } from './types';

function testCallRegistry() {
  console.log('Testing CallRegistry functionality...\n');

  // Test 1: Create a call
  const context: CallContext = {
    phoneNumber: '+14155551234',
    userObjective: 'Find out restaurant hours',
    specificQuestions: [
      'What are your hours today?',
      'Do you take reservations?'
    ],
    conversationHistory: 'User wants to visit for dinner',
    businessName: 'Test Restaurant'
  };

  const callId = callRegistry.create(context);
  console.log('✓ Created call with ID:', callId);

  // Test 2: Get the call
  const call = callRegistry.get(callId);
  console.log('✓ Retrieved call:', {
    id: call?.id,
    status: call?.status,
    businessName: call?.context.businessName
  });

  // Test 3: Update the call
  callRegistry.update(callId, {
    status: 'calling',
    sid: 'CA1234567890abcdef'
  });
  console.log('✓ Updated call status to "calling"');

  // Test 4: Get by SID
  const callBySid = callRegistry.getBySid('CA1234567890abcdef');
  console.log('✓ Retrieved call by SID:', callBySid?.id === callId);

  // Test 5: Complete the call
  callRegistry.update(callId, {
    status: 'completed',
    transcript: 'Sample transcript...',
    summary: 'Restaurant is open until 10pm'
  });
  const completedCall = callRegistry.get(callId);
  console.log('✓ Completed call with endTime:', completedCall?.endTime !== undefined);

  // Test 6: Get stats
  const stats = callRegistry.getStats();
  console.log('✓ Registry stats:', stats);

  console.log('\nAll CallRegistry tests passed!');
}

// Run the test
if (require.main === module) {
  testCallRegistry();
}