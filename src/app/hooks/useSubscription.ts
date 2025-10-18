'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase, type UserUsage } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';
import { USAGE_CONFIG } from '@/lib/config';

interface TokenUsage {
  textInput: number;
  textInputCached: number;
  textOutput: number;
  audioInput: number;
  audioInputCached: number;
  audioOutput: number;
  total: number;
}

interface UseSubscriptionProps {
  tokenUsage: TokenUsage;
  onUserUsageUpdate?: (userUsage: UserUsage | null) => void;
}

export function useSubscription({ tokenUsage, onUserUsageUpdate }: UseSubscriptionProps) {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [userUsage, setUserUsage] = useState<UserUsage | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  // Refs to access current auth state in event handlers
  const userRef = useRef<User | null>(null);
  const userUsageRef = useRef<UserUsage | null>(null);
  const isCheckingAuth = useRef(false);

  // Update refs whenever state changes
  useEffect(() => {
    userRef.current = user;
    userUsageRef.current = userUsage;
  }, [user, userUsage]);

  // Function to check auth and load usage - extracted for reusability
  const checkAuthAndLoadUsage = async () => {
    console.log('[AUTH DEBUG] checkAuthAndLoadUsage called, guard status:', isCheckingAuth.current);

    // Prevent concurrent calls
    if (isCheckingAuth.current) {
      console.log('[AUTH DEBUG] Guard blocked concurrent call');
      return;
    }

    isCheckingAuth.current = true;
    console.log('[AUTH DEBUG] Setting isLoadingAuth = true');
    setIsLoadingAuth(true);

    try {
      // Check if user is authenticated
      console.log('[AUTH DEBUG] Calling supabase.auth.getUser()');
      const startTime = Date.now();
      const { data: { user } } = await supabase.auth.getUser();
      console.log('[AUTH DEBUG] getUser() completed in', Date.now() - startTime, 'ms, user:', user?.email || 'null');

      if (user) {
        setUser(user);

        // Check if user has a usage record
        console.log('[AUTH DEBUG] Querying user_usage for user_id:', user.id);
        const { data: usage, error } = await supabase
          .from('user_usage')
          .select('*')
          .eq('user_id', user.id)
          .single();

        if (error && error.code === 'PGRST116') {
          console.log('[AUTH DEBUG] No usage record found, creating with upsert');
          // No record exists, create one with upsert to handle race conditions
          const { data: newUsage, error: createError } = await supabase
            .from('user_usage')
            .upsert({
              user_id: user.id,
              email: user.email || '',
              total_tokens_granted: USAGE_CONFIG.TOTAL_FREE_TOKENS, // Token limit for authenticated users
              // LEGACY 2025-10-18: No anonymous token transfer - start fresh at 0
              // Transfer current token usage from anonymous session
              // text_input_tokens: tokenUsage.textInput,
              // text_input_cached_tokens: tokenUsage.textInputCached,
              // text_output_tokens: tokenUsage.textOutput,
              // audio_input_tokens: tokenUsage.audioInput,
              // audio_input_cached_tokens: tokenUsage.audioInputCached,
              // audio_output_tokens: tokenUsage.audioOutput,
              text_input_tokens: 0,
              text_input_cached_tokens: 0,
              text_output_tokens: 0,
              audio_input_tokens: 0,
              audio_input_cached_tokens: 0,
              audio_output_tokens: 0,
            }, {
              onConflict: 'user_id'
            })
            .select()
            .single();

          if (!createError && newUsage) {
            console.log('[AUTH DEBUG] Usage record created successfully');
            const typedUsage = newUsage as UserUsage;
            setUserUsage(typedUsage);
            // LEGACY 2025-10-18: No localStorage to clear - anonymous users no longer supported
            // Clear token usage from localStorage after successful transfer to database
            // localStorage.removeItem('token_usage');

            if (onUserUsageUpdate) {
              onUserUsageUpdate(typedUsage);
            }
          } else {
            console.error('[AUTH DEBUG] Failed to create usage record:', createError);
          }
        } else if (usage) {
          console.log('[AUTH DEBUG] Usage record found:', { email: usage.email, stripe_price_id: usage.stripe_price_id });
          const typedUsage = usage as UserUsage;
          setUserUsage(typedUsage);

          if (onUserUsageUpdate) {
            onUserUsageUpdate(typedUsage);
          }
        } else if (error) {
          console.error('[AUTH DEBUG] Error querying user_usage:', error);
        }
      } else {
        // Not authenticated
        console.log('[AUTH DEBUG] No user authenticated, clearing state');
        setUser(null);
        setUserUsage(null);

        if (onUserUsageUpdate) {
          onUserUsageUpdate(null);
        }
      }
    } finally {
      console.log('[AUTH DEBUG] Finally block - clearing guard and setting isLoadingAuth = false');
      isCheckingAuth.current = false;
      setIsLoadingAuth(false);
    }
  };

  // Check auth state and load usage on mount
  useEffect(() => {
    console.log('[AUTH DEBUG] useEffect mount - calling checkAuthAndLoadUsage');
    checkAuthAndLoadUsage();

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('[AUTH DEBUG] Auth state change event:', event, 'user:', session?.user?.email || 'null');

        if (event === 'SIGNED_IN' && session?.user) {
          // Only reload if we don't already have this user (prevents tab refocus hang)
          if (!userRef.current || userRef.current.id !== session.user.id) {
            console.log('[AUTH DEBUG] SIGNED_IN event - new user, calling checkAuthAndLoadUsage');
            // User just signed in, update state directly without reload
            // This prevents the flickering issue caused by reload loops
            await checkAuthAndLoadUsage();

            // Clear auth tokens from URL to prevent re-detection
            if (window.location.hash.includes('access_token')) {
              console.log('[AUTH DEBUG] Cleaning access_token from URL hash');
              window.history.replaceState({}, document.title, window.location.pathname);
            }
          } else {
            console.log('[AUTH DEBUG] SIGNED_IN event - user already loaded (tab refocus), skipping checkAuthAndLoadUsage');
          }
        } else if (event === 'SIGNED_OUT') {
          console.log('[AUTH DEBUG] SIGNED_OUT event - clearing user state');
          setUser(null);
          setUserUsage(null);

          if (onUserUsageUpdate) {
            onUserUsageUpdate(null);
          }
        } else if (event === 'TOKEN_REFRESHED') {
          console.log('[AUTH DEBUG] TOKEN_REFRESHED event - ignoring (not calling checkAuthAndLoadUsage)');
        } else if (event === 'INITIAL_SESSION') {
          console.log('[AUTH DEBUG] INITIAL_SESSION event - ignoring (mount handles this)');
        } else {
          console.log('[AUTH DEBUG] Unhandled auth event:', event);
        }
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, []); // Dependencies handled by checkAuthAndLoadUsage

  // Handle return from Stripe checkout
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const subscriptionStatus = params.get('subscription');

    if (subscriptionStatus === 'success') {
      console.log('Detected return from Stripe checkout - refreshing subscription data');

      // Clean URL immediately to prevent re-triggers
      window.history.replaceState({}, '', window.location.pathname);

      // Initial attempt to load updated data (webhook might be done already)
      checkAuthAndLoadUsage().then(() => {
        // Check if subscription was actually updated
        if (!userUsageRef.current?.stripe_price_id) {
          console.log('Subscription not updated yet, scheduling retry for webhook race condition');

          // Retry after 2 seconds if still on free tier (webhook might be processing)
          setTimeout(async () => {
            console.log('Retrying subscription data fetch');
            await checkAuthAndLoadUsage();

            // Final check after retry
            if (!userUsageRef.current?.stripe_price_id) {
              console.warn('Subscription still not updated after retry - webhook may be delayed');
            } else {
              console.log('Subscription successfully updated after retry');
            }
          }, 2000);
        } else {
          console.log('Subscription already updated on first fetch');
        }
      });
    } else if (subscriptionStatus === 'cancelled') {
      // User cancelled the checkout
      console.log('User cancelled Stripe checkout');
      // Clean URL
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []); // Only run once on mount

  return {
    // State
    user,
    userUsage,
    isLoadingAuth,

    // Refs for accessing current state in event handlers
    userRef,
    userUsageRef,

    // Actions
    checkAuthAndLoadUsage, // TODO: Future cleanup - not used externally, could be made internal

    // For debugging
    refreshSubscriptionData: checkAuthAndLoadUsage, // TODO: Future cleanup - duplicate export, not used externally
  };
}