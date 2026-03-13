'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';

interface StreakGap {
  missedDays: string[]; // YYYY-MM-DD strings
  streakBeforeGap: number;
  canRevive: boolean;
}

/**
 * Parse a YYYY-MM-DD string to a Date at midnight local time.
 * NEVER use new Date("YYYY-MM-DD") — it parses as UTC and shifts dates in US timezones.
 */
function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function StreakRevivalBanner() {
  const [gap, setGap] = useState<StreakGap | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/streak')
      .then(r => r.json())
      .then(data => {
        setGap(data.gap);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading || !gap || !gap.canRevive) return null;

  const missedCount = gap.missedDays.length;

  return (
    <div className="mb-4 rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-4">
      <div className="flex items-start gap-3">
        <span className="text-2xl flex-shrink-0">⏰</span>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-[#0F172A] text-sm">
            Your {gap.streakBeforeGap}-day streak is waiting
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            You missed {missedCount} day{missedCount > 1 ? 's' : ''}.
            Did you make a healthy choice? Log it to revive your streak.
          </p>

          <div className="flex flex-wrap gap-2 mt-3">
            {gap.missedDays.map(dateStr => {
              const date = parseLocalDate(dateStr);
              return (
                <Link
                  key={dateStr}
                  href={`/nutrition?date=${dateStr}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-200 hover:border-[#FF6B6B] hover:bg-[#FFE5E5] transition-colors text-xs font-medium text-[#0F172A]"
                >
                  <span className="text-amber-500">○</span>
                  {format(date, 'EEE, MMM d')}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
