'use client';

import { useState } from 'react';
import { Button } from './ui/Button';
import { supabase } from '@/lib/supabase';

interface UsageLimitModalProps {
  isOpen: boolean;
  onClose: () => void;
  remainingSeconds?: number;
}

export function UsageLimitModal({ isOpen, onClose, remainingSeconds }: UsageLimitModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });

      if (error) {
        setError('Failed to sign in with Google. Please try again.');
        console.error('Google sign-in error:', error);
      }
      // If successful, the browser will redirect to Google
    } catch (err) {
      setError('An unexpected error occurred. Please try again.');
      console.error('Sign-in error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-[#2f2f2f] border border-[#404040] rounded-lg p-6 max-w-md w-full mx-4">
        <h2 className="text-xl font-semibold text-[#ececec] mb-4">
          Free Trial Limit Reached
        </h2>

        <p className="text-[#a0a0a0] mb-6">
          You've used your 30-second free trial. Sign in with Google to get an additional 30 seconds of voice chat time.
        </p>

        {remainingSeconds !== undefined && remainingSeconds > 0 && (
          <p className="text-sm text-[#a0a0a0] mb-4">
            Time used: {30 - remainingSeconds} seconds
          </p>
        )}

        <div className="space-y-3">
          {/* Google Sign In Button */}
          <Button
            onClick={handleGoogleSignIn}
            disabled={isLoading}
            variant="primary"
            className="w-full text-[#ececec] flex items-center justify-center gap-2"
          >
            {isLoading ? (
              'Redirecting...'
            ) : (
              <>
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                Continue with Google
              </>
            )}
          </Button>

          {/* Error Message */}
          {error && (
            <div className="p-3 bg-red-900/20 border border-red-900/50 rounded-lg">
              <p className="text-sm text-red-400">{error}</p>
            </div>
          )}

          {/* Info */}
          <div className="p-3 bg-[#1a1a1a] rounded-lg">
            <p className="text-xs text-[#a0a0a0] text-center">
              By signing in, you'll get an additional 30 seconds of free voice chat time.
            </p>
          </div>

          <Button
            onClick={onClose}
            variant="outline"
            className="w-full text-[#ececec]"
          >
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}