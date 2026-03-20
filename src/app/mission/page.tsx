import { Metadata } from 'next'
import Link from 'next/link'
import MainLayout from '@/app/components/layouts/MainLayout'

export const metadata: Metadata = {
  title: 'Our Mission | baisics',
  description: 'baisics exists because there is too much noise in the system for people who just want to lead a healthy life and then get back to living it.',
  openGraph: {
    title: 'Our Mission | baisics',
    description: 'baisics exists because there is too much noise in the system for people who just want to lead a healthy life and then get back to living it.',
    url: 'https://baisics.app/mission',
  },
}

const PRINCIPLES = [
  {
    title: 'Showing up is the whole game',
    description:
      'Getting to the gym parking lot counts. Ten minutes instead of an hour beats quitting. Five logged days out of seven is a successful week. We are explicitly built against all-or-nothing thinking.',
  },
  {
    title: 'Bend, don\'t break',
    description:
      'A well-built system doesn\'t crash when conditions aren\'t perfect — it bends, adapts, and keeps running. The clock doesn\'t strike midnight and turn you into a pumpkin. You can backlog. You can adjust. The system shapes around your life, not the other way around.',
  },
  {
    title: 'Deprogramming, not programming',
    description:
      'Most apps add a system on top of someone\'s life. We remove the toxic mental models first — and the system that remains is simpler because of it. Before someone can build good habits, they may need to unlearn bad expectations.',
  },
  {
    title: 'The free tier is a promise',
    description:
      'If it\'s core to their success, it\'s free. If it\'s convenient to their experience, it\'s paid. The person who never pays us a dollar should still be closer to their health goals after six months. That\'s the deal.',
  },
]

const WHAT_WE_ARE_NOT = [
  {
    label: 'Not a performance tracker.',
    detail: 'We are built for people optimizing long-term sustainability, not athletes chasing peak output.',
  },
  {
    label: 'Not a punishment system.',
    detail: 'No feature should make a user feel like a failure for living their life.',
  },
  {
    label: 'Not an influencer product.',
    detail: 'We don\'t sell aspirational transformation. We sell realistic maintenance and steady improvement.',
  },
  {
    label: 'Not a hovering coach.',
    detail: 'The app should feel like a good friend who checks in, not a boss who monitors.',
  },
  {
    label: 'Not a dark-pattern app.',
    detail: 'No forced upsell modals. No guilt-driven engagement loops. If a user wants to leave, we make it easy. If they want to stay, it\'s because we earned it.',
  },
]

const COMPARISON = [
  {
    situation: 'User misses 3 days',
    competitor: 'Streak reset. 0 days.',
    baisics: 'You missed a few days. Log them now to keep your streak alive.',
  },
  {
    situation: 'User hits macros 5/7 days',
    competitor: 'No acknowledgment',
    baisics: '5 of 7 days — solid week.',
  },
  {
    situation: 'User logs a vibe check only',
    competitor: 'Not a valid log',
    baisics: 'Counts. Full stop.',
  },
  {
    situation: 'User\'s weight stalls',
    competitor: 'Try cutting 200 more calories',
    baisics: 'Sleep\'s been a 4, stress an 8 — the scale makes sense. This isn\'t a food problem.',
  },
  {
    situation: 'User opens the app after 2 weeks',
    competitor: 'Welcome back! Start a new streak!',
    baisics: 'Things got busy — what changed? Let\'s adjust.',
  },
  {
    situation: 'User can\'t see macros',
    competitor: 'Upgrade to Premium!',
    baisics: 'It\'s free. It was always going to be free.',
  },
  {
    situation: 'User skips an upsell',
    competitor: 'Shows it again tomorrow',
    baisics: 'Gone. Respected.',
  },
]

