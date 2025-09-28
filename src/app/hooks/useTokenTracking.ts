'use client';

import { useState, useEffect } from 'react';
import { USAGE_CONFIG, getUserTokenLimit } from '@/lib/config';
import type { User } from '@supabase/supabase-js';
import type { UserUsage } from '@/lib/supabase';

interface TokenUsage {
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
}

export function useTokenTracking({ user, userUsage }: UseTokenTrackingProps) {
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

  // Load token usage from localStorage for anonymous users
  useEffect(() => {
    if (!user) {
      const storedTokens = localStorage.getItem('token_usage');
      if (storedTokens) {
        try {
          const parsed = JSON.parse(storedTokens);
          setTokenUsage(parsed);
        } catch (e) {
          console.error('Failed to parse stored token usage:', e);
        }
      }
    }
  }, [user]);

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

  // Save token usage to localStorage for anonymous users
  useEffect(() => {
    if (!user && tokenUsage.total > 0) {
      localStorage.setItem('token_usage', JSON.stringify(tokenUsage));
    }
  }, [tokenUsage, user]);

  // Helper function to save token usage to backend
  const saveTokenUsage = async (usage: TokenUsage) => {
    // VERIFICATION LOGGING - Show what's being saved to database
    console.log('========== SAVING TOKEN USAGE ==========');
    console.log('Total tokens to save:', usage.total);
    console.log('Breakdown:');
    console.log('  Input tokens:', {
      text: usage.textInput,
      textCached: usage.textInputCached,
      audio: usage.audioInput,
      audioCached: usage.audioInputCached,
      total: usage.textInput + usage.audioInput
    });
    console.log('  Output tokens:', {
      text: usage.textOutput,
      audio: usage.audioOutput,
      total: usage.textOutput + usage.audioOutput
    });
    console.log('  Grand total (excluding cached):', usage.total);

    if (!user) {
      console.log('Anonymous user - storing in localStorage only');
      localStorage.setItem('token_usage', JSON.stringify(usage));
      console.log('========================================');
      return;
    }

    try {
      const payload = {
        userId: user.id,
        tokenUsage: usage,
        timestamp: new Date().toISOString()
      };
      console.log('Payload to /api/usage/update:', payload);
      console.log('========================================');

      const response = await fetch('/api/usage/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        console.error('Failed to save token usage:', response.statusText);
      }
    } catch (error) {
      console.error('Error saving token usage:', error);
    }
  };

  // Update token usage (typically called from WebRTC events)
  const updateTokenUsage = (newUsage: Partial<TokenUsage>) => {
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
  };

  // Check token limit and return status
  const checkTokenLimit = () => {
    let currentTokens = 0;
    let tokenLimit = USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT;

    if (user && userUsage) {
      // Authenticated user - use token data from database
      currentTokens = tokenUsage.total;
      tokenLimit = getUserTokenLimit(userUsage.stripe_price_id);
    } else {
      // Anonymous user - use current session token usage
      currentTokens = tokenUsage.total;
      tokenLimit = USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT;
    }

    return {
      currentTokens,
      tokenLimit,
      remainingTokens: tokenLimit - currentTokens,
      isAtLimit: currentTokens >= tokenLimit,
      usagePercentage: Math.min((currentTokens / tokenLimit) * 100, 100),
    };
  };

  // Get display values for UI
  const getDisplayValues = () => {
    const { currentTokens, tokenLimit, remainingTokens } = checkTokenLimit();

    return {
      currentTokens,
      tokenLimit,
      remainingTokens,
      displayText: `${currentTokens}/${tokenLimit} tokens`,
    };
  };

  return {
    // State
    tokenUsage,

    // Actions
    updateTokenUsage,
    saveTokenUsage,
    checkTokenLimit,
    getDisplayValues,

    // Helpers
    setTokenUsage, // For direct updates if needed
  };
}