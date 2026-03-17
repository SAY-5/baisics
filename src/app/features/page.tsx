'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Header from '@/components/Header';

// How It Works — workflow-based feature page (v2a style guide)

const NUTRITION_FEATURES = [
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
      </svg>
    ),
    title: 'Smart Search',
    desc: 'Type a few letters, pick your food. Verified data, real serving sizes.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
      </svg>
    ),
    title: 'Barcode Scanning',
    desc: 'Scan the package. Done.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
    title: 'Nutrition Label Scanning',
    desc: 'Snap a photo of the label. AI reads the macros for you.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
      </svg>
    ),
    title: 'Food Staples',
    desc: 'One-tap repeat foods. Your usual breakfast in two seconds.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
      </svg>
    ),
    title: 'MFP Screenshot Import',
    desc: 'Screenshot your MyFitnessPal diary. Drop it in. AI parses every entry.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
      </svg>
    ),
    title: 'Recipe URL Import',
    desc: 'Paste any recipe link. Get a full macro breakdown instantly.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
      </svg>
    ),
    title: 'Custom Foods',
    desc: 'Can\'t find it? Create your own entry in seconds.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
      </svg>
    ),
    title: 'Macros Are Free',
    desc: 'Calorie and macro tracking is core to your health. It\'s free. Always.',
  },
];

const TRAINING_FEATURES = [
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
      </svg>
    ),
    title: 'AI Program Builder',
    desc: 'Tell it your goals, schedule, and equipment. Get a real program in minutes.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
      </svg>
    ),
    title: 'Phases & Nutrition Targets',
    desc: 'Your program evolves. Macros adjust with each phase automatically.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
      </svg>
    ),
    title: 'Workout Logging',
    desc: 'Track sets, reps, and weight. See your PRs and last session right there.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
      </svg>
    ),
    title: 'Off-Script & Freestyle',
    desc: 'Went rogue at the gym? Log it anyway. Every rep counts.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
      </svg>
    ),
    title: 'Exercise Library',
    desc: '500+ exercises with demos and muscle targeting. Find what you need.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
      </svg>
    ),
    title: 'Program Import & Upload',
    desc: 'Already have a program? Paste it, upload it, or talk through it.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
      </svg>
    ),
    title: 'Gym Buddy',
    desc: 'AI trainer in your pocket. Form checks, exercise swaps, real answers.',
  },
];

const CONSISTENCY_FEATURES = [
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
      </svg>
    ),
    title: 'No-Anxiety Streaks',
    desc: 'Miss a day? You get 7 days to fill it in. No reset. No guilt trip.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    title: 'Vibe Checks',
    desc: 'Rate your sleep, stress, and energy. That counts as showing up.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
      </svg>
    ),
    title: 'Recovery Screens',
    desc: 'Been away a while? We ask what changed, not why you failed.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
      </svg>
    ),
    title: 'Gentle Nudges',
    desc: 'A quiet email if you go missing. Not a guilt trip. Just a check-in.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
      </svg>
    ),
    title: 'Weekly Adherence',
    desc: '5 of 7 days is a great week. We measure the week, not the day.',
  },
  {
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
    title: 'Progress Photos & Check-ins',
    desc: 'See your transformation over time. We celebrate progress, not perfection.',
  },
];

