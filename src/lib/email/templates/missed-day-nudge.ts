import { createEmailLayout } from './layout';

export type CheckInLevel = 'struggled' | 'on_track' | 'nailed_it';

interface MissedDayNudgeData {
  userName: string;
  date: string; // YYYY-MM-DD
  checkInUrls: {
    struggled: string;
    on_track: string;
    nailed_it: string;
  };
  detailLogUrl: string;
  unsubscribeUrl: string;
}

/**
 * Email sent ~7pm when user hasn't logged any food that day.
 * Three one-tap buttons let user auto-log a quick check-in.
 */
export function createMissedDayNudgeEmail(data: MissedDayNudgeData): string {
  const { userName, checkInUrls, detailLogUrl, unsubscribeUrl } = data;

  const firstName = userName.split(' ')[0] || 'there';

  const content = `
    <h1 style="
      color: #0F172A;
      font-size: 28px;
      font-weight: 800;
      margin: 0 0 8px;
      line-height: 1.2;
    ">
      Hey ${firstName} — you still have today 💪
    </h1>

    <p style="color: #94A3B8; font-size: 14px; margin: 0 0 28px; text-transform: uppercase; letter-spacing: 1px;">
      Quick nutrition check-in
    </p>

    <p style="color: #475569; font-size: 16px; line-height: 1.7; margin: 0 0 28px;">
      It's not too late to log today. One tap is all it takes — tell us how it went and we'll handle the rest.
    </p>

    <!-- Three one-tap check-in buttons -->
    <table role="presentation" style="width: 100%; border-spacing: 0; margin: 0 0 24px;">
      <tr>
        <td style="padding: 0 0 12px;">
          <a href="${checkInUrls.struggled}"
            style="
              display: block;
              padding: 16px 20px;
              background-color: #FFF7F7;
              border: 2px solid #FFB3B3;
              border-radius: 12px;
              text-decoration: none;
              text-align: center;
              color: #0F172A;
            "
          >
            <span style="font-size: 22px; display: block; margin-bottom: 4px;">😅</span>
            <span style="font-weight: 700; font-size: 16px; color: #0F172A; display: block;">Struggled (~50%)</span>
            <span style="font-size: 13px; color: #94A3B8; display: block; margin-top: 2px;">Off-plan day — logged as ~50% of target</span>
          </a>
        </td>
      </tr>
      <tr>
        <td style="padding: 0 0 12px;">
          <a href="${checkInUrls.on_track}"
            style="
              display: block;
              padding: 16px 20px;
              background-color: #FFFBF0;
              border: 2px solid #FDE68A;
              border-radius: 12px;
              text-decoration: none;
              text-align: center;
              color: #0F172A;
            "
          >
            <span style="font-size: 22px; display: block; margin-bottom: 4px;">👍</span>
            <span style="font-weight: 700; font-size: 16px; color: #0F172A; display: block;">On track (~80%)</span>
            <span style="font-size: 13px; color: #94A3B8; display: block; margin-top: 2px;">Mostly on plan — logged as ~80% of target</span>
          </a>
        </td>
      </tr>
      <tr>
        <td style="padding: 0 0 0;">
          <a href="${checkInUrls.nailed_it}"
            style="
              display: block;
              padding: 16px 20px;
              background-color: #F0FFF4;
              border: 2px solid #6EE7B7;
              border-radius: 12px;
              text-decoration: none;
              text-align: center;
              color: #0F172A;
            "
          >
            <span style="font-size: 22px; display: block; margin-bottom: 4px;">🎯</span>
            <span style="font-weight: 700; font-size: 16px; color: #0F172A; display: block;">Nailed it (100%)</span>
            <span style="font-size: 13px; color: #94A3B8; display: block; margin-top: 2px;">Hit your targets — logged as 100% of target</span>
          </a>
        </td>
      </tr>
    </table>

    <div style="
      padding: 16px 20px;
      background-color: #F8FAFC;
      border-radius: 10px;
      text-align: center;
      margin: 0 0 24px;
    ">
      <a href="${detailLogUrl}"
        style="
          color: #FF6B6B;
          font-weight: 600;
          font-size: 15px;
          text-decoration: none;
        "
      >Log in detail →</a>
      <p style="color: #94A3B8; font-size: 13px; margin: 6px 0 0;">Add specific foods, macros, or more detail</p>
    </div>

    <p style="
      color: #94A3B8;
      font-size: 13px;
      line-height: 1.6;
      margin: 0;
      padding-top: 16px;
      border-top: 1px solid #F1F5F9;
      text-align: center;
    ">
      Consistency matters more than perfection. Every logged day counts.
    </p>
  `;

  return createEmailLayout({
    subject: "Hey, you still have today 💪",
    preheader: "It's not too late to log today — one tap is all it takes.",
    content,
    unsubscribeUrl,
  });
}
