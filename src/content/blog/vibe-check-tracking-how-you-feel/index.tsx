import Link from 'next/link'
import { BlogPost, BlogSection, BlogQuote, BlogList, BlogCode, BlogCTA } from '@/app/blog/components/BlogPost'
import { BlogPostFrontmatter } from '@/types/blog'

export const frontmatter: BlogPostFrontmatter = {
  title: "The Vibe Check: Why Tracking How You Feel Matters as Much as What You Eat",
  date: "2026-03-10",
  excerpt: "Hitting your macros perfectly and still feeling terrible? The data you're missing isn't on a nutrition label. Here's why your energy, sleep, and stress levels are the missing piece.",
  metaDescription: "Food-only tracking leaves out the most important data. Learn how tracking sleep, energy, stress, and recovery alongside nutrition reveals why you're not losing weight and how to fix it.",
  published: true,
  featured: false,
  categories: ["Nutrition", "Psychology", "Recovery"],
  tags: ["check-in", "sleep tracking", "energy levels", "stress", "recovery", "holistic health", "myfitnesspal alternative", "progress tracking"],
  keywords: [
    "holistic fitness tracking",
    "track sleep and nutrition together",
    "myfitnesspal check-in",
    "fitness progress check-in",
    "energy level nutrition",
    "why am i not losing weight"
  ]
}

