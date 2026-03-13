'use client';

import { useState, useEffect } from 'react';
import { NutritionTargetsModal } from '@/components/nutrition/NutritionTargetsModal';

interface NutritionGoalsPromptProps {
  programId: string;
  programName?: string;
}

const DISMISS_KEY_PREFIX = 'nutrition_goals_dismissed_';

export function NutritionGoalsPrompt({ programId, programName }: NutritionGoalsPromptProps) {
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    const dismissKey = DISMISS_KEY_PREFIX + programId;
    if (localStorage.getItem(dismissKey)) {
      setLoading(false);
      return;
    }

    fetch('/api/nutrition-plan')
      .then(r => r.json())
      .then(data => {
        if (data.isDefault) {
          setShow(true);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [programId]);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY_PREFIX + programId, 'true');
    setShow(false);
  };

  const handleSaved = () => {
    setModalOpen(false);
    dismiss();
  };

  if (loading || !show) return null;

  return (
    <>
      <div className="mb-4 rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 to-white p-4">
        <div className="flex items-start gap-3">
          <span className="text-2xl flex-shrink-0">🎯</span>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-[#0F172A] text-sm">
              Set nutrition targets{programName ? ` for ${programName}` : ''}?
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Your program is ready but has no nutrition goals.
              Set targets to get the most out of your training.
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              <button
                onClick={() => setModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF6B6B] hover:bg-[#EF5350] text-white text-xs font-semibold transition-colors"
              >
                Set targets
              </button>
              <button
                onClick={dismiss}
                className="inline-flex items-center px-4 py-2 rounded-lg bg-white border border-gray-200 hover:bg-gray-50 text-xs font-medium text-[#64748B] transition-colors"
              >
                Skip for now
              </button>
            </div>
          </div>
        </div>
      </div>

      <NutritionTargetsModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
      />
    </>
  );
}
