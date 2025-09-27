/**
 * Central configuration for usage limits and subscription tiers
 * These values can be easily adjusted via environment variables
 */

// Usage limits configuration
export const USAGE_CONFIG = {
  // Free tier limits (in seconds)
  ANONYMOUS_LIMIT: Number(process.env.NEXT_PUBLIC_ANONYMOUS_LIMIT || 30),
  EMAIL_BONUS: Number(process.env.NEXT_PUBLIC_EMAIL_BONUS || 30),

  // Subscription tiers (seconds per month)
  BASIC_TIER_SECONDS: Number(process.env.NEXT_PUBLIC_BASIC_SECONDS || 1800), // 30 minutes
  PRO_TIER_SECONDS: Number(process.env.NEXT_PUBLIC_PRO_SECONDS || 3600),     // 60 minutes

  // Token limits (for token-based tracking) - MVP testing values
  ANONYMOUS_TOKEN_LIMIT: Number(process.env.NEXT_PUBLIC_ANONYMOUS_TOKEN_LIMIT || 2000),  // Testing: ~12 seconds equivalent
  EMAIL_BONUS_TOKENS: Number(process.env.NEXT_PUBLIC_EMAIL_BONUS_TOKENS || 1000),       // Testing: Additional tokens after email
  BASIC_TIER_TOKENS: Number(process.env.NEXT_PUBLIC_BASIC_TOKENS || 1000000), // 1M tokens
  PRO_TIER_TOKENS: Number(process.env.NEXT_PUBLIC_PRO_TOKENS || 3000000),     // 3M tokens

  // Get total free tier seconds (anonymous + email bonus)
  get TOTAL_FREE_SECONDS() {
    return this.ANONYMOUS_LIMIT + this.EMAIL_BONUS;
  },

  // Get total free tier tokens
  get TOTAL_FREE_TOKENS() {
    return this.ANONYMOUS_TOKEN_LIMIT + this.EMAIL_BONUS_TOKENS;
  }
};

// Stripe configuration (only used in API routes, not client-side)
export const STRIPE_CONFIG = {
  // Price IDs for different tiers (will be set via env vars)
  BASIC_PRICE_ID: process.env.STRIPE_BASIC_PRICE_ID || '',
  PRO_PRICE_ID: process.env.STRIPE_PRO_PRICE_ID || '',

  // Public key for client-side Stripe.js
  PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '',

  // Check if Stripe is configured
  isConfigured() {
    return !!(this.BASIC_PRICE_ID && this.PRO_PRICE_ID && this.PUBLISHABLE_KEY);
  }
};

// Helper function to get seconds granted based on subscription status
export function getSecondsGrantedForTier(tier: 'free' | 'active' | 'cancelled', subscriptionLevel?: 'basic' | 'pro'): number {
  if (tier === 'free' || tier === 'cancelled') {
    return USAGE_CONFIG.TOTAL_FREE_SECONDS;
  }

  if (tier === 'active' && subscriptionLevel === 'pro') {
    return USAGE_CONFIG.PRO_TIER_SECONDS;
  }

  if (tier === 'active' && subscriptionLevel === 'basic') {
    return USAGE_CONFIG.BASIC_TIER_SECONDS;
  }

  // Default to free tier if something is misconfigured
  return USAGE_CONFIG.TOTAL_FREE_SECONDS;
}

// Helper function to get tokens granted based on subscription status
export function getTokensGrantedForTier(tier: 'free' | 'active' | 'cancelled', subscriptionLevel?: 'basic' | 'pro'): number {
  if (tier === 'free' || tier === 'cancelled') {
    return USAGE_CONFIG.TOTAL_FREE_TOKENS;
  }

  if (tier === 'active' && subscriptionLevel === 'pro') {
    return USAGE_CONFIG.PRO_TIER_TOKENS;
  }

  if (tier === 'active' && subscriptionLevel === 'basic') {
    return USAGE_CONFIG.BASIC_TIER_TOKENS;
  }

  // Default to free tier if something is misconfigured
  return USAGE_CONFIG.TOTAL_FREE_TOKENS;
}