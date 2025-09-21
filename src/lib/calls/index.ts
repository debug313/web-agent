/**
 * Twilio phone call integration exports
 * Phase 1: Foundation components
 */

// Export all types
export * from './types';

// Export the singleton registry instance
export { callRegistry } from './registry';

// Export context builder functions
export {
  buildDynamicInstructions,
  buildInitialGreeting,
  generateCallSummary
} from './contextBuilder';