export default function MissionPage() {
  return (
    <MainLayout>
      <div
        className="mission-page"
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
              Why we exist
            </p>
            <h1
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.1] tracking-tight mb-8"
              style={{ color: 'var(--color-navy)' }}
            >
              There is too much noise in the system.
            </h1>
            <p
              className="text-xl sm:text-2xl leading-relaxed font-medium"
              style={{ color: 'var(--color-gray-600)' }}
            >
              Baisics exists because there is too much noise in the system for people who just want to lead a healthy life and then get back to living it.
            </p>
          </div>
        </section>

        {/* Divider */}
        <div className="max-w-24 mx-auto border-t-2" style={{ borderColor: 'var(--color-coral)' }} />

        {/* Manifesto bridge */}
        <section className="py-20 px-6 sm:px-8">
          <div className="max-w-3xl mx-auto">
            <p
              className="text-lg sm:text-xl leading-relaxed mb-6"
              style={{ color: 'var(--color-gray-600)' }}
            >
              You&apos;ve been programmed. Not by one app. Not by one influencer. By the whole machine. The before-and-afters. The streak counters. The meal plans that assume you have two hours on Sunday and a refrigerator that looks like a catalog shoot.
            </p>
            <p
              className="text-lg sm:text-xl leading-relaxed mb-6"
              style={{ color: 'var(--color-gray-600)' }}
            >
              You&apos;re not broken. The model is.
            </p>
            <p
              className="text-xl sm:text-2xl font-bold leading-snug"
              style={{ color: 'var(--color-navy)' }}
            >
              The real enemy isn&apos;t laziness. It&apos;s the toxic mental model that says anything less than perfect is failure. Most health apps reinforce it every single day.
            </p>
          </div>
        </section>

        {/* Core Principles */}
        <section className="py-20 px-6 sm:px-8" style={{ backgroundColor: 'var(--color-gray-50)' }}>
          <div className="max-w-4xl mx-auto">
            <h2
              className="text-3xl sm:text-4xl font-bold mb-16 text-center"
              style={{ color: 'var(--color-navy)' }}
            >
              What we believe
            </h2>
            <div className="grid gap-12 sm:gap-16">
              {PRINCIPLES.map((p, i) => (
                <div key={i} className="max-w-3xl mx-auto">
                  <div className="flex items-baseline gap-4 mb-3">
                    <span
                      className="text-sm font-bold shrink-0"
                      style={{ color: 'var(--color-coral)', fontFamily: "'Space Mono', monospace" }}
                    >
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <h3
                      className="text-2xl sm:text-3xl font-bold"
                      style={{ color: 'var(--color-navy)' }}
                    >
                      {p.title}
                    </h3>
                  </div>
                  <p
                    className="text-lg leading-relaxed pl-10 sm:pl-12"
                    style={{ color: 'var(--color-gray-600)' }}
                  >
                    {p.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* What Baisics Is Not */}
        <section className="py-20 px-6 sm:px-8">
          <div className="max-w-3xl mx-auto">
            <h2
              className="text-3xl sm:text-4xl font-bold mb-4 text-center"
              style={{ color: 'var(--color-navy)' }}
            >
              What Baisics is not
            </h2>
            <p
              className="text-center text-lg mb-16"
              style={{ color: 'var(--color-gray-500)' }}
            >
              Knowing what we aren&apos;t is as important as knowing what we are.
            </p>
            <div className="grid gap-8">
              {WHAT_WE_ARE_NOT.map((item, i) => (
                <div
                  key={i}
                  className="border-l-2 pl-6 py-1"
                  style={{ borderColor: 'var(--color-coral)' }}
                >
                  <p className="text-lg">
                    <span className="font-bold" style={{ color: 'var(--color-navy)' }}>
                      {item.label}
                    </span>{' '}
                    <span style={{ color: 'var(--color-gray-600)' }}>{item.detail}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Side-by-side Comparison */}
        <section className="py-20 px-6 sm:px-8" style={{ backgroundColor: 'var(--color-navy)' }}>
          <div className="max-w-5xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4 text-center text-white">
              A different voice
            </h2>
            <p className="text-center text-lg mb-16" style={{ color: 'var(--color-gray-400)' }}>
              Same situations. Different responses.
            </p>

            {/* Desktop table */}
            <div className="hidden md:block overflow-hidden rounded-2xl" style={{ backgroundColor: 'var(--color-navy-light)' }}>
              <table className="w-full">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'rgba(255,255,255,0.1)' }}>
                    <th
                      className="text-left py-4 px-6 text-sm font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--color-gray-400)', fontFamily: "'Space Mono', monospace" }}
                    >
                      Situation
                    </th>
                    <th
                      className="text-left py-4 px-6 text-sm font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--color-gray-400)', fontFamily: "'Space Mono', monospace" }}
                    >
                      Them
                    </th>
                    <th
                      className="text-left py-4 px-6 text-sm font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--color-coral)', fontFamily: "'Space Mono', monospace" }}
                    >
                      Baisics
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON.map((row, i) => (
                    <tr
                      key={i}
                      className="border-b last:border-b-0"
                      style={{ borderColor: 'rgba(255,255,255,0.05)' }}
                    >
                      <td className="py-5 px-6 text-white font-medium text-sm">{row.situation}</td>
                      <td className="py-5 px-6 text-sm" style={{ color: 'var(--color-gray-400)' }}>
                        {row.competitor}
                      </td>
                      <td className="py-5 px-6 text-sm font-medium" style={{ color: 'var(--color-coral-light)' }}>
                        {row.baisics}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden grid gap-6">
              {COMPARISON.map((row, i) => (
                <div
                  key={i}
                  className="rounded-xl p-5"
                  style={{ backgroundColor: 'var(--color-navy-light)' }}
                >
                  <p className="text-white font-semibold text-sm mb-4">{row.situation}</p>
                  <div className="grid gap-3">
                    <div>
                      <p
                        className="text-xs font-semibold uppercase tracking-wider mb-1"
                        style={{ color: 'var(--color-gray-400)', fontFamily: "'Space Mono', monospace" }}
                      >
                        Them
                      </p>
                      <p className="text-sm" style={{ color: 'var(--color-gray-400)' }}>
                        {row.competitor}
                      </p>
                    </div>
                    <div>
                      <p
                        className="text-xs font-semibold uppercase tracking-wider mb-1"
                        style={{ color: 'var(--color-coral)', fontFamily: "'Space Mono', monospace" }}
                      >
                        Baisics
                      </p>
                      <p className="text-sm font-medium" style={{ color: 'var(--color-coral-light)' }}>
                        {row.baisics}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-24 px-6 sm:px-8">
          <div className="max-w-2xl mx-auto text-center">
            <p
              className="text-2xl sm:text-3xl font-bold leading-snug mb-3"
              style={{ color: 'var(--color-navy)' }}
            >
              Health that shapes around your life.
            </p>
            <p
              className="text-lg mb-10"
              style={{ color: 'var(--color-gray-500)' }}
            >
              Not the other way around.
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
