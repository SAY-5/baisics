import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { Suspense } from 'react';
import Link from 'next/link';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { matchTemplateToToolData, ToolSource } from '@/services/templateMatcher';
import { cloneStaticTemplate } from '@/services/programClone';
import { isEffectivelyPremium } from '@/lib/trial';
import { Sparkles, LayoutGrid, Upload, UtensilsCrossed, TrendingUp, ChevronRight } from 'lucide-react';
import FreestyleWorkoutButton from './FreestyleWorkoutButton';
import { CoachConnectedBanner } from '@/components/CoachConnectedBanner';

export const metadata: Metadata = {
  title: 'Your Dashboard | baisics',
};

interface DashboardPageProps {
  searchParams: Promise<{ claim?: string; personal?: string; coach_connected?: string }>;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const session = await auth();

  if (!session?.user?.id) {
    redirect('/auth/signin');
  }

  const params = await searchParams;
  const claimToken = params.claim;
  const coachConnected = params.coach_connected === 'true';

  // Check mode cookie in addition to ?personal=true query param
  const cookieStore = await cookies();
  const modeCookie = cookieStore.get('baisics-mode')?.value;
  const personalDashboard = params.personal === 'true' || modeCookie === 'consumer';
  let claimData: { source?: string; toolData?: Record<string, unknown> } | null = null;

