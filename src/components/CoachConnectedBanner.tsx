'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { CheckCircle2, X } from 'lucide-react';

// Renders a one-time success banner after a client accepts a coach invite.
// /coach/invite/[token]/page.tsx redirects here with ?coach_connected=true on accept.
// We fetch the new coach's name once, then strip the query param so a refresh
// doesn't keep showing the banner.
export function CoachConnectedBanner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const visible = searchParams.get('coach_connected') === 'true';

  const [coachName, setCoachName] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!visible || dismissed) return;

    fetch('/api/me/coach')
      .then((r) => r.json())
      .then((data) => {
        if (data?.coach?.name) setCoachName(data.coach.name);
      })
      .catch(() => {
        // Non-fatal — fall back to generic copy
      });
  }, [visible, dismissed]);

  const handleDismiss = () => {
    setDismissed(true);
    // Strip the query so refresh doesn't reshow the banner.
    const params = new URLSearchParams(searchParams.toString());
    params.delete('coach_connected');
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  };

  if (!visible || dismissed) return null;

  return (
    <div className="fixed top-4 inset-x-4 sm:inset-x-auto sm:right-4 sm:max-w-md z-50">
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 shadow-lg flex items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
        <div className="flex-1">
          <p className="font-semibold text-emerald-900">
            You&apos;re connected!
          </p>
          <p className="text-sm text-emerald-800 mt-0.5">
            {coachName
              ? `${coachName} can now see your workouts and assign you programs.`
              : 'Your coach can now see your workouts and assign you programs.'}
          </p>
        </div>
        <button
          onClick={handleDismiss}
          aria-label="Dismiss"
          className="text-emerald-700 hover:text-emerald-900 transition-colors flex-shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
