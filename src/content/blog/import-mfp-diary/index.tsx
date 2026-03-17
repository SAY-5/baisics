import Link from 'next/link'
import { BlogPost, BlogSection, BlogQuote, BlogList, BlogCode, BlogCTA } from '@/app/blog/components/BlogPost'
import { BlogPostFrontmatter } from '@/types/blog'

export const frontmatter: BlogPostFrontmatter = {
  title: "Import Your MFP Diary in 30 Seconds: A Step-by-Step Guide",
  date: "2026-03-17",
  excerpt: "Screenshot your MyFitnessPal diary, upload it to Baisics, and your food log entries transfer automatically. Here&apos;s exactly how it works.",
  metaDescription: "Step-by-step guide to importing your MyFitnessPal food diary into Baisics using screenshots. AI parses your entries automatically — no manual re-entry required.",
  published: true,
  featured: false,
  categories: ["Nutrition"],
  tags: ["myfitnesspal", "mfp import", "switching apps", "food logging", "data migration"],
  keywords: [
    "import myfitnesspal data",
    "switch from myfitnesspal",
    "myfitnesspal data export",
    "transfer food log"
  ]
}

export default function ImportMfpDiary() {
  return (
    <BlogPost frontmatter={frontmatter}>
      <p className="text-lg mb-6">
        The biggest thing keeping people on MyFitnessPal isn&apos;t the features. It&apos;s
        the data. You&apos;ve got weeks or months of food logs sitting in that app, and
        starting from scratch somewhere else feels like losing all of it. That switching
        cost is real&mdash;or at least it used to be.
      </p>

      <p className="mb-6">
        Baisics can import your MFP diary from screenshots. No CSV export, no API
        connection, no manual re-entry. You screenshot the pages you want to bring over,
        upload them, and the AI parses your entries into food logs you can review, edit,
        and confirm. The whole process takes about 30 seconds per day of data.
      </p>

      <p className="mb-6">
        Here&apos;s exactly how to do it.
      </p>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Step 1: Screenshot Your MFP Diary</h2>

        <p className="mb-4">
          Open MyFitnessPal and navigate to your food diary. Pick the days you want to
          bring over. You don&apos;t need to import everything&mdash;even a week of recent
          logs gives you a head start on staples and patterns.
        </p>

        <p className="mb-4">
          Take a screenshot of each day&apos;s diary view. Make sure the food names
          and calorie/macro numbers are visible. If a day&apos;s diary is long enough
          to scroll, take multiple screenshots to capture the full list.
        </p>

        <BlogList items={[
          "Open MFP \u2192 Diary \u2192 select the date",
          "Screenshot the full day\u2019s food list (scroll and capture if needed)",
          "Repeat for each day you want to import",
          "Don\u2019t worry about perfect screenshots \u2014 the AI handles partial text and cut-off rows"
        ]} />

        <p className="mb-4">
          Pro tip: if you&apos;ve been on MFP for a while, focus on the last 1-2 weeks.
          That&apos;s your current rotation of foods, which is the most useful data to
          bring over. Historical logs from six months ago are less relevant than what
          you ate last Tuesday.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Step 2: Upload to Baisics</h2>

        <p className="mb-4">
          In Baisics, go to your nutrition log and tap the import button. Select
          &quot;Import from screenshot.&quot; Choose your MFP diary screenshots from your
          camera roll. You can upload multiple screenshots at once&mdash;batch them if
          you&apos;ve got several days to import.
        </p>

        <p className="mb-4">
          The AI processes each screenshot and extracts the food entries. This usually
          takes a few seconds per image. You&apos;ll see a progress indicator while it
          works.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Step 3: Review and Edit</h2>

        <p className="mb-4">
          Once the AI finishes parsing, you&apos;ll see a list of extracted food entries
          with their macros. Each entry shows the food name, portion size, and
          calorie/macro breakdown as the AI interpreted it from the screenshot.
        </p>

        <p className="mb-4">
          Review the entries. The AI is accurate on standard MFP diary formats, but
          it&apos;s worth a quick glance. Common things to check:
        </p>

        <BlogList items={[
          "Portion sizes \u2014 make sure \u201c2 cups\u201d didn\u2019t become \u201c2 oz\u201d",
          "Food names \u2014 verify the AI matched the right item",
          "Macro numbers \u2014 spot-check a couple entries against what you remember",
          "Meal categories \u2014 breakfast, lunch, dinner, snacks should map correctly"
        ]} />

        <p className="mb-4">
          You can edit any entry before confirming. Tap a food to adjust the name,
          quantity, or macros. Delete anything that doesn&apos;t belong. Add missing
          items if the screenshot cut something off.
        </p>

        <BlogQuote>
          The goal isn&apos;t a perfect 1:1 replica of your MFP diary. It&apos;s a
          fast transfer of your recent food data so you don&apos;t start from zero.
          Close enough is good enough.
        </BlogQuote>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Step 4: Confirm and Save</h2>

        <p className="mb-4">
          Once you&apos;re satisfied with the entries, tap confirm. The foods are added
          to your Baisics log for that date. Your macros and calorie totals update
          immediately.
        </p>

        <p className="mb-4">
          Here&apos;s the bonus: any food that appears in your imported data becomes
          available in your search history. Foods you ate frequently on MFP will surface
          quickly when you search for them on Baisics. And if you want to make any of
          them even faster to log, add them to your{' '}
          <Link href="/blog/nutrition-tracking-that-actually-sticks">food staples</Link>{' '}
          and they&apos;re one tap away from now on.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">What You Get After Importing</h2>

        <p className="mb-4">
          The import isn&apos;t just about preserving history. It&apos;s about reducing
          the setup friction that makes switching apps feel like starting over. After
          importing a week of MFP data, you&apos;ve got:
        </p>

        <BlogList items={[
          "A populated food log with real data from day one",
          "Search history pre-loaded with your usual foods",
          "A foundation for your staples list \u2014 the foods you eat most are already identified",
          "Macro trends that carry forward instead of resetting to blank"
        ]} />

        <p className="mb-4">
          The psychological difference matters too. Opening a new app to a blank screen
          feels like starting from scratch. Opening it to a week of your actual food
          data feels like continuing. That continuity makes it far more likely you&apos;ll
          keep going.
        </p>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">Why Screenshots Instead of an API?</h2>

        <p className="mb-4">
          Fair question. MFP doesn&apos;t offer a public data export that other apps can
          easily consume. Their CSV export is limited and the format changes. API access
          is restricted. Screenshots are the universal format&mdash;they work regardless
          of what MFP does with their export tools, and they capture exactly what you
          see on screen.
        </p>

        <p className="mb-4">
          It also means this works for any food tracking app, not just MFP. If you&apos;re
          coming from Lose It, Cronometer, or any other tracker, the same screenshot
          import process works. Any diary screen with food names and macro numbers is
          fair game.
        </p>

        <BlogQuote>
          Your food data belongs to you. If the old app won&apos;t export it cleanly,
          a screenshot is all you need to take it with you.
        </BlogQuote>
      </BlogSection>

      <BlogSection>
        <h2 className="text-3xl font-bold mb-4">The 30-Second Version</h2>

        <p className="mb-4">
          If you want the quick summary:
        </p>

        <BlogCode>
          {`1. Screenshot your MFP diary (the days you want)
2. Upload screenshots to Baisics
3. AI parses food entries + macros
4. Review, edit if needed, confirm
5. Done — your data is here now`}
        </BlogCode>

        <p className="mt-4 mb-4">
          That&apos;s the whole process. No account linking, no CSV wrangling, no
          re-entering 50 foods by hand. If the switching cost was the thing keeping you
          on MFP, it&apos;s gone. Your data comes with you.
        </p>

        <p className="mb-4">
          For the full story on{' '}
          <Link href="/blog/why-i-switched-from-myfitnesspal">why people are making the switch</Link>{' '}
          and what changes in practice, that post covers the day-to-day experience in detail.
        </p>
      </BlogSection>

      <BlogCTA
        title="Bring your food log with you"
        description="Screenshot your MFP diary, upload it, and pick up where you left off. Free macros, food staples, and no data left behind."
        buttonText="Start Your Import"
        href="/hi"
      />
    </BlogPost>
  )
}
