import { NextAuthOptions, getServerSession } from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import EmailProvider from "next-auth/providers/email";
import GoogleProvider from "next-auth/providers/google";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import { sendEmail, emailConfig } from "./email";
import { magicLinkTemplate } from "./email/templates/magic-link";
import { adminSignupNotificationTemplate } from "./email/templates/admin";
import { trackEvent } from "./analytics";

// Helper to get session (v4 pattern that mimics v5's auth())
export async function auth() {
  return getServerSession(authOptions);
}

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma) as any,
  // Use project-specific cookie names to avoid collision with other localhost apps
  cookies: {
    sessionToken: {
      name: 'baisics.session-token',
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
      },
    },
    callbackUrl: {
      name: 'baisics.callback-url',
      options: {
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
      },
    },
    csrfToken: {
      name: 'baisics.csrf-token',
      options: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
      },
    },
  },
  providers: [
    // Google OAuth — only registered when credentials are configured
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
    EmailProvider({
      server: {
        host: emailConfig.host,
        port: emailConfig.port,
        secure: emailConfig.secure,
        auth: {
          user: process.env.EMAIL_SERVER_USER,
          pass: process.env.EMAIL_SERVER_PASSWORD,
        },
      },
      from: emailConfig.from,
      sendVerificationRequest: async ({ identifier, url }) => {
        // Wrap the NextAuth callback URL in an intermediate page.
        // This prevents email client link previews from consuming the
        // one-time token and lets users escape in-app browsers.
        const origin = new URL(url).origin;
        const intermediateUrl = `${origin}/auth/magic-login?callbackUrl=${encodeURIComponent(url)}`;

        // Dev mode: store in cookie for display on verify page
        if (process.env.NODE_ENV !== "production") {
          console.log(`\n🔗 MAGIC LINK for ${identifier}:\n${intermediateUrl}\n`);

          const cookieStore = await cookies();
          cookieStore.set("baisics.__dev_magic_link", intermediateUrl, {
            httpOnly: false,
            secure: false,
            sameSite: "lax",
            maxAge: 60 * 10, // 10 minutes
            path: "/",
          });
          cookieStore.set("baisics.__dev_magic_email", identifier, {
            httpOnly: false,
            secure: false,
            sameSite: "lax",
            maxAge: 60 * 10,
            path: "/",
          });
          return;
        }

        // Production: send email via SES
        const emailHtml = magicLinkTemplate({ signInLink: intermediateUrl });
        const result = await sendEmail({
          to: identifier,
          subject: "Sign in to Baisics",
          html: emailHtml,
        });
        if (!result.success) {
          const errorMsg = result.error instanceof Error
            ? result.error.message
            : String(result.error);
          throw new Error(`Failed to send magic link: ${errorMsg}`);
        }

        // Track magic link requested
        trackEvent({
          category: "auth",
          event: "magic_link_requested",
          metadata: { email: identifier },
        }).catch(() => {});
      },
    }),

  ],
  events: {
    createUser: async ({ user }) => {
      // Track signup completed
      trackEvent({
        category: "auth",
        event: "signup_completed",
        userId: user.id,
        metadata: { email: user.email },
      }).catch(() => {});

      // Send admin notification when a new user signs up
      if (user.email && process.env.NEXT_PUBLIC_ADMIN_EMAIL) {
        sendEmail({
          to: process.env.NEXT_PUBLIC_ADMIN_EMAIL,
          subject: `New Signup: ${user.email}`,
          html: adminSignupNotificationTemplate({
            userEmail: user.email,
            isPremium: false,
            userId: user.id,
          }),
        }).catch((err) => console.error("Admin signup notification failed:", err));
      }
    },
  },
  callbacks: {
    signIn: async ({ account, profile }) => {
      // Only allow Google sign-in if the email is verified by Google
      if (account?.provider === "google") {
        return (profile as any)?.email_verified === true;
      }
      return true;
    },
    session: async ({ session, token }) => {
      if (session?.user && token?.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
    jwt: async ({ user, token }) => {
      if (user) {
        token.sub = user.id;
      }
      return token;
    },
  },
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/auth/signin",
    verifyRequest: "/auth/verify-request",
    error: "/auth/error",
  },
};
