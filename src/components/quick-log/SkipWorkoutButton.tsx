'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const SKIP_REASONS = [
  { value: 'rest_day', label: 'Rest day' },
  { value: 'sick', label: 'Feeling sick' },
  { value: 'active_recovery', label: 'Active recovery' },
  { value: 'life', label: 'Life happened' },
  { value: 'other', label: 'Other' },
];

interface SkipWorkoutButtonProps {
  workoutId: string;
  workoutName: string;
  variant?: 'button' | 'link';
  onSuccess?: (data: SkipResponse) => void;
  onError?: (error: string) => void;
}

interface SkipResponse {
  success: boolean;
  alreadySkipped?: boolean;
  workoutLog?: {
    id: string;
    workoutId: string;
    workoutName: string;
    status: string;
    skippedAt?: string;
  };
  message: string;
}

type ButtonState = 'idle' | 'confirming' | 'loading' | 'success' | 'error';

export function SkipWorkoutButton({ workoutId, workoutName, variant = 'link', onSuccess, onError }: SkipWorkoutButtonProps) {
  const [state, setState] = useState<ButtonState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<string>('');

  const isLink = variant === 'link';

  const handleClick = () => {
    if (state === 'idle') {
      setState('confirming');
    }
  };

  const handleConfirm = async () => {
    if (state !== 'confirming') return;

    setState('loading');
    setError(null);

    try {
      const response = await fetch('/api/workout-logs/quick-log', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workoutId, reason: reason || undefined }),
      });

      if (!response.ok) {
        let serverMessage = 'Failed to skip workout';
        try {
          const data = await response.json();
          serverMessage = data.error || serverMessage;
        } catch {
          // non-JSON error response
        }
        throw new Error(serverMessage);
      }

      const data = await response.json();

      setState('success');
      onSuccess?.(data);

      setTimeout(() => {
        setState('idle');
      }, 3000);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to skip workout';
      setError(errorMessage);
      setState('error');
      onError?.(errorMessage);

      setTimeout(() => {
        setState('idle');
        setError(null);
      }, 3000);
    }
  };

  const handleCancel = () => {
    setState('idle');
    setReason('');
  };

  // Link variant (inline text button)
  if (isLink) {
    return (
      <span className="inline">
        <AnimatePresence mode="wait">
          {state === 'idle' && (
            <motion.button
              key="idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={handleClick}
              className="text-[#94A3B8] hover:text-[#64748B] hover:underline"
              aria-label={`Skip ${workoutName}`}
            >
              skip today
            </motion.button>
          )}

          {state === 'confirming' && (
            <motion.span
              key="confirming"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="inline-flex flex-wrap items-center gap-2"
            >
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="text-sm border border-[#E2E8F0] rounded-lg px-2 py-1 text-[#0F172A] focus:outline-none focus:border-[#94A3B8] bg-white"
              >
                <option value="">reason (optional)</option>
                {SKIP_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
              <button
                onClick={handleConfirm}
                className="text-sm font-semibold text-[#64748B] hover:underline"
              >
                confirm skip
              </button>
              <button
                onClick={handleCancel}
                className="text-sm text-[#94A3B8] hover:underline"
              >
                cancel
              </button>
            </motion.span>
          )}

          {state === 'loading' && (
            <motion.span
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="inline-flex items-center gap-1.5 text-[#94A3B8] text-sm"
            >
              <motion.span
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                className="inline-block w-3.5 h-3.5 border-2 border-[#94A3B8] border-t-transparent rounded-full"
              />
              skipping...
            </motion.span>
          )}

          {state === 'success' && (
            <motion.span
              key="success"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, type: 'spring', stiffness: 200 }}
              className="text-sm text-[#64748B]"
            >
              skipped. rest up!
            </motion.span>
          )}

          {state === 'error' && (
            <motion.span
              key="error"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="text-sm text-[#EF4444]"
            >
              {error || 'failed'}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    );
  }

  // Button variant
  return (
    <div className="relative">
      <AnimatePresence mode="wait">
        {state === 'idle' && (
          <motion.button
            key="idle"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            onClick={handleClick}
            className="inline-flex items-center justify-center gap-2 px-6 py-4 bg-white text-[#64748B] font-semibold rounded-xl border-2 border-[#E2E8F0] hover:border-[#94A3B8] hover:text-[#475569] transition-all duration-200"
            aria-label={`Skip ${workoutName}`}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
            </svg>
            Skip Today
          </motion.button>
        )}

        {state === 'confirming' && (
          <motion.div
            key="confirming"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="flex flex-col gap-2"
          >
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="text-sm border-2 border-[#E2E8F0] rounded-xl px-3 py-2 text-[#0F172A] focus:outline-none focus:border-[#94A3B8] bg-white"
            >
              <option value="">Reason (optional)</option>
              {SKIP_REASONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <button
                onClick={handleConfirm}
                className="inline-flex items-center justify-center gap-2 px-5 py-4 bg-[#64748B] text-white font-semibold rounded-xl hover:bg-[#475569] transition-all duration-200"
              >
                Confirm Skip
              </button>
              <button
                onClick={handleCancel}
                className="inline-flex items-center justify-center px-4 py-4 bg-white text-[#64748B] font-medium rounded-xl border-2 border-[#E2E8F0] hover:border-[#94A3B8] transition-all duration-200"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        )}

        {state === 'loading' && (
          <motion.div
            key="loading"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="inline-flex items-center justify-center gap-2 px-6 py-4 bg-[#F1F5F9] text-[#64748B] font-semibold rounded-xl"
          >
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
              className="w-5 h-5 border-2 border-[#64748B] border-t-transparent rounded-full"
            />
            Skipping...
          </motion.div>
        )}

        {state === 'success' && (
          <motion.div
            key="success"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.3, type: 'spring', stiffness: 200 }}
            className="inline-flex items-center justify-center gap-2 px-6 py-4 bg-[#F1F5F9] text-[#64748B] font-semibold rounded-xl"
          >
            Skipped. Rest up!
          </motion.div>
        )}

        {state === 'error' && (
          <motion.div
            key="error"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="inline-flex items-center justify-center gap-2 px-6 py-4 bg-[#EF4444] text-white font-semibold rounded-xl"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
            {error || 'Error'}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