  // Check if user is a coach and redirect to coach dashboard (unless personal=true)
  if (!personalDashboard) {
    const coachCheck = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { isCoach: true },
    });

    if (coachCheck?.isCoach) {
      redirect('/coach/dashboard');
    }
  }

  // Process pending claim if token provided
  if (claimToken) {
    const claim = await prisma.pendingClaim.findUnique({
      where: { token: claimToken },
    });

    if (claim && !claim.used && claim.expiresAt > new Date()) {
      // Mark claim as used
      await prisma.pendingClaim.update({
        where: { id: claim.id },
        data: { used: true },
      });

      claimData = {
        source: claim.source,
        toolData: claim.toolData as Record<string, unknown> | undefined,
      };
    }
  }

  // Get the latest program and user info
  const [latestProgram, user, programCount] = await Promise.all([
    prisma.program.findFirst({
      where: {
        createdBy: session.user.id,
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
      },
    }),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { isPremium: true, trialStartedAt: true, trialEndsAt: true },
    }),
    prisma.program.count({
      where: {
        createdBy: session.user.id,
        isTemplate: false,
      },
    }),
  ]);

  if (!latestProgram) {
    // No existing program - check if we have claim data for auto-assignment
    if (claimData) {
      // Match tool results to best template
      const match = matchTemplateToToolData(
        claimData.source as ToolSource,
        claimData.toolData
      );

      if (match) {
        // Clone the matched template for this user
        const result = await cloneStaticTemplate(match.template.id, session.user.id);

        if (result.success && result.programId) {
          // Redirect to new program with welcome state
          const welcomeParams = new URLSearchParams();
          welcomeParams.set('welcome', 'claim');
          welcomeParams.set('reason', encodeURIComponent(match.reason));
          welcomeParams.set('source', claimData.source || 'tool');
          redirect(`/dashboard/${result.programId}?${welcomeParams.toString()}`);
        }
      }

      // Fallback: redirect to /hi with prefill if clone fails
      const fallbackParams = new URLSearchParams();
      fallbackParams.set('source', claimData.source || 'unknown');
      if (claimData.toolData) {
        fallbackParams.set('prefill', encodeURIComponent(JSON.stringify(claimData.toolData)));
      }
      redirect(`/hi?${fallbackParams.toString()}`);
    }

    // No programs — compelling empty state
    return (
      <div className="min-h-screen bg-[#0F172A]">
        <Suspense fallback={null}>
          <CoachConnectedBanner />
        </Suspense>
        {/* Top accent bar */}
        <div className="h-1 bg-gradient-to-r from-[#FF6B6B] via-[#FF8E53] to-[#FF6B6B]" />

        <div className="max-w-5xl mx-auto px-4 py-16 sm:px-6">

          {/* Hero heading */}
          <div className="text-center mb-14">
            <p className="text-[#FF6B6B] font-mono text-xs uppercase tracking-widest mb-3">Welcome to baisics</p>
            <h1 className="text-4xl sm:text-5xl font-extrabold text-white leading-tight">
              Ready when you are.
            </h1>
            <p className="mt-4 text-lg text-[#94A3B8] max-w-xl mx-auto">
              You don&apos;t need a program to start. Log food and track macros right now — or build your custom program in 2 minutes.
            </p>
          </div>

          {/* Two-column layout: Start now vs Build a program */}
          <div className="grid lg:grid-cols-2 gap-6 mb-10">

            {/* Left: Works right now, no program needed */}
            <div className="bg-[#1E293B] rounded-2xl border border-[#334155] p-7">
              <p className="font-mono text-xs text-[#FF6B6B] uppercase tracking-widest mb-4">No program needed</p>
              <h2 className="text-xl font-bold text-white mb-5">Start tracking today</h2>

              <div className="space-y-3 mb-7">
                <Link
                  href="/nutrition"
                  className="flex items-center gap-4 p-4 bg-[#0F172A] rounded-xl border border-[#334155] hover:border-[#FF6B6B]/50 hover:bg-[#1E293B] transition-all group"
                >
                  <div className="w-10 h-10 bg-[#FF6B6B]/15 rounded-lg flex items-center justify-center flex-shrink-0">
                    <UtensilsCrossed className="w-5 h-5 text-[#FF6B6B]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-white text-sm">Log Food & Macros</p>
                    <p className="text-[#64748B] text-xs mt-0.5">Track calories, protein, carbs, fat — free forever</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#475569] group-hover:text-[#FF6B6B] transition-colors flex-shrink-0" />
                </Link>

                <Link
                  href="/nutrition"
                  className="flex items-center gap-4 p-4 bg-[#0F172A] rounded-xl border border-[#334155] hover:border-[#FF6B6B]/50 hover:bg-[#1E293B] transition-all group"
                >
                  <div className="w-10 h-10 bg-[#FF6B6B]/15 rounded-lg flex items-center justify-center flex-shrink-0">
                    <TrendingUp className="w-5 h-5 text-[#FF6B6B]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-white text-sm">See Your Nutrition History</p>
                    <p className="text-[#64748B] text-xs mt-0.5">Weekly trends, macro breakdowns, streaks</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#475569] group-hover:text-[#FF6B6B] transition-colors flex-shrink-0" />
                </Link>

                <FreestyleWorkoutButton />
              </div>

              {/* Mini dashboard preview — placeholder stats */}
              <div className="rounded-xl bg-[#0F172A] border border-[#334155] p-4">
                <p className="text-[#475569] font-mono text-[10px] uppercase tracking-wider mb-3">Your dashboard will look like this</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Calories', value: '2,140', unit: 'kcal', color: '#FF6B6B' },
                    { label: 'Protein', value: '164', unit: 'g', color: '#34D399' },
                    { label: 'Workouts', value: '12', unit: 'this month', color: '#60A5FA' },
                  ].map((stat) => (
                    <div key={stat.label} className="text-center p-2 bg-[#1E293B] rounded-lg">
                      <p className="font-bold text-lg" style={{ color: stat.color }}>{stat.value}</p>
                      <p className="text-[10px] text-[#64748B]">{stat.unit}</p>
                      <p className="text-[9px] text-[#475569] mt-0.5">{stat.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Build a program */}
            <div className="bg-[#1E293B] rounded-2xl border border-[#334155] p-7 flex flex-col">
              <p className="font-mono text-xs text-[#FF6B6B] uppercase tracking-widest mb-4">Get a custom program</p>
              <h2 className="text-xl font-bold text-white mb-2">Built for you in 2 minutes</h2>
              <p className="text-[#64748B] text-sm mb-6">
                Tell us your schedule, goals, and equipment. We&apos;ll build a full program with workouts, progression, and macro targets — free.
              </p>

              {/* Primary CTA */}
              <Link
                href="/hi"
                className="flex items-center justify-center gap-2.5 w-full py-4 px-5 bg-[#FF6B6B] hover:bg-[#EF5350] text-white font-bold rounded-xl transition-all shadow-lg shadow-[#FF6B6B]/25 hover:shadow-[#FF6B6B]/40 hover:-translate-y-0.5 mb-3"
              >
                <Sparkles className="w-5 h-5" />
                Create with AI
              </Link>

              {/* Secondary CTAs */}
              <div className="grid grid-cols-2 gap-3 mb-6">
                <Link
                  href="/templates"
                  className="flex flex-col items-center gap-1.5 py-4 px-3 bg-[#0F172A] border border-[#334155] hover:border-[#94A3B8] text-white hover:bg-[#1E293B] font-medium rounded-xl transition-all text-center"
                >
                  <LayoutGrid className="w-5 h-5 text-[#94A3B8]" />
                  <span className="text-sm">Browse Templates</span>
                </Link>
                <Link
                  href="/create"
                  className="flex flex-col items-center gap-1.5 py-4 px-3 bg-[#0F172A] border border-[#334155] hover:border-[#94A3B8] text-white hover:bg-[#1E293B] font-medium rounded-xl transition-all text-center"
                >
                  <Upload className="w-5 h-5 text-[#94A3B8]" />
                  <span className="text-sm">Import Your Own</span>
                </Link>
              </div>

              {/* What you get callout */}
              <div className="mt-auto pt-4 border-t border-[#334155]">
                <p className="text-[#475569] text-xs mb-3 font-mono uppercase tracking-wider">Your program includes</p>
                <ul className="space-y-1.5">
                  {[
                    'Workouts with sets, reps & progression',
                    'Macro & calorie targets for your goal',
                    'Structured phases & deload weeks',
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2 text-sm text-[#94A3B8]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#FF6B6B] flex-shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Bottom strip: free tier assurance */}
          <div className="text-center">
            <p className="text-[#475569] text-sm">
              Food logging and workout tracking are{' '}
              <span className="text-[#FF6B6B] font-semibold">always free</span>
              {' '}— no program required.
            </p>
          </div>

        </div>
      </div>
    );
  }

  // Free tier: if user already has a program and tries to claim another via token,
  // redirect to current program with upgrade prompt
  if (claimData && user && !isEffectivelyPremium(user) && programCount > 0) {
    redirect(`/dashboard/${latestProgram.id}?upgrade_prompt=program_limit`);
  }

  // Redirect to the latest program (preserve coach_connected so the banner survives)
  const redirectQuery = coachConnected ? '?coach_connected=true' : '';
  redirect(`/dashboard/${latestProgram.id}${redirectQuery}`);
}
