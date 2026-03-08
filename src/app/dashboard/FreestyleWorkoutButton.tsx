'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dumbbell, ChevronRight, Loader2 } from 'lucide-react';

export default function FreestyleWorkoutButton() {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleClick = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/workout/freestyle', { method: 'POST' });
      if (!res.ok) throw new Error('Failed to start freestyle workout');
      const data = await res.json();
      router.push(`/workout/freestyle/${data.workoutLogId}`);
    } catch {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      className="w-full flex items-center gap-4 p-4 bg-[#0F172A] rounded-xl border border-[#334155] hover:border-[#FF6B6B]/50 hover:bg-[#1E293B] transition-all group disabled:opacity-60 disabled:cursor-wait"
    >
      <div className="w-10 h-10 bg-[#FF6B6B]/15 rounded-lg flex items-center justify-center flex-shrink-0">
        {loading ? <Loader2 className="w-5 h-5 text-[#FF6B6B] animate-spin" /> : <Dumbbell className="w-5 h-5 text-[#FF6B6B]" />}
      </div>
      <div className="flex-1 min-w-0 text-left">
        <p className="font-semibold text-white text-sm">Log a Freestyle Workout</p>
        <p className="text-[#64748B] text-xs mt-0.5">Record any session — no program required</p>
      </div>
      <ChevronRight className="w-4 h-4 text-[#475569] group-hover:text-[#FF6B6B] transition-colors flex-shrink-0" />
    </button>
  );
}
