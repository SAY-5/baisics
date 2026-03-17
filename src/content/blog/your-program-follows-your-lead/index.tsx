import Link from 'next/link'
import { BlogPost, BlogSection, BlogQuote, BlogList, BlogCode, BlogCTA } from '@/app/blog/components/BlogPost'
import { BlogPostFrontmatter } from '@/types/blog'

export const frontmatter: BlogPostFrontmatter = {
  title: "Your Program Follows Your Lead",
  date: "2026-03-17",
  excerpt: "AI builds your workout program with phases and nutrition targets. You follow it. Life happens. You go off-script. The program adapts. Here&apos;s how it actually works.",
  metaDescription: "Baisics builds a personalized workout program with phases and nutrition targets, then adapts when life doesn't go according to plan. Your program builds around you.",
  published: true,
  featured: false,
  categories: ["Fitness"],
  tags: ["workout program", "AI trainer", "flexible training", "program phases", "off-script workouts"],
  keywords: [
    "flexible workout program",
    "workout program that adapts",
    "AI personal trainer app",
    "custom workout plan"
  ]
}

export default function YourProgramFollowsYourLead() {
  return (
    <BlogPost frontmatter={frontmatter}>
      <p className="text-lg mb-6">
        Most workout programs assume your life will cooperate. Four days a week, specific
        exercises, specific order, specific progression. Miss a session and you&apos;re
        behind. Swap an exercise because the equipment is taken and the program doesn&apos;t
        know. Travel for a week and come back to a plan that&apos;s marching forward without
        you.
      </p>

      <p className="mb-6">
        That&apos;s a program designed for a version of you that lives in a gym with no job,
        no family, and no bad days. The real version of you needs something different.
        A program that builds around your life and adapts when your life changes. Here&apos;s
        how that works.
      </p>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">It Starts with You</h2>

        <p className="mb-4">
          When you sign up, the AI asks questions. Not a generic questionnaire with dropdowns
          for &quot;beginner / intermediate / advanced.&quot; Real questions. How many days
          can you actually train? What equipment do you have access to? Do you have injuries
          or limitations? What&apos;s your goal&mdash;not the aspirational one, the honest one?
        </p>

        <p className="mb-4">
          From your answers, it builds a program with phases. Not just a list of workouts for
          the next month&mdash;a structured plan that progresses over time. Phase one might
          focus on building a foundation. Phase two increases volume or intensity. Phase three
          pushes toward your goal. Each phase has its own logic, its own progression, and its
          own nutrition targets aligned to what your body needs during that phase.
        </p>

        <p className="mb-4">
          The nutrition targets adjust with the training. A phase focused on building strength
          and muscle gets higher calories and more protein. A phase focused on leaning out
          gets a moderate deficit with protein kept high to protect what you&apos;ve built.
          The training and nutrition move together because they should&mdash;they&apos;re
          parts of the same system.
        </p>

        <BlogQuote>
          A workout program without nutrition targets is half a plan. A nutrition plan
          without a training structure is the other half. They should talk to each other.
        </BlogQuote>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Following the Plan (When Life Cooperates)</h2>

        <p className="mb-4">
          On a normal week, you open the app and see today&apos;s workout. The exercises,
          sets, reps, and rest periods are laid out. You follow the plan, log your sets as
          you go, and the program tracks your progression automatically. Weights go up when
          you&apos;re ready. Volume adjusts based on how you&apos;re recovering.
        </p>

        <p className="mb-4">
          This part isn&apos;t revolutionary. Any decent program app can give you a
          workout and track your sets. The difference shows up on the days life doesn&apos;t
          cooperate.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Going Off-Script (When Life Doesn&apos;t)</h2>

        <p className="mb-4">
          Tuesday&apos;s plan says bench press, but the bench is taken and you&apos;ve got
          30 minutes before you need to leave. So you do dumbbell press instead, knock out
          a few sets of rows, and leave. On most apps, this is a problem. The program
          expected bench press. It got something else. Now the tracking is confused and
          next week&apos;s progression doesn&apos;t make sense.
        </p>

        <p className="mb-4">
          On Baisics, you log what you actually did. Dumbbell press, 3 sets of 12 at 50
          pounds. Barbell rows, 3 sets of 8 at 135. The program sees the off-script workout
          and understands what happened. You hit chest and back. You moved weight. The intent
          of Tuesday&apos;s session was mostly fulfilled, just with different tools.
        </p>

        <p className="mb-4">
          The program adjusts. Thursday&apos;s workout might incorporate the bench press
          you missed, or it might recognize that dumbbell press covered the same movement
          pattern and move forward. The progression doesn&apos;t break because you used
          different equipment. The system bends.
        </p>

        <h3 className="text-xl font-semibold mt-6 mb-2">Common Off-Script Scenarios</h3>

        <BlogList items={[
          "Equipment substitution \u2014 the rack is taken, you use dumbbells instead",
          "Time crunch \u2014 you have 20 minutes, not 45, so you hit the compound lifts and skip accessories",
          "Energy level \u2014 you slept badly, so you drop the weight and focus on form",
          "Travel workout \u2014 hotel gym has dumbbells and a cable machine, no barbells",
          "Spontaneous session \u2014 you went for a run or did a yoga class instead of lifting"
        ]} />

        <p className="mb-4">
          In every case, you log what you did. Not what the plan said. The program reads
          the gap between plan and reality and adapts its next move accordingly. If you&apos;re
          consistently doing 20-minute sessions instead of 45-minute ones, the program
          notices and starts building workouts that fit your actual available time. If
          you&apos;re swapping barbells for dumbbells every week, it adjusts the exercise
          selection.
        </p>

        <BlogQuote>
          The program isn&apos;t a contract. It&apos;s a conversation. You tell it what
          you can do. It tells you what to do next. When those don&apos;t match, it
          listens.
        </BlogQuote>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Phases That Move with You</h2>

        <p className="mb-4">
          Traditional programs have rigid phase timelines. Four weeks of hypertrophy, four
          weeks of strength, four weeks of peaking. That works if your life runs on a
          predictable schedule. It doesn&apos;t work if you travel for two of those weeks,
          get sick for one, and only train consistently for five out of twelve.
        </p>

        <p className="mb-4">
          Baisics phases are based on readiness, not calendar dates. A phase progresses
          when you&apos;ve done the work, not when a timer expires. If a four-week phase
          takes you six weeks because life got in the way, the progression still makes sense.
          You didn&apos;t &quot;fall behind&quot;&mdash;the phase just took longer. The
          adaptation is the same.
        </p>

        <p className="mb-4">
          This also means phases can shorten. If you&apos;re crushing your workouts and
          recovering well, the program recognizes you&apos;re ready to move forward and
          advances the phase. It doesn&apos;t hold you in a beginner block for four weeks
          when you&apos;re ready at three.
        </p>

        <BlogCode>
          {`Traditional program:
Week 1-4:  Hypertrophy (fixed)
Week 5-8:  Strength (fixed)
Week 9-12: Peaking (fixed)
Missed 2 weeks? You're "behind." Catch up or restart.

Baisics program:
Phase 1:  Foundation (until you're ready)
Phase 2:  Build (until you're ready)
Phase 3:  Push (until you're ready)
Missed 2 weeks? Phase picks up where you left off.`}
        </BlogCode>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Nutrition Targets That Match the Phase</h2>

        <p className="mb-4">
          Each phase comes with nutrition guidance that matches the training intent. When
          the program is pushing volume and building muscle, the nutrition targets reflect
          that&mdash;higher calories, higher carbs around training, protein anchored high.
          When the program shifts toward a cut or a deload, the nutrition adjusts too.
        </p>

        <p className="mb-4">
          You don&apos;t have to manually recalculate your macros every time the program
          shifts gears. The targets update with the phase. If you&apos;re tracking your
          food (even roughly&mdash;the 80% rule applies here), the combined picture of
          training and nutrition gives you a much clearer signal about what&apos;s working
          and what needs adjustment.
        </p>

        <p className="mb-4">
          This is what it means for training and nutrition to work as one system. The
          program doesn&apos;t just tell you what to lift. It tells you what to eat to
          support what you&apos;re lifting. And when either side changes, the other
          adapts.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Your Program Builds Around You</h2>

        <p className="mb-4">
          The whole point is this: the program is not a rigid plan you have to execute
          perfectly. It&apos;s an intelligent system that gives you structure when you
          want it and flexibility when you need it. Follow the plan on good weeks. Go
          off-script on hard weeks. Log what you actually did either way. The program
          reads your data and adjusts.
        </p>

        <p className="mb-4">
          Over time, the program gets smarter about you. It knows which exercises you
          tend to swap. It knows how many days you actually train versus how many you
          planned. It knows when your recovery dips based on your vibe checks. All of
          this feeds into better programming&mdash;not generic templates, but a plan
          that reflects how you actually train and live.
        </p>

        <BlogList items={[
          "AI builds your program from honest answers about your life, not just your goals",
          "Phases progress based on readiness, not fixed timelines",
          "Off-script workouts are logged and incorporated \u2014 not treated as errors",
          "Nutrition targets move with the training phase automatically",
          "The program learns your patterns and adapts over time"
        ]} />

        <p className="mb-4">
          You don&apos;t have to be perfect. You don&apos;t have to follow every workout
          exactly as written. You just have to show up, do what you can, and log it.
          The program handles the rest.
        </p>

        <BlogQuote>
          Your program builds around you so you can build the life and body you want.
          Not the other way around.
        </BlogQuote>

        <p className="mb-4">
          That&apos;s the difference between a workout plan and a training system. A plan
          is a document. A system is alive. It responds. It adjusts. It survives the weeks
          that don&apos;t go according to plan&mdash;which is most of them. And it keeps
          you moving forward regardless.
        </p>
      </BlogSection>

      <BlogCTA
        title="A program that adapts to your life"
        description="AI-built phases, flexible progression, off-script logging, and nutrition targets that move with your training. Your program follows your lead. Start free at baisics.app."
        buttonText="Build Your Program"
        href="/hi"
      />
    </BlogPost>
  )
}
