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
  ANONYMOUS_TOKEN_LIMIT: Number(process.env.NEXT_PUBLIC_ANONYMOUS_TOKEN_LIMIT || 2000),  // Initial anonymous limit
  EMAIL_BONUS_TOKENS: Number(process.env.NEXT_PUBLIC_EMAIL_BONUS_TOKENS || 1000),       // +1000 after email (3000 total)
  BASIC_TIER_TOKENS: Number(process.env.NEXT_PUBLIC_BASIC_TOKENS || 4000), // Basic: 3000 free + 1000 bonus = 4000 total
  PRO_TIER_TOKENS: Number(process.env.NEXT_PUBLIC_PRO_TOKENS || 4500),     // Pro: 3000 free + 1500 bonus = 4500 total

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

// Helper function to get token limit based on stripe price ID
// This is independent of subscription_status - only uses price ID
export function getUserTokenLimit(stripePriceId: string | null | undefined): number {
  // No price ID means free tier (email-only users)
  if (!stripePriceId) {
    return USAGE_CONFIG.TOTAL_FREE_TOKENS;
  }

  // Check which product they have
  // Use .trim() to handle any trailing whitespace/newlines in env vars
  if (stripePriceId === process.env.NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID?.trim()) {
    return USAGE_CONFIG.BASIC_TIER_TOKENS;
  }

  if (stripePriceId === process.env.NEXT_PUBLIC_STRIPE_PRO_PRICE_ID?.trim()) {
    return USAGE_CONFIG.PRO_TIER_TOKENS;
  }

  // Unknown price ID - default to free tier
  return USAGE_CONFIG.TOTAL_FREE_TOKENS;
}