import Link from 'next/link'
import { BlogPost, BlogSection, BlogQuote, BlogList, BlogCode, BlogCTA } from '@/app/blog/components/BlogPost'
import { BlogPostFrontmatter } from '@/types/blog'

export const frontmatter: BlogPostFrontmatter = {
  title: "The Free Tier Promise",
  date: "2026-03-17",
  excerpt: "If it's core to your success, it's free. If it's convenient to your experience, it's paid. That's the whole philosophy.",
  metaDescription: "Baisics will never gate the features that actually matter. Macro tracking, workout logging, and progress visibility are free — forever. Here's our public commitment.",
  published: true,
  featured: false,
  categories: ["Philosophy"],
  tags: ["free tier", "pricing", "commitment", "no dark patterns", "baisics philosophy"],
  keywords: [
    "free fitness app",
    "free macro tracking",
    "no paywall nutrition tracking",
    "free calorie counter"
  ]
}

export default function FreeTierPromise() {
  return (
    <BlogPost frontmatter={frontmatter}>
      <p className="text-lg mb-6">
        We want to say something plainly, and we want it on record.
      </p>

      <p className="text-lg font-semibold mb-6">
        If it&apos;s core to your success, it&apos;s free. If it&apos;s convenient to your
        experience, it&apos;s paid.
      </p>

      <p className="mb-6">
        That&apos;s it. That&apos;s the whole philosophy. Everything below is just spelling it out.
      </p>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">What&apos;s Always Free</h2>

        <p className="mb-4">
          These features are free because they are the point. They&apos;re what actually moves
          someone toward better health. Gating them behind a paywall would make us the kind of
          app we built Baisics to replace.
        </p>

        <p className="mb-4">
          <strong>Macro tracking and calorie awareness.</strong> Seeing what you eat is step one.
          It was always going to be free.
        </p>

        <p className="mb-4">
          <strong>Workout logging.</strong> You did the work. The least we can do is let you
          record it.
        </p>

        <p className="mb-4">
          <strong>Nutrition search and food logging.</strong> Find what you ate, log it, move on.
          No upgrade prompts between you and a bowl of rice.
        </p>

        <p className="mb-4">
          <strong>Streak tracking.</strong> Your streak measures whether you showed up&mdash;not
          whether you performed perfectly. A vibe check counts the same as a full food log. A
          20-minute home workout counts the same as an hour at the gym. The streak is yours.
          It stays free.
        </p>

        <p className="mb-4">
          <strong>Vibe checks and self-reporting.</strong> Sometimes you don&apos;t want to log
          food. You just want to check in. &quot;Sleep was bad, stress was high, I ate
          okay.&quot; That&apos;s a healthful choice. It counts, and it&apos;s free.
        </p>

        <p className="mb-4">
          <strong>Progress visibility.</strong> You can&apos;t course-correct what you can&apos;t
          see. Your data, your trends, your trajectory&mdash;visible, always.
        </p>

        <p className="mb-4">
          <strong>Staples.</strong> Your go-to foods, saved for fast logging. Because nobody wants
          to search for &quot;oatmeal&quot; for the 47th time.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">What&apos;s Paid</h2>

        <p className="mb-4">
          Paid features make things faster, smarter, or more detailed. They&apos;re genuinely
          useful. But you don&apos;t <em>need</em> them to get healthier. That&apos;s the line.
        </p>

        <BlogList items={[
          <><strong>AI-powered features.</strong> Smart suggestions, deeper insights, pattern recognition. The AI does in seconds what you could do in minutes with your own data. It&apos;s a time-saver, not a gatekeeper.</>,
          <><strong>Advanced analytics and trends.</strong> Longer time horizons, cross-variable analysis, the kind of charts that make data nerds happy. Useful. Not essential.</>,
          <><strong>Time-saving conveniences.</strong> Bulk operations, data export, shortcuts for power users. If you&apos;re logging every day, these make your life easier. If you&apos;re just getting started, you won&apos;t miss them.</>,
          <><strong>Premium integrations.</strong> Connections to other services and platforms. Nice to have. Not required.</>
        ]} />
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">The Commitments</h2>

        <p className="mb-4">
          This is the part we really want on record.
        </p>

        <p className="mb-4">
          <strong>We will never gate the things that actually matter.</strong> Tracking your food,
          logging your workouts, seeing your progress&mdash;these are health outcomes, not premium
          features. They stay free. Period.
        </p>

        <p className="mb-4">
          <strong>We will never use dark patterns to push upgrades.</strong> No countdown timers.
          No &quot;limited time offers.&quot; No guilt-driven copy about what you&apos;re missing.
          If you upgrade, it&apos;s because you wanted to, not because we wore you down.
        </p>

        <p className="mb-4">
          <strong>We will never make you close the same upsell modal twice.</strong> If you say no,
          we hear you. The answer is respected. Gone. Not &quot;maybe tomorrow they&apos;ll change
          their mind.&quot;
        </p>

        <p className="mb-4">
          <strong>We will never force a trial you didn&apos;t ask for.</strong> No surprise charges.
          No &quot;your free trial is ending!&quot; emails for a trial you never started. If you want
          to try paid features, you&apos;ll opt in with full knowledge of what happens next.
        </p>

        <p className="mb-4">
          <strong>We will never make the free experience feel broken on purpose.</strong> Some apps
          cripple the free tier so the upgrade feels like relief. We think that&apos;s gross. The
          free tier is a real product. It works. It&apos;s complete for what it does.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">The Real Test</h2>

        <p className="mb-4">
          Here&apos;s how we hold ourselves accountable:
        </p>

        <BlogQuote>
          If you never pay us a dollar, you should still be closer to your health goals after
          six months.
        </BlogQuote>

        <p className="mb-4">
          Not &quot;aware of our premium features.&quot; Not &quot;familiar with our upgrade
          flow.&quot; <em>Closer to your health goals.</em> That&apos;s the bar. If free users
          aren&apos;t getting healthier, we&apos;ve failed&mdash;regardless of what our revenue
          looks like.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Why We&apos;re Saying This Out Loud</h2>

        <p className="mb-4">
          Because promises buried in FAQ pages aren&apos;t promises. They&apos;re footnotes.
        </p>

        <p className="mb-4">
          We built Baisics because we were tired of apps that exploit instead of serve. Apps where
          the free tier is a demo designed to frustrate you into paying. Apps that track your macros
          behind a $15/month wall like they invented arithmetic.
        </p>

        <p className="mb-4">
          Your body is counting your calories whether you track them or not. Your muscles are growing
          whether you log the workout or not. All we do is close the gap between reality and what you
          can see. That shouldn&apos;t cost money.
        </p>

        <p className="mb-4">
          The convenience of doing it faster, smarter, with less friction? That can cost money. We
          think that&apos;s a fair trade.
        </p>

        <p className="mb-4">
          This page is our commitment. Not a marketing angle. Not a pricing strategy. A promise.
        </p>

        <p className="mb-6 font-semibold">
          We&apos;ll keep it.
        </p>
      </BlogSection>

      <BlogCTA
        title="See for yourself"
        description="Macro tracking, calorie awareness, workout logging, streak tracking, vibe checks, progress visibility, and staples — all free. No trial. No credit card. No catch."
        buttonText="Start Free"
        href="/hi"
      />
    </BlogPost>
  )
}
