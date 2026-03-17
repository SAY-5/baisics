import { Metadata } from 'next'
import Link from 'next/link'
import MainLayout from '@/app/components/layouts/MainLayout'

export const metadata: Metadata = {
  title: 'The Free Tier Promise | Baisics',
  description: 'If it\'s core to your success, it\'s free. If it\'s convenient to your experience, it\'s paid. Our public commitment to keeping the things that matter free.',
  openGraph: {
    title: 'The Free Tier Promise | Baisics',
    description: 'If it\'s core to your success, it\'s free. If it\'s convenient to your experience, it\'s paid.',
    url: 'https://baisics.app/promise',
  },
}

const FREE_FEATURES = [
  {
    title: 'Macro tracking and calorie awareness',
    description: 'Seeing what you eat is step one. It was always going to be free.',
  },
  {
    title: 'Workout logging',
    description: 'You did the work. The least we can do is let you record it.',
  },
  {
    title: 'Nutrition search and food logging',
    description: 'Find what you ate, log it, move on. No upgrade prompts between you and a bowl of rice.',
  },
  {
    title: 'Streak tracking',
    description: 'Your streak measures whether you showed up — not whether you performed perfectly. A vibe check counts the same as a full food log.',
  },
  {
    title: 'Vibe checks and self-reporting',
    description: 'Sometimes you just want to check in. "Sleep was bad, stress was high, I ate okay." That\'s a healthful choice. It counts.',
  },
  {
    title: 'Progress visibility',
    description: 'You can\'t course-correct what you can\'t see. Your data, your trends, your trajectory — visible, always.',
  },
  {
    title: 'Staples',
    description: 'Your go-to foods, saved for fast logging. Because nobody wants to search for "oatmeal" for the 47th time.',
  },
]

const PAID_FEATURES = [
  {
    title: 'AI-powered features',
    description: 'Smart suggestions, deeper insights, pattern recognition. The AI does in seconds what you could do in minutes with your own data. A time-saver, not a gatekeeper.',
  },
  {
    title: 'Advanced analytics and trends',
    description: 'Longer time horizons, cross-variable analysis, the kind of charts that make data nerds happy. Useful. Not essential.',
  },
  {
    title: 'Time-saving conveniences',
    description: 'Bulk operations, data export, shortcuts for power users. If you\'re logging every day, these make life easier. If you\'re just getting started, you won\'t miss them.',
  },
  {
    title: 'Premium integrations',
    description: 'Connections to other services and platforms. Nice to have. Not required.',
  },
]

const COMMITMENTS = [
  {
    bold: 'We will never gate the things that actually matter.',
    rest: 'Tracking your food, logging your workouts, seeing your progress — these are health outcomes, not premium features. They stay free. Period.',
  },
  {
    bold: 'We will never use dark patterns to push upgrades.',
    rest: 'No countdown timers. No "limited time offers." No guilt-driven copy. If you upgrade, it\'s because you wanted to, not because we wore you down.',
  },
  {
    bold: 'We will never make you close the same upsell modal twice.',
    rest: 'If you say no, we hear you. The answer is respected. Gone.',
  },
  {
    bold: 'We will never force a trial you didn\'t ask for.',
    rest: 'No surprise charges. No "your free trial is ending!" emails for a trial you never started.',
  },
  {
    bold: 'We will never make the free experience feel broken on purpose.',
    rest: 'Some apps cripple the free tier so the upgrade feels like relief. The free tier is a real product. It works. It\'s complete for what it does.',
  },
]

