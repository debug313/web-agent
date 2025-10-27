/**
 * Central configuration for usage limits and subscription tiers
 * These values can be easily adjusted via environment variables
 */

// Usage limits configuration
export const USAGE_CONFIG = {
  // LEGACY 2025-10-18: Replaced ANONYMOUS_TOKEN_LIMIT + EMAIL_BONUS_TOKENS with single FREE_TIER_TOKENS
  // ANONYMOUS_TOKEN_LIMIT: Number(process.env.NEXT_PUBLIC_ANONYMOUS_TOKEN_LIMIT || 2000),
  // EMAIL_BONUS_TOKENS: Number(process.env.NEXT_PUBLIC_EMAIL_BONUS_TOKENS || 1000),

  // Token limits (for token-based tracking)
  FREE_TIER_TOKENS: Number(process.env.NEXT_PUBLIC_FREE_TIER_TOKENS || 0),  // 2025-10-27: Changed to 0 - must purchase tokens
  BASIC_TIER_TOKENS: Number(process.env.NEXT_PUBLIC_BASIC_TOKENS || 4000),     // Basic subscription (legacy)
  PRO_TIER_TOKENS: Number(process.env.NEXT_PUBLIC_PRO_TOKENS || 4500),         // Pro subscription (legacy)

  // Token pack configuration (pay-as-you-go)
  TOKEN_PACK_SIZE: 50000,  // 50k tokens per purchase
  TOKEN_PACK_PRICE: 9.99,  // $9.99 per pack

  // LEGACY 2025-10-18: Kept for backward compatibility - points to FREE_TIER_TOKENS
  get TOTAL_FREE_TOKENS() {
    return this.FREE_TIER_TOKENS;
  }
};

// Stripe configuration (only used in API routes, not client-side)
export const STRIPE_CONFIG = {
  // Price IDs for different tiers (will be set via env vars)
  BASIC_PRICE_ID: process.env.STRIPE_BASIC_PRICE_ID || '',
  PRO_PRICE_ID: process.env.STRIPE_PRO_PRICE_ID || '',
  TOKEN_PACK_PRICE_ID: process.env.STRIPE_TOKEN_PACK_PRICE_ID || '',  // 2025-10-27: Pay-as-you-go token pack

  // Public key for client-side Stripe.js
  PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '',

  // Check if Stripe is configured
  isConfigured() {
    return !!(this.BASIC_PRICE_ID && this.PRO_PRICE_ID && this.PUBLISHABLE_KEY);
  }
};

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

// Helper function to get token limit based on stripe price ID or purchased tokens
// 2025-10-27: Updated to prioritize purchased tokens (pay-as-you-go) over subscriptions
export function getUserTokenLimit(stripePriceId: string | null | undefined, purchasedTokens?: number): number {
  // NEW: If user has purchased tokens, use total_tokens_granted from database
  // (We can't calculate it here since we need database access - caller should pass total_tokens_granted)
  // This check is mainly for legacy callers - new code should use total_tokens_granted directly
  if (purchasedTokens && purchasedTokens > 0) {
    // User has purchased tokens - they should use total_tokens_granted from database
    // Return a placeholder value - caller should use database value instead
    return purchasedTokens;
  }

  // LEGACY: Check subscription tier for existing subscribers
  if (stripePriceId === process.env.NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID?.trim()) {
    return USAGE_CONFIG.BASIC_TIER_TOKENS;
  }

  if (stripePriceId === process.env.NEXT_PUBLIC_STRIPE_PRO_PRICE_ID?.trim()) {
    return USAGE_CONFIG.PRO_TIER_TOKENS;
  }

  // No purchase, no subscription - must purchase tokens (0 free tier)
  return USAGE_CONFIG.TOTAL_FREE_TOKENS;
}