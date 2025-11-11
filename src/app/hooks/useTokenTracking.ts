'use client';

import { useState, useEffect, useCallback } from 'react';
// LEGACY 10-4-25: Removed getUserTokenLimit import - now using database total_tokens_granted
import { USAGE_CONFIG } from '@/lib/config';
import { debugLog } from '@/lib/debug';
import { supabase } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';
import type { UserUsage } from '@/lib/supabase';

export interface TokenUsage {
  textInput: number;
  textInputCached: number;
  textOutput: number;
  audioInput: number;
  audioInputCached: number;
  audioOutput: number;
  total: number;
}

interface UseTokenTrackingProps {
  user: User | null;
  userUsage: UserUsage | null;
  userRef?: React.MutableRefObject<User | null>;
}

export function useTokenTracking({ user, userUsage, userRef }: UseTokenTrackingProps) {
  // Token tracking state
  const [tokenUsage, setTokenUsage] = useState<TokenUsage>({
    textInput: 0,
    textInputCached: 0,
    textOutput: 0,
    audioInput: 0,
    audioInputCached: 0,
    audioOutput: 0,
    total: 0
  });

  // LEGACY 2025-10-18: Anonymous users no longer supported - localStorage loading disabled
  // Load token usage from localStorage for anonymous users
  // useEffect(() => {
  //   if (!user) {
  //     const storedTokens = localStorage.getItem('token_usage');
  //     if (storedTokens) {
  //       try {
  //         const parsed = JSON.parse(storedTokens);
  //         setTokenUsage(parsed);
  //       } catch (e) {
  //         console.error('Failed to parse stored token usage:', e);
  //       }
  //     }
  //   }
  // }, [user]);

  // Load token usage from database for authenticated users
  useEffect(() => {
    if (user && userUsage) {
      setTokenUsage({
        textInput: userUsage.text_input_tokens || 0,
        textInputCached: userUsage.text_input_cached_tokens || 0,
        textOutput: userUsage.text_output_tokens || 0,
        audioInput: userUsage.audio_input_tokens || 0,
        audioInputCached: userUsage.audio_input_cached_tokens || 0,
        audioOutput: userUsage.audio_output_tokens || 0,
        // Calculate total WITHOUT cached tokens (they're already included in text/audio tokens)
        total: (userUsage.text_input_tokens || 0) + (userUsage.text_output_tokens || 0) +
               (userUsage.audio_input_tokens || 0) + (userUsage.audio_output_tokens || 0)
      });
    }
  }, [user, userUsage]);

  // LEGACY 2025-10-18: Anonymous users no longer supported - localStorage saving disabled
  // Save token usage to localStorage for anonymous users
  // useEffect(() => {
  //   if (!user && tokenUsage.total > 0) {
  //     localStorage.setItem('token_usage', JSON.stringify(tokenUsage));
  //   }
  // }, [tokenUsage, user]);

  // Helper function to save token usage to backend
  // Memoized to ensure stable reference and prevent unnecessary recreations
  const saveTokenUsage = useCallback(async (usage: TokenUsage) => {
    // VERIFICATION LOGGING - Show what's being saved to database
    debugLog('========== SAVING TOKEN USAGE ==========');
    debugLog('Total tokens to save:', usage.total);
    debugLog('Breakdown:');
    debugLog('  Input tokens:', {
      text: usage.textInput,
      textCached: usage.textInputCached,
      audio: usage.audioInput,
      audioCached: usage.audioInputCached,
      total: usage.textInput + usage.audioInput
    });
    debugLog('  Output tokens:', {
      text: usage.textOutput,
      audio: usage.audioOutput,
      total: usage.textOutput + usage.audioOutput
    });
    debugLog('  Grand total (excluding cached):', usage.total);

    // Use userRef.current to get the current user value (fixes stale closure bug)
    const currentUser = userRef?.current;

    // LEGACY 2025-10-18: Anonymous users no longer supported
    // if (!currentUser) {
    //   console.log('Anonymous user - storing in localStorage only');
    //   localStorage.setItem('token_usage', JSON.stringify(usage));
    //   console.log('========================================');
    //   return;
    // }

    if (!currentUser) {
      debugLog('No authenticated user - cannot save tokens');
      debugLog('========================================');
      return;
    }

    // TODO: TEMPORARY YC DEMO BYPASS - DELETE AFTER YC APPLICATION REVIEW
    // Skip saving token usage for demo users
    if (currentUser.id.startsWith('demo-user-')) {
      debugLog('[DEMO] Skipping token usage save for demo user');
      debugLog('========================================');
      return;
    }
    // END YC DEMO BYPASS

    try {
      // Get session token for authentication
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        console.error('No session available - cannot save token usage');
        return;
      }

      const payload = {
        userId: currentUser.id,
        tokenUsage: usage,
        timestamp: new Date().toISOString()
      };
      debugLog('Payload to /api/usage/update:', payload);
      debugLog('========================================');

      const response = await fetch('/api/usage/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        console.error('Failed to save token usage:', response.statusText);
      }
    } catch (error) {
      console.error('Error saving token usage:', error);
    }
  }, [userRef]); // Only depends on userRef which is stable

  // Update token usage (typically called from WebRTC events)
  // Memoized to ensure stable reference
  const updateTokenUsage = useCallback((newUsage: Partial<TokenUsage>) => {
    setTokenUsage(prev => {
      const updated = {
        ...prev,
        ...newUsage,
        // Recalculate total if not provided
        total: newUsage.total ?? (
          (newUsage.textInput ?? prev.textInput) +
          (newUsage.textOutput ?? prev.textOutput) +
          (newUsage.audioInput ?? prev.audioInput) +
          (newUsage.audioOutput ?? prev.audioOutput)
        )
      };
      return updated;
    });
  }, []); // No dependencies - uses setTokenUsage which is stable

  // Check token limit and return status
  // Memoized to ensure stable reference
  const checkTokenLimit = useCallback(() => {
    let currentTokens = 0;
    let tokenLimit = USAGE_CONFIG.TOTAL_FREE_TOKENS; // Default for email users (3000)

    if (user && userUsage) {
      // Authenticated user - use token data from database
      currentTokens = tokenUsage.total;
      tokenLimit = userUsage.total_tokens_granted;
    }
    // LEGACY 2025-10-18: Anonymous users no longer supported
    // else {
    //   // Anonymous user - use current session token usage
    //   currentTokens = tokenUsage.total;
    //   tokenLimit = USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT;
    // }

    return {
      currentTokens,
      tokenLimit,
      remainingTokens: tokenLimit - currentTokens,
      isAtLimit: currentTokens >= tokenLimit,
      usagePercentage: Math.min((currentTokens / tokenLimit) * 100, 100),
    };
  }, [user, userUsage, tokenUsage]); // Depends on current user and token state

  // Get display values for UI
  return {
    // State
    tokenUsage,

    // Actions
    updateTokenUsage,
    saveTokenUsage,
    checkTokenLimit,

    // Helpers
    setTokenUsage, // For direct updates if needed
  };
}