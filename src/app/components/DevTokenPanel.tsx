'use client';

import { useState } from 'react';
import { Button } from './ui/Button';

interface DevTokenPanelProps {
  isOpen: boolean;
  onClose: () => void;
  currentTokens: number;
  tokenLimit: number;
  onAddTokens: (amount: number) => void;
  onReset: () => void;
}

export function DevTokenPanel({
  isOpen,
  onClose,
  currentTokens,
  tokenLimit,
  onAddTokens,
  onReset
}: DevTokenPanelProps) {
  const [customAmount, setCustomAmount] = useState<string>('1000');

  if (!isOpen) return null;

  const handleAddCustom = () => {
    const amount = parseInt(customAmount);
    if (!isNaN(amount) && amount >= 1000 && amount <= 500000) {
      onAddTokens(amount);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />

      {/* Panel */}
      <div className="relative bg-[#1a1a1a] border-2 border-red-500 rounded-lg p-6 max-w-md w-full mx-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-red-400">
            DEV: Token Control Panel
          </h2>
          <button
            onClick={onClose}
            className="text-[#a0a0a0] hover:text-[#ececec] text-2xl leading-none"
          >
            ×
          </button>
        </div>

        {/* Current Usage */}
        <div className="bg-[#2f2f2f] border border-[#404040] rounded-lg p-4 mb-6">
          <p className="text-sm text-[#a0a0a0] mb-1">Current Usage</p>
          <p className="text-2xl font-bold text-[#ececec]">
            {currentTokens.toLocaleString()} / {tokenLimit.toLocaleString()}
          </p>
          <div className="w-full bg-[#404040] rounded-full h-2 mt-2">
            <div
              className="bg-red-500 h-2 rounded-full transition-all"
              style={{ width: `${Math.min((currentTokens / tokenLimit) * 100, 100)}%` }}
            />
          </div>
        </div>

        {/* Custom Amount Input */}
        <div className="mb-4">
          <label className="text-sm text-[#a0a0a0] mb-2 block">
            Custom Amount (1k - 500k)
          </label>
          <div className="flex gap-2">
            <input
              type="number"
              value={customAmount}
              onChange={(e) => setCustomAmount(e.target.value)}
              min="1000"
              max="500000"
              step="1000"
              className="flex-1 px-4 py-2 bg-[#2f2f2f] border border-[#404040] rounded-lg text-[#ececec] placeholder-[#606060] focus:outline-none focus:border-red-500 transition-colors"
              placeholder="Enter amount..."
            />
            <Button
              onClick={handleAddCustom}
              variant="primary"
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Add
            </Button>
          </div>
        </div>

        {/* Quick Add Buttons */}
        <div className="mb-6">
          <p className="text-sm text-[#a0a0a0] mb-2">Quick Add</p>
          <div className="grid grid-cols-4 gap-2">
            <Button
              onClick={() => onAddTokens(1000)}
              variant="outline"
              className="text-[#ececec] hover:bg-red-900/20 hover:border-red-500"
            >
              +1k
            </Button>
            <Button
              onClick={() => onAddTokens(5000)}
              variant="outline"
              className="text-[#ececec] hover:bg-red-900/20 hover:border-red-500"
            >
              +5k
            </Button>
            <Button
              onClick={() => onAddTokens(10000)}
              variant="outline"
              className="text-[#ececec] hover:bg-red-900/20 hover:border-red-500"
            >
              +10k
            </Button>
            <Button
              onClick={() => onAddTokens(50000)}
              variant="outline"
              className="text-[#ececec] hover:bg-red-900/20 hover:border-red-500"
            >
              +50k
            </Button>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <Button
            onClick={onReset}
            variant="outline"
            className="flex-1 text-red-400 border-red-500 hover:bg-red-900/20"
          >
            Reset to 0
          </Button>
          <Button
            onClick={onClose}
            variant="primary"
            className="flex-1 bg-[#404040] hover:bg-[#505050] text-[#ececec]"
          >
            Close
          </Button>
        </div>

        {/* Warning */}
        <p className="text-xs text-red-400 mt-4 text-center">
          DEV ONLY - Updates database immediately
        </p>
      </div>
    </div>
  );
}