export default function PromisePage() {
  return (
    <MainLayout>
      <div
        className="promise-page"
        style={{
          '--color-white': '#FFFFFF',
          '--color-gray-50': '#F8FAFC',
          '--color-gray-100': '#F1F5F9',
          '--color-gray-200': '#E2E8F0',
          '--color-gray-400': '#94A3B8',
          '--color-gray-500': '#64748B',
          '--color-gray-600': '#475569',
          '--color-navy': '#0F172A',
          '--color-navy-light': '#1E293B',
          '--color-coral': '#FF6B6B',
          '--color-coral-dark': '#EF5350',
          '--color-coral-light': '#FFE5E5',
          fontFamily: "'Outfit', sans-serif",
        } as React.CSSProperties}
      >
        {/* Hero */}
        <section className="pt-16 pb-20 px-6 sm:px-8">
          <div className="max-w-3xl mx-auto text-center">
            <p
              className="text-sm font-semibold uppercase tracking-widest mb-8"
              style={{ color: 'var(--color-coral)' }}
            >
              Our commitment
            </p>
            <h1
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.1] tracking-tight mb-8"
              style={{ color: 'var(--color-navy)' }}
            >
              The Free Tier Promise
            </h1>
            <p
              className="text-xl sm:text-2xl leading-relaxed font-medium"
              style={{ color: 'var(--color-gray-600)' }}
            >
              If it&apos;s core to your success, it&apos;s free.
              <br />
              If it&apos;s convenient to your experience, it&apos;s paid.
            </p>
            <p className="mt-6 text-lg" style={{ color: 'var(--color-gray-500)' }}>
              That&apos;s the whole philosophy. Everything below is just spelling it out.
            </p>
          </div>
        </section>

        {/* Divider */}
        <div className="max-w-24 mx-auto border-t-2" style={{ borderColor: 'var(--color-coral)' }} />

        {/* What's Always Free */}
        <section className="py-20 px-6 sm:px-8" style={{ backgroundColor: 'var(--color-gray-50)' }}>
          <div className="max-w-4xl mx-auto">
            <h2
              className="text-3xl sm:text-4xl font-bold mb-4 text-center"
              style={{ color: 'var(--color-navy)' }}
            >
              What&apos;s always free
            </h2>
            <p
              className="text-center text-lg mb-16 max-w-2xl mx-auto"
              style={{ color: 'var(--color-gray-500)' }}
            >
              These features are free because they are the point. Gating them behind a paywall would make us the kind of app we built Baisics to replace.
            </p>
            <div className="grid gap-8 sm:gap-10">
              {FREE_FEATURES.map((item, i) => (
                <div key={i} className="flex gap-5 items-start max-w-3xl mx-auto w-full">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                    style={{ backgroundColor: 'var(--color-coral-light)' }}
                  >
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      style={{ color: 'var(--color-coral)' }}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <div>
                    <h3
                      className="text-lg font-bold mb-1"
                      style={{ color: 'var(--color-navy)' }}
                    >
                      {item.title}
                    </h3>
                    <p
                      className="text-base leading-relaxed"
                      style={{ color: 'var(--color-gray-600)' }}
                    >
                      {item.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* What's Paid */}
        <section className="py-20 px-6 sm:px-8">
          <div className="max-w-4xl mx-auto">
            <h2
              className="text-3xl sm:text-4xl font-bold mb-4 text-center"
              style={{ color: 'var(--color-navy)' }}
            >
              What&apos;s paid
            </h2>
            <p
              className="text-center text-lg mb-16 max-w-2xl mx-auto"
              style={{ color: 'var(--color-gray-500)' }}
            >
              Paid features make things faster, smarter, or more detailed. Genuinely useful — but you don&apos;t need them to get healthier. That&apos;s the line.
            </p>
            <div className="grid sm:grid-cols-2 gap-8 max-w-3xl mx-auto">
              {PAID_FEATURES.map((item, i) => (
                <div
                  key={i}
                  className="rounded-xl p-6 border"
                  style={{
                    borderColor: 'var(--color-gray-200)',
                    backgroundColor: 'var(--color-white)',
                  }}
                >
                  <h3
                    className="text-lg font-bold mb-2"
                    style={{ color: 'var(--color-navy)' }}
                  >
                    {item.title}
                  </h3>
                  <p
                    className="text-sm leading-relaxed"
                    style={{ color: 'var(--color-gray-600)' }}
                  >
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* The Commitments */}
        <section className="py-20 px-6 sm:px-8" style={{ backgroundColor: 'var(--color-navy)' }}>
          <div className="max-w-3xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4 text-center text-white">
              The commitments
            </h2>
            <p
              className="text-center text-lg mb-16"
              style={{ color: 'var(--color-gray-400)' }}
            >
              This is the part we really want on record.
            </p>
            <div className="grid gap-8">
              {COMMITMENTS.map((item, i) => (
                <div
                  key={i}
                  className="border-l-2 pl-6 py-1"
                  style={{ borderColor: 'var(--color-coral)' }}
                >
                  <p className="text-lg leading-relaxed">
                    <span className="font-bold text-white">{item.bold}</span>{' '}
                    <span style={{ color: 'var(--color-gray-400)' }}>{item.rest}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* The Real Test */}
        <section className="py-24 px-6 sm:px-8">
          <div className="max-w-3xl mx-auto text-center">
            <h2
              className="text-3xl sm:text-4xl font-bold mb-6"
              style={{ color: 'var(--color-navy)' }}
            >
              The real test
            </h2>
            <p
              className="text-xl sm:text-2xl font-bold leading-snug mb-4"
              style={{ color: 'var(--color-navy)' }}
            >
              If you never pay us a dollar, you should still be closer to your health goals after six months.
            </p>
            <p
              className="text-lg leading-relaxed mb-4"
              style={{ color: 'var(--color-gray-600)' }}
            >
              Not &ldquo;aware of our premium features.&rdquo; Not &ldquo;familiar with our upgrade flow.&rdquo; Closer to your health goals. That&apos;s the bar.
            </p>
            <p
              className="text-lg leading-relaxed"
              style={{ color: 'var(--color-gray-600)' }}
            >
              If free users aren&apos;t getting healthier, we&apos;ve failed — regardless of what our revenue looks like.
            </p>
          </div>
        </section>

        {/* Divider */}
        <div className="max-w-24 mx-auto border-t-2" style={{ borderColor: 'var(--color-coral)' }} />

        {/* Why Out Loud + CTA */}
        <section className="py-24 px-6 sm:px-8">
          <div className="max-w-2xl mx-auto text-center">
            <p
              className="text-lg leading-relaxed mb-8"
              style={{ color: 'var(--color-gray-600)' }}
            >
              Promises buried in FAQ pages aren&apos;t promises. They&apos;re footnotes.
              This page is our commitment. Not a marketing angle. Not a pricing strategy. A promise.
            </p>
            <p
              className="text-2xl sm:text-3xl font-bold leading-snug mb-10"
              style={{ color: 'var(--color-navy)' }}
            >
              We&apos;ll keep it.
            </p>
            <Link
              href="/hi"
              className="inline-block px-10 py-4 text-lg font-bold text-white rounded-xl transition-all shadow-lg"
              style={{
                backgroundColor: 'var(--color-coral)',
                boxShadow: '0 10px 25px -5px rgba(255,107,107,0.4)',
              }}
            >
              Get Started Free
            </Link>
          </div>
        </section>
      </div>
    </MainLayout>
  )
}