export default function VibeCheckTrackingHowYouFeel() {
  return (
    <BlogPost frontmatter={frontmatter}>
      <p className="text-lg mb-6">
        You logged everything. Every meal, every snack, even the three almonds you
        grabbed on the way out the door. Your macros were basically perfect. And yet&mdash;you
        feel like garbage, the scale hasn&apos;t moved in two weeks, and you
        have zero idea why.
      </p>

      <p className="mb-6">
        Here&apos;s the thing nobody tells you about food tracking: your body
        doesn&apos;t live in isolation from the rest of your life. The food you eat
        interacts constantly with how much you slept, how stressed you are, how sore
        your legs are from Tuesday&apos;s workout, and whether you&apos;re in the kind
        of mental state where you&apos;ll make good decisions or reach for the nearest
        bag of chips the moment your willpower dips.
      </p>

      <p className="mb-6">
        Apps like MyFitnessPal track one dimension: food in. But your body is responding
        to a dozen inputs at once. If you only track one, you&apos;re flying half-blind.
        The rest of the data&mdash;what some people call the &ldquo;vibe check&rdquo;&mdash;is
        sitting right there, unlogged, explaining everything.
      </p>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">The Problem With Food-Only Tracking</h2>

        <p className="mb-4">
          Let&apos;s say you&apos;ve been diligently{' '}
          <Link href="/blog/how-to-track-macros">tracking your macros</Link> for six
          weeks. You hit your protein. You&apos;re in a calorie deficit. By the math,
          you should be losing about a pound a week. But the scale is stuck, or
          worse&mdash;creeping up.
        </p>

        <p className="mb-4">
          Before you cut another 200 calories or add another cardio session, ask yourself
          these questions. None of them show up in your food log:
        </p>

        <BlogList items={[
          "How many hours did you sleep last night? The night before?",
          "On a scale of 1–10, how would you rate your stress this week?",
          "Are you still sore from your last workout, or do you feel recovered?",
          "How&apos;s your energy been — dragging through afternoons, or steady?",
          "Have you had any unusually salty meals or a lot of carbs after a low-carb stretch?"
        ]} />

        <p className="mb-4">
          These aren&apos;t fuzzy wellness questions. Each one has a direct, measurable
          effect on your weight, your cravings, your body composition, and your ability
          to stick to any plan at all.
        </p>

        <BlogQuote>
          You are not a calorimeter. You&apos;re a human being with a nervous system,
          hormones, a sleep cycle, and a life outside the gym. Tracking only food is
          like diagnosing a car problem by checking the fuel gauge and ignoring the
          engine light.
        </BlogQuote>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">The Data You&apos;re Missing</h2>

        <p className="mb-4">
          Here&apos;s a quick breakdown of how the &ldquo;non-food&rdquo; variables
          interact with your nutrition and progress&mdash;and why they matter enough
          to track.
        </p>

        <h3 className="text-xl font-semibold mt-6 mb-2">Sleep Hours + Quality</h3>

        <p className="mb-4">
          This one is probably the most underestimated. Poor sleep drives up ghrelin
          (the hunger hormone) and suppresses leptin (the satiety hormone). Translation:
          after a bad night, you are biologically hungrier, less full from the same
          amount of food, and more drawn to calorie-dense options. Studies show sleep-deprived
          people eat an average of 300-500 extra calories per day&mdash;not because
          they lack willpower, but because their hormones are telling them to.
        </p>

        <p className="mb-4">
          Beyond cravings, poor sleep tanks recovery. You can read more about this
          in our{' '}
          <Link href="/blog/sleep-and-muscle-growth">guide to sleep and muscle growth</Link>,
          but the short version: the majority of muscle protein synthesis happens
          during sleep. Shortchange sleep, and your training essentially doesn&apos;t
          stick.
        </p>

        <h3 className="text-xl font-semibold mt-6 mb-2">Stress Level</h3>

        <p className="mb-4">
          Chronic stress elevates cortisol. Elevated cortisol promotes fat storage
          (especially around the midsection), increases water retention, and breaks
          down muscle tissue. If you&apos;re going through a hard stretch at work or
          in your personal life, your body may genuinely be holding onto weight
          regardless of what the calorie math says.
        </p>

        <p className="mb-4">
          This isn&apos;t an excuse&mdash;it&apos;s data. If you know your stress
          has been an 8 out of 10 for three weeks straight, you can factor that
          into what you&apos;re seeing on the scale instead of spiraling into
          &ldquo;why isn&apos;t this working.&rdquo;
        </p>

        <h3 className="text-xl font-semibold mt-6 mb-2">Soreness + Recovery Readiness</h3>

        <p className="mb-4">
          Training sore muscles causes inflammation, and inflammation causes temporary
          water retention. You might be leaning out perfectly while the scale shows
          a two-pound increase because you crushed leg day twice this week and your
          quads are still screaming.
        </p>

        <p className="mb-4">
          Tracking soreness and recovery readiness lets you separate training adaptation
          from actual fat loss stalls. It also helps you catch overreaching before it
          becomes injury. More on this in our{' '}
          <Link href="/blog/recovery-and-rest-guide">recovery and rest guide</Link>.
        </p>

        <h3 className="text-xl font-semibold mt-6 mb-2">Energy Level</h3>

        <p className="mb-4">
          Low energy is almost always a signal. It might be under-eating, poor sleep,
          too much training volume, or a combination of all three. But you can&apos;t
          see the pattern without tracking it. Energy level logged once a week is a
          leading indicator&mdash;it often shifts before the scale or your physique
          shows any changes.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">The Baisics Check-In: Your Weekly Vibe Check</h2>

        <p className="mb-4">
          Baisics has a built-in check-in system designed exactly for this. It takes
          about two minutes, once a week, and captures the full picture of where you are
          right now. Here&apos;s what it tracks:
        </p>

        <BlogCode>
          {`Weekly Check-In Fields:

Body metrics
  — Weight (lbs or kg)
  — Body measurements (waist, hips, chest, arms, legs — your choice)

Wellbeing metrics (rated 1–10)
  — Sleep hours
  — Sleep quality
  — Energy level
  — Stress level
  — Soreness
  — Recovery readiness

Other
  — Progress photos
  — Notes (anything you want to capture in words)`}
        </BlogCode>

        <p className="mt-4 mb-4">
          That&apos;s six wellbeing data points sitting alongside your body metrics and
          food log. Over time, you start seeing patterns that no food log alone could
          ever surface.
        </p>

        <BlogQuote>
          &ldquo;Every time I rate sleep quality below a 5, my adherence the next three
          days is noticeably worse.&rdquo; That&apos;s an insight worth having.
          And you can&apos;t have it without the data.
        </BlogQuote>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Progress Photos: The Data the Scale Can&apos;t Show</h2>

        <p className="mb-4">
          The scale measures one thing: total mass. It does not distinguish between
          fat, muscle, water, food in your digestive system, or the weight of your
          bones. This is why &ldquo;body recomposition&rdquo;&mdash;losing fat while
          gaining muscle at the same time&mdash;can be so psychologically brutal.
          You might be transforming your body while the number barely moves.
        </p>

        <p className="mb-4">
          Progress photos taken consistently (same lighting, same time of day, same
          angle) tell a completely different story than the scale. Many people who
          quit because &ldquo;nothing is working&rdquo; would have had a completely
          different experience if they&apos;d compared a photo from week one to week
          eight. The visual difference is often dramatic even when the scale shows
          less than two pounds of change.
        </p>

        <p className="mb-4">
          The Baisics check-in includes progress photo upload built in. You don&apos;t
          need a separate app or a camera roll full of selfies you&apos;re trying to
          keep organized. It lives with the rest of your data.
        </p>

        <BlogList items={[
          "Take photos in consistent lighting — natural light, same spot in your home",
          "Same time of day — morning photos are most consistent (before eating, after bathroom)",
          "Front, side, and back angles give you the most complete picture",
          "Don't compare week to week — compare month to month or block to block",
          "The goal isn't perfection — it's progress. Even small changes compound."
        ]} />
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Pattern Recognition: Where the Real Value Lives</h2>

        <p className="mb-4">
          A single week of check-in data is a snapshot. Four to six weeks of check-in
          data is a pattern. And patterns are where actual insight lives.
        </p>

        <p className="mb-4">
          Here are some real patterns that show up when people track consistently:
        </p>

        <BlogCode>
          {`Pattern examples:

"My weight is always 2–3 lbs higher the morning after I eat out,
 even if I didn't overeat. It always drops within 2 days."
 → Sodium and water retention. Not fat. Stop panicking.

"Every time stress is 7+ for more than a week, my food choices
 get noticeably worse even when I'm trying."
 → Cortisol affecting decision-making. Address the source, not
   just the symptom.

"My energy tanks in weeks where I log under 6 hours of sleep
 more than twice. The week after, my training feels hard."
 → Sleep debt accumulates. Protect sleep the way you protect
   training sessions.

"My weight stays flat the week after a new training block starts,
 then drops the week after."
 → Inflammation + water retention masking fat loss. The delay is
   normal. Trust the process longer.`}
        </BlogCode>

        <p className="mt-4 mb-4">
          None of these patterns are visible if you&apos;re only tracking food. You
          need the full context to read the signal through the noise.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">For Coached Users: Shared Data That Actually Helps</h2>

        <p className="mb-4">
          If you&apos;re working with a coach through Baisics, the check-in data does
          something even more powerful&mdash;it gives your coach the context they need
          to actually help you.
        </p>

        <p className="mb-4">
          Without wellbeing data, a coach sees: &ldquo;weight stalled for three weeks,
          food log looks fine.&rdquo; With wellbeing data, they see: &ldquo;weight
          stalled for three weeks, sleep quality has been 4/10, stress has been 8/10,
          recovery is consistently rated low.&rdquo; Those two situations call for
          completely different responses. The first might mean adjusting calories.
          The second almost certainly means adjusting life, not just the plan.
        </p>

        <p className="mb-4">
          This is the difference between a coach guessing and a coach knowing. The
          check-in is the mechanism that makes coaching actually work at a distance.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">The Psychological Benefit of Naming How You Feel</h2>

        <p className="mb-4">
          There&apos;s a subtler benefit to the check-in that doesn&apos;t show up
          in any chart: the act of naming your state.
        </p>

        <p className="mb-4">
          When the scale doesn&apos;t move, it&apos;s easy to spiral into a vague
          sense that something is wrong, that you&apos;re failing, that your body
          is broken. That spiral is one of the most common reasons people abandon
          their plans entirely. But when you sit down and rate your sleep a 4 and
          your stress a 8 and note that you&apos;ve been slammed at work all week,
          something shifts. You move from &ldquo;I&apos;m failing&rdquo; to &ldquo;I&apos;m
          going through a hard stretch.&rdquo; Those aren&apos;t the same thing.
        </p>

        <p className="mb-4">
          The check-in creates a small moment of self-awareness each week. You pause,
          you observe, you record. That&apos;s it. Two minutes. But over time, that
          practice builds the kind of self-knowledge that actually sticks&mdash;not
          because someone told you what to do, but because you watched yourself
          closely enough to figure it out.
        </p>

        <BlogQuote>
          Progress isn&apos;t always visible in the mirror or on the scale. Sometimes
          the most important progress is understanding yourself better&mdash;what
          derails you, what helps you recover, what conditions make success
          feel inevitable instead of hard.
        </BlogQuote>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">The Two-Minute Habit That Changes Everything</h2>

        <p className="mb-4">
          The check-in works because it&apos;s small. Two minutes, once a week.
          That&apos;s the whole ask. Here&apos;s how to make it stick:
        </p>

        <BlogList items={[
          "Pick a consistent day and time — Sunday mornings work well for most people",
          "Stack it with something you already do — weigh yourself, log your coffee, open Baisics",
          "Don't skip it when things are going badly — that's exactly when the data matters most",
          "Be honest, not aspirational — rate how you actually feel, not how you wish you felt",
          "Read your last two or three entries before you log — patterns become obvious fast"
        ]} />

        <p className="mb-4">
          The people who see the most clarity from the check-in aren&apos;t the ones
          who fill it in perfectly every week. They&apos;re the ones who fill it in
          honestly&mdash;even when the numbers aren&apos;t pretty, even when stress
          is high and sleep is low and they haven&apos;t touched a vegetable since
          Wednesday.
        </p>

        <p className="mb-4">
          Especially then. That&apos;s the data that teaches you the most.
        </p>
      </BlogSection>

      <BlogCTA
        title="Track what you eat AND how you feel."
        description="Weekly check-ins, progress photos, and macro tracking — all free at baisics.app. Two minutes a week to see the full picture."
        buttonText="Start Tracking Free"
        href="/hi"
      />
    </BlogPost>
  )
}