export default function FeaturesPage() {
  const router = useRouter();
  const { data: session } = useSession();

  const handleGetStarted = () => {
    router.push('/hi');
  };

  return (
    <>
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800;900&family=Space+Mono:wght@400;700&display=swap');

        .features-page {
          --color-white: #FFFFFF;
          --color-gray-50: #F8FAFC;
          --color-gray-100: #F1F5F9;
          --color-gray-200: #E2E8F0;
          --color-gray-400: #94A3B8;
          --color-gray-500: #64748B;
          --color-gray-600: #475569;
          --color-navy: #0F172A;
          --color-navy-light: #1E293B;
          --color-coral: #FF6B6B;
          --color-coral-dark: #EF5350;
          --color-coral-light: #FFE5E5;

          font-family: 'Outfit', sans-serif;
          background-color: var(--color-white);
          color: var(--color-navy);
        }

        .font-mono {
          font-family: 'Space Mono', monospace;
        }

        @keyframes fadeInUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .animate-in {
          animation: fadeInUp 0.5s ease-out forwards;
        }

        .stagger-1 { animation-delay: 0.1s; opacity: 0; }
        .stagger-2 { animation-delay: 0.2s; opacity: 0; }
        .stagger-3 { animation-delay: 0.3s; opacity: 0; }
      `}</style>

      <div className="features-page min-h-screen">
        <Header />

        {/* Hero */}
        <section className="pt-32 pb-16 px-6 relative overflow-hidden bg-gradient-to-b from-white via-[var(--color-gray-50)] to-white">
          <div className="absolute top-0 right-0 w-96 h-96 bg-[var(--color-coral)]/20 rounded-full blur-3xl"></div>
          <div className="absolute bottom-0 left-0 w-[32rem] h-[32rem] bg-[var(--color-navy)]/10 rounded-full blur-3xl"></div>

          <div className="max-w-4xl mx-auto text-center relative z-10">
            <div className="inline-block px-4 py-2 bg-[var(--color-coral-light)] rounded-full mb-6 animate-in stagger-1">
              <span className="text-sm font-semibold text-[var(--color-coral)]">How it actually works</span>
            </div>

            <h1 className="text-5xl sm:text-6xl font-extrabold leading-[1.1] tracking-tight text-[var(--color-navy)] animate-in stagger-1">
              Built for people who{' '}
              <span className="bg-gradient-to-r from-[var(--color-coral)] to-[var(--color-coral-dark)] bg-clip-text text-transparent">
                have a life
              </span>
            </h1>

            <p className="mt-6 text-xl text-[var(--color-gray-600)] leading-relaxed font-medium animate-in stagger-2 max-w-2xl mx-auto">
              Most fitness apps are built for people who never miss a day. This one is built for people who do.
            </p>
          </div>
        </section>

        {/* Section 1: Nutrition */}
        <section className="py-20 px-6 bg-[var(--color-gray-50)]">
          <div className="max-w-5xl mx-auto">
            <div className="max-w-3xl mb-14">
              <p className="text-sm font-bold text-[var(--color-coral)] uppercase tracking-widest mb-4 font-mono">Nutrition</p>
              <h2 className="text-4xl sm:text-5xl font-extrabold text-[var(--color-navy)] leading-[1.1] mb-5">
                Food that tracks along with your life.
              </h2>
              <p className="text-xl text-[var(--color-gray-600)] leading-relaxed">
                Logging should take 30 seconds. Your food tracker keeps up with you, not the other way around.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {NUTRITION_FEATURES.map((f) => (
                <div key={f.title} className="flex gap-4 items-start p-5 rounded-2xl bg-white border border-[var(--color-gray-200)] hover:border-[var(--color-coral)]/30 hover:shadow-md transition-all duration-200">
                  <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-[var(--color-coral-light)] flex items-center justify-center text-[var(--color-coral)]">
                    {f.icon}
                  </div>
                  <div>
                    <h3 className="font-bold text-[var(--color-navy)] mb-1">{f.title}</h3>
                    <p className="text-sm text-[var(--color-gray-500)] leading-relaxed">{f.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 2: Training */}
        <section className="py-20 px-6">
          <div className="max-w-5xl mx-auto">
            <div className="max-w-3xl mb-14">
              <p className="text-sm font-bold text-[var(--color-coral)] uppercase tracking-widest mb-4 font-mono">Training</p>
              <h2 className="text-4xl sm:text-5xl font-extrabold text-[var(--color-navy)] leading-[1.1] mb-5">
                Your program follows your lead.
              </h2>
              <p className="text-xl text-[var(--color-gray-600)] leading-relaxed">
                The program builds around you so you can build the life and body you want.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {TRAINING_FEATURES.map((f) => (
                <div key={f.title} className="flex gap-4 items-start p-5 rounded-2xl bg-[var(--color-gray-50)] border border-[var(--color-gray-200)] hover:border-[var(--color-coral)]/30 hover:shadow-md transition-all duration-200">
                  <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-[var(--color-coral-light)] flex items-center justify-center text-[var(--color-coral)]">
                    {f.icon}
                  </div>
                  <div>
                    <h3 className="font-bold text-[var(--color-navy)] mb-1">{f.title}</h3>
                    <p className="text-sm text-[var(--color-gray-500)] leading-relaxed">{f.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: Consistency */}
        <section className="py-20 px-6 bg-[var(--color-gray-50)]">
          <div className="max-w-5xl mx-auto">
            <div className="max-w-3xl mb-14">
              <p className="text-sm font-bold text-[var(--color-coral)] uppercase tracking-widest mb-4 font-mono">Consistency</p>
              <h2 className="text-4xl sm:text-5xl font-extrabold text-[var(--color-navy)] leading-[1.1] mb-5">
                Stay in the game.
              </h2>
              <p className="text-xl text-[var(--color-gray-600)] leading-relaxed">
                Showing up is the whole game. Everything else follows.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {CONSISTENCY_FEATURES.map((f) => (
                <div key={f.title} className="flex gap-4 items-start p-5 rounded-2xl bg-white border border-[var(--color-gray-200)] hover:border-[var(--color-coral)]/30 hover:shadow-md transition-all duration-200">
                  <div className="flex-shrink-0 w-10 h-10 rounded-xl bg-[var(--color-coral-light)] flex items-center justify-center text-[var(--color-coral)]">
                    {f.icon}
                  </div>
                  <div>
                    <h3 className="font-bold text-[var(--color-navy)] mb-1">{f.title}</h3>
                    <p className="text-sm text-[var(--color-gray-500)] leading-relaxed">{f.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Built Different — Philosophy */}
        <section className="py-20 px-6">
          <div className="max-w-4xl mx-auto text-center">
            <h2 className="text-3xl sm:text-4xl font-bold text-[var(--color-navy)] mb-4">
              Built Different
            </h2>
            <p className="text-lg text-[var(--color-gray-500)] mb-12 max-w-2xl mx-auto">
              Most fitness apps accidentally teach all-or-nothing thinking. We are explicitly built against it.
            </p>
            <div className="grid md:grid-cols-3 gap-8">
              <div className="p-6">
                <div className="w-14 h-14 mx-auto mb-4 rounded-xl bg-[var(--color-coral-light)] flex items-center justify-center">
                  <svg className="w-7 h-7 text-[var(--color-coral)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                </div>
                <h3 className="text-lg font-bold text-[var(--color-navy)] mb-2">Deprogramming, Not Programming</h3>
                <p className="text-[var(--color-gray-500)]">Before someone can build good habits, they may need to unlearn bad expectations. We are designed for that unlearning.</p>
              </div>
              <div className="p-6">
                <div className="w-14 h-14 mx-auto mb-4 rounded-xl bg-[var(--color-coral-light)] flex items-center justify-center">
                  <svg className="w-7 h-7 text-[var(--color-coral)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <h3 className="text-lg font-bold text-[var(--color-navy)] mb-2">Long Game Thinking</h3>
                <p className="text-[var(--color-gray-500)]">Fitness is a lifetime project. We build tools for years of consistency, not weeks of motivation.</p>
              </div>
              <div className="p-6">
                <div className="w-14 h-14 mx-auto mb-4 rounded-xl bg-[var(--color-coral-light)] flex items-center justify-center">
                  <svg className="w-7 h-7 text-[var(--color-coral)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                </div>
                <h3 className="text-lg font-bold text-[var(--color-navy)] mb-2">The Free Tier Is a Promise</h3>
                <p className="text-[var(--color-gray-500)]">If it is core to your health, it is free. Macros, workout logging, progress tracking. No paywall on the essentials.</p>
              </div>
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="py-20 px-6 bg-[var(--color-navy)]">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-3xl sm:text-4xl font-bold text-white mb-6">
              Ready to start?
            </h2>
            <p className="text-xl text-[var(--color-gray-400)] mb-10">
              Get a personalized program in 2 minutes. Free.
            </p>
            <div className="flex flex-col sm:flex-row gap-5 justify-center items-center">
              <button
                onClick={handleGetStarted}
                className="px-12 py-5 text-lg font-bold text-white bg-[var(--color-coral)] rounded-xl hover:bg-[var(--color-coral-dark)] transition-all shadow-xl shadow-[var(--color-coral)]/40"
              >
                Get Started Free
              </button>
              <Link
                href="/templates"
                className="px-12 py-5 text-lg font-semibold text-white border-2 border-white rounded-xl hover:bg-white hover:text-[var(--color-navy)] transition-all"
              >
                Browse Templates
              </Link>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="py-16 px-6 bg-[var(--color-gray-50)] border-t border-[var(--color-gray-200)]">
          <div className="max-w-6xl mx-auto">
            <div className="flex flex-col md:flex-row justify-between items-center gap-6">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-[var(--color-coral)] rounded-lg flex items-center justify-center">
                  <span className="text-white font-bold text-sm">B</span>
                </div>
                <span className="font-bold text-xl text-[var(--color-navy)]">baisics</span>
              </div>

              <nav className="flex gap-8">
                <Link href="/" className="text-sm text-[var(--color-gray-500)] hover:text-[var(--color-navy)] transition-colors">Home</Link>
                <Link href="/templates" className="text-sm text-[var(--color-gray-500)] hover:text-[var(--color-navy)] transition-colors">Templates</Link>
                <Link href="/coaches" className="text-sm text-[var(--color-gray-500)] hover:text-[var(--color-navy)] transition-colors">Coaches</Link>
                <Link href="/blog" className="text-sm text-[var(--color-gray-500)] hover:text-[var(--color-navy)] transition-colors">Blog</Link>
                <Link href="/privacy" className="text-sm text-[var(--color-gray-500)] hover:text-[var(--color-navy)] transition-colors">Privacy</Link>
              </nav>

              <p className="text-sm text-[var(--color-gray-400)]">&copy; {new Date().getFullYear()} baisics. All rights reserved.</p>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}
