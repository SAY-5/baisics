import Link from 'next/link'
import { BlogPost, BlogSection, BlogQuote, BlogList, BlogCode, BlogCTA } from '@/app/blog/components/BlogPost'
import { BlogPostFrontmatter } from '@/types/blog'

export const frontmatter: BlogPostFrontmatter = {
  title: "Deprogramming, Not Programming",
  date: "2026-03-17",
  excerpt: "The health app you need might be the one that undoes what every other health app taught you. Before you can build good habits, you may need to unlearn bad expectations.",
  metaDescription: "Most health apps reinforce toxic mental models — all-or-nothing thinking, streak shame, and the belief that partial effort is worthless. Baisics is built to undo that programming first.",
  published: true,
  featured: true,
  categories: ["Philosophy"],
  tags: ["manifesto", "deprogramming", "health apps", "mental models", "baisics philosophy"],
  keywords: [
    "health app philosophy",
    "why health apps fail",
    "fitness app shame",
    "toxic fitness culture"
  ]
}

export default function DeprogrammingNotProgramming() {
  return (
    <BlogPost frontmatter={frontmatter}>
      <p className="text-lg mb-6">
        <em>The health app you need might be the one that undoes what every other health app taught you.</em>
      </p>

      <p className="text-lg mb-6">
        You&apos;ve been programmed.
      </p>

      <p className="mb-6">
        Not by one app. Not by one influencer. By the whole machine. Years of it. The before-and-afters.
        The streak counters. The meal plans that assume you have two hours on Sunday and a refrigerator
        that looks like a catalog shoot. The apps that gave you a perfect system&mdash;and then made you
        feel broken when you couldn&apos;t perform it perfectly.
      </p>

      <p className="mb-6">
        You&apos;re not broken. The model is.
      </p>

      <p className="mb-6">
        And until someone names that out loud, no amount of features, AI coaching, or macro calculators
        will fix the actual problem. Because the actual problem was never that you lacked a system.
        It&apos;s that you absorbed a set of beliefs about health that were designed to sell products,
        not produce outcomes.
      </p>

      <p className="mb-6">
        This is about undoing those beliefs first. The system comes after.
      </p>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">The Real Enemy Isn&apos;t Laziness</h2>

        <p className="mb-4">
          Let&apos;s kill this one fast.
        </p>

        <p className="mb-4">
          The fitness industry runs on a single assumption: you lack discipline. You need more
          accountability. More tracking. More notifications. More guilt dressed up as
          &quot;motivation.&quot; If you just tried harder, logged more consistently, stuck to the
          plan&mdash;you&apos;d get there.
        </p>

        <p className="mb-4">
          It&apos;s a convenient story. It sells coaching programs. It sells premium tiers. It sells
          the idea that the tool is fine and the user is the problem.
        </p>

        <p className="mb-4">
          But look at what actually happens. Someone downloads a tracking app. They&apos;re motivated.
          They log everything for three weeks. Life hits&mdash;a work trip, a sick kid, a Wednesday
          where they just... don&apos;t. The streak resets. The app shows them a zero. Twenty-one days
          of effort, erased by a single number on a screen.
        </p>

        <p className="mb-4">
          What does that person learn? Not &quot;I should get back on track tomorrow.&quot; They learn
          that partial effort is worthless. They learn that missing one day negates everything. They
          learn all-or-nothing thinking&mdash;the single most destructive mental model in
          health&mdash;and the app taught it to them.
        </p>

        <BlogQuote>
          The enemy was never discipline. The enemy is the toxic mental model that says anything less
          than perfect is failure. And most health apps, whether they mean to or not, are reinforcing
          that model every single day.
        </BlogQuote>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Your Body Doesn&apos;t Care About Your App</h2>

        <p className="mb-4">
          Here&apos;s something nobody in this industry wants to say plainly:
        </p>

        <p className="mb-4">
          Your body is counting your calories even if you&apos;re not.
        </p>

        <p className="mb-4">
          Your muscles are growing even if you didn&apos;t log the workout.
        </p>

        <p className="mb-4">
          The walk you took but didn&apos;t track still happened. The healthy meal you ate but
          didn&apos;t photograph still fed you. The ten minutes of stretching that wasn&apos;t part
          of any program still made you more mobile than you were yesterday.
        </p>

        <p className="mb-4">
          Your body doesn&apos;t reset at midnight. The clock doesn&apos;t strike twelve and turn
          you into a pumpkin.
        </p>

        <p className="mb-4">
          But the apps act like it does. Miss a day? Streak gone. Didn&apos;t log dinner? The
          day&apos;s data is incomplete, so the weekly view is &quot;inaccurate,&quot; so the trend
          is &quot;unreliable,&quot; so you might as well not bother. The gap between reality and
          what gets tracked keeps widening&mdash;and then the app has the nerve to tell you
          you&apos;re not being consistent.
        </p>

        <BlogQuote>
          You were consistent. The app just couldn&apos;t see it.
        </BlogQuote>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Deprogramming: What It Actually Means</h2>

        <p className="mb-4">
          Most health apps add a system on top of your life. Here&apos;s your meal plan.
          Here&apos;s your workout split. Here&apos;s your daily calorie target. Now perform.
        </p>

        <p className="mb-4">
          We think the order is backwards.
        </p>

        <p className="mb-4">
          Before someone can build good habits, they may need to unlearn bad expectations. Months
          of unlearning, sometimes. The belief that five out of seven days is failure. The belief
          that a &quot;real&quot; workout is sixty minutes or it doesn&apos;t count. The belief
          that tracking has to be all-in or it&apos;s pointless. The belief that they&apos;re the
          kind of person who &quot;can&apos;t stick to things.&quot;
        </p>

        <p className="mb-4">
          That last one is the most dangerous. Because it&apos;s not true&mdash;it&apos;s just
          what years of badly designed systems taught them to believe about themselves.
        </p>

        <p className="mb-4">
          Deprogramming means building a tool that actively works against those beliefs:
        </p>

        <p className="mb-4">
          <strong>Partial effort gets full credit.</strong> A vibe check&mdash;just logging how
          you slept, how you feel, how stressed you are&mdash;counts the same as a full food log.
          Both are healthful choices. Both keep your streak alive. Because a streak should measure
          whether you showed up, not whether you performed optimally.
        </p>

        <p className="mb-4">
          <strong>The streak is revivable.</strong> Missed a few days? Log them retroactively and
          keep going. We don&apos;t erase your effort because life interrupted it. We ask what
          changed and adjust.
        </p>

        <p className="mb-4">
          <strong>Five out of seven is a good week.</strong> We say it explicitly. Not because
          we&apos;re lowering the bar&mdash;because the research is clear. People who build
          flexible systems outperform people who chase perfect adherence. Every time.
        </p>

        <p className="mb-4">
          <strong>Nothing core is gated.</strong> Macro tracking is free. Calorie awareness is
          free. Workout logging is free. If it&apos;s core to your health outcomes, we will
          never put a paywall between you and it. The person who never pays us a dollar should
          still be healthier after six months. That&apos;s the deal.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Forget Streaks as a Scorecard</h2>

        <p className="mb-4">
          Let&apos;s be direct about streaks.
        </p>

        <p className="mb-4">
          The fitness industry turned the streak into a loyalty metric disguised as a health metric.
          It doesn&apos;t measure whether you&apos;re getting healthier. It measures whether you
          opened the app. Those are not the same thing.
        </p>

        <p className="mb-4">
          A streak that resets to zero when you miss a day isn&apos;t tracking your health.
          It&apos;s tracking your obedience. And when it breaks, it doesn&apos;t motivate you to
          come back. It gives you permission to quit. &quot;Well, I already lost it. Might as well
          start fresh Monday.&quot; Except Monday turns into next month.
        </p>

        <p className="mb-4">
          We track streaks differently. A streak at Baisics measures healthful choices&mdash;any
          healthful choice. A logged meal. A vibe check. A workout. A conscious decision to show
          up in some way, even a small way. And if you miss a few days, you can recover them.
          Because the point was never the number. The point was the pattern.
        </p>

        <BlogQuote>
          Don&apos;t get abs. Build the muscle of doing the right things.
        </BlogQuote>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Two People, Same Enemy</h2>

        <p className="mb-4">
          We built this for two kinds of people.
        </p>

        <p className="mb-4">
          <strong>The deprogrammer.</strong> They want to be healthy&mdash;not perfect. They&apos;re
          tired of the beautiful people, the ridiculous workouts, the pressure that influencer culture
          manufactures. They&apos;ve tried apps before and &quot;failed&quot;&mdash;except they
          didn&apos;t fail. The app failed them. It was built for someone who never misses a day,
          and they miss days. Life happens to them. They might need months to unlearn the all-or-nothing
          thinking before any visible progress shows. That&apos;s fine. We designed for that timeline,
          not despite it.
        </p>

        <p className="mb-4">
          <strong>The already-converted.</strong> They don&apos;t need deprogramming. They already
          have a healthy relationship with food and fitness. They just need a tool that doesn&apos;t
          insult their intelligence. No dark patterns. No upsell modals they have to close twice.
          No features locked behind paywalls that should be basic. Log the food, see the macros,
          get back to life. That&apos;s it.
        </p>

        <p className="mb-4">
          Both people hate the same thing: apps that exploit instead of serve. Systems that make
          money from your anxiety instead of your progress. Tools that are better at extracting
          engagement than producing outcomes.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">What We&apos;re Actually Saying</h2>

        <p className="mb-4">
          This isn&apos;t a pitch.
        </p>

        <p className="mb-4">
          We&apos;re not saying &quot;switch to our app and everything changes.&quot; We&apos;re
          saying the way most people think about health&mdash;the mental model they absorbed from
          a decade of influencer culture and engagement-optimized apps&mdash;is the thing standing
          between them and the consistency they actually want.
        </p>

        <p className="mb-4">
          You don&apos;t need more discipline. You need fewer bad beliefs.
        </p>

        <p className="mb-4">
          You don&apos;t need a more sophisticated system. You need a simpler one&mdash;but you
          can&apos;t get to simple until you clear out the noise that&apos;s been accumulating for
          years. The all-or-nothing thinking. The shame spirals. The belief that partial effort is
          wasted effort. The conviction that you&apos;re uniquely bad at this.
        </p>

        <p className="mb-4">
          You&apos;re not bad at this. You were using tools that were bad for you.
        </p>

        <p className="mb-4">
          Baisics is built on one idea: remove the toxic models first. The system that remains is
          simpler, more flexible, and more honest about what health actually looks like for someone
          with a job, a family, stress, bad weeks, and a life that doesn&apos;t pause for meal prep.
        </p>

        <p className="mb-4">
          We don&apos;t add more. We strip away what shouldn&apos;t have been there in the first place.
        </p>

        <p className="mb-4">
          And then we get out of the way.
        </p>

        <BlogQuote>
          Health that shapes around your life. Not the other way around.
        </BlogQuote>
      </BlogSection>

      <BlogCTA
        title="Ready to unlearn the noise?"
        description="Macro tracking, workout logging, and progress visibility — all free. No dark patterns. No shame mechanics. Just a tool that works with your life, not against it."
        buttonText="Start Free"
        href="/hi"
      />
    </BlogPost>
  )
}
