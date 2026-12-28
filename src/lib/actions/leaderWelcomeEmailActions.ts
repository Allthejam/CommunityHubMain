'use server';

import { initializeAdminApp } from '@/firebase/admin-app';
import { Timestamp } from 'firebase-admin/firestore';
import { sendEmail } from './emailActions';
import { DEFAULT_BUSINESS_PLAN, DEFAULT_STOREFRONT_PLAN } from '@/lib/types/pricing';

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.my-community-hub.co.uk';
const STANDARD_LEADER_SHARE_PERCENT = 70;
const STOREFRONT_LEADER_SHARE_PERCENT = 10;

function extractNames(rawName?: string): { firstName: string; fullName: string } {
  const cleaned = (rawName || '').replace(/[<>"]/g, '').trim();
  if (!cleaned || cleaned.includes('@')) {
    return { firstName: 'Community Leader', fullName: 'Community Leader' };
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const rawFirst = parts[0] || 'Leader';
  const firstName = rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1);
  return { firstName, fullName: cleaned };
}

function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function getLiveSubscriptionPrices(): Promise<{
  businessMonthly: number;
  storefrontMonthly: number;
}> {
  let businessMonthly = DEFAULT_BUSINESS_PLAN.monthlyPrice || 20;
  let storefrontMonthly = DEFAULT_STOREFRONT_PLAN.monthlyPrice || 10;

  try {
    const { firestore } = initializeAdminApp();
    const [bizSnap, storeSnap] = await Promise.all([
      firestore.collection('pricing_plans').doc('business').get(),
      firestore.collection('pricing_plans').doc('storefront').get(),
    ]);
    if (bizSnap.exists && typeof bizSnap.data()?.monthlyPrice === 'number') {
      businessMonthly = bizSnap.data()!.monthlyPrice;
    }
    if (storeSnap.exists && typeof storeSnap.data()?.monthlyPrice === 'number') {
      storefrontMonthly = storeSnap.data()!.monthlyPrice;
    }
  } catch (err) {
    console.warn('Using default pricing plans for leader welcome email:', err);
  }

  return { businessMonthly, storefrontMonthly };
}

function buildEarningsTableHtml(businessMonthly: number, storefrontMonthly: number): string {
  const listingShare = STANDARD_LEADER_SHARE_PERCENT / 100;
  const storefrontShare = STOREFRONT_LEADER_SHARE_PERCENT / 100;

  const ex1Net = Math.round(20 * businessMonthly * listingShare);
  const ex2Net = Math.round(
    20 * businessMonthly * listingShare + 20 * storefrontMonthly * storefrontShare
  );
  const ex3Net = Math.round(40 * businessMonthly * listingShare);
  const ex4Net = Math.round(
    40 * businessMonthly * listingShare + 20 * storefrontMonthly * storefrontShare
  );

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin: 16px 0; border-radius: 12px; overflow: hidden; border: 1px solid #cbd5e1; font-size: 14px;">
      <thead>
        <tr style="background-color: #0f172a; color: #ffffff; text-align: left;">
          <th style="padding: 12px 14px; font-weight: 700;">Local Hub Milestone</th>
          <th style="padding: 12px 14px; font-weight: 700;">Your Monthly Share</th>
          <th style="padding: 12px 14px; font-weight: 700;">Your Annual Share</th>
        </tr>
      </thead>
      <tbody>
        <tr style="background-color: #ffffff; border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 12px 14px; color: #1e293b;">
            <strong>20 Local Businesses</strong><br/>
            <span style="font-size: 12px; color: #64748b;">20 &times; &pound;${businessMonthly}/mo Listing (70% = &pound;${Math.round(businessMonthly * listingShare)}/ea)</span>
          </td>
          <td style="padding: 12px 14px; font-weight: 800; color: #059669;">&pound;${ex1Net.toLocaleString()}/mo</td>
          <td style="padding: 12px 14px; font-weight: 800; color: #0f172a;">&pound;${(ex1Net * 12).toLocaleString()}/yr</td>
        </tr>
        <tr style="background-color: #f8fafc; border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 12px 14px; color: #1e293b;">
            <strong>20 Businesses + 20 Storefronts</strong><br/>
            <span style="font-size: 12px; color: #64748b;">70% of &pound;${businessMonthly} Listings + 10% (&pound;${Math.round(storefrontMonthly * storefrontShare)}/ea) of &pound;${storefrontMonthly} Storefronts</span>
          </td>
          <td style="padding: 12px 14px; font-weight: 800; color: #059669;">&pound;${ex2Net.toLocaleString()}/mo</td>
          <td style="padding: 12px 14px; font-weight: 800; color: #0f172a;">&pound;${(ex2Net * 12).toLocaleString()}/yr</td>
        </tr>
        <tr style="background-color: #ffffff; border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 12px 14px; color: #1e293b;">
            <strong>40 Local Businesses</strong><br/>
            <span style="font-size: 12px; color: #64748b;">40 &times; &pound;${businessMonthly}/mo Directory &amp; Adverts (70%)</span>
          </td>
          <td style="padding: 12px 14px; font-weight: 800; color: #059669;">&pound;${ex3Net.toLocaleString()}/mo</td>
          <td style="padding: 12px 14px; font-weight: 800; color: #0f172a;">&pound;${(ex3Net * 12).toLocaleString()}/yr</td>
        </tr>
        <tr style="background-color: #ecfdf5;">
          <td style="padding: 12px 14px; color: #064e3b;">
            <strong>40 Businesses + 20 Storefronts</strong><br/>
            <span style="font-size: 12px; color: #047857;">40 Listings (70%) + 20 Storefronts (10%, with 40% to Local Couriers)</span>
          </td>
          <td style="padding: 12px 14px; font-weight: 900; color: #047857; font-size: 15px;">&pound;${ex4Net.toLocaleString()}/mo</td>
          <td style="padding: 12px 14px; font-weight: 900; color: #064e3b; font-size: 15px;">&pound;${(ex4Net * 12).toLocaleString()}/yr</td>
        </tr>
      </tbody>
    </table>
  `;
}

export async function sendLeaderWelcomeEmailAction(params: {
  userId?: string;
  email: string;
  leaderName: string;
  communityId?: string | null;
  communityName?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  const { userId, email, leaderName, communityName } = params;
  const cleanEmail = (email || '').trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, error: 'Valid email is required.' };
  }

  const { firstName, fullName } = extractNames(leaderName);
  const townLabel = (communityName || '').trim() || 'your community';
  const { businessMonthly, storefrontMonthly } = await getLiveSubscriptionPrices();
  const earningsTableHtml = buildEarningsTableHtml(businessMonthly, storefrontMonthly);

  const subject = `👑 Welcome ${firstName} to Your Community Hub Leadership Account (${townLabel})`;

  const htmlContent = `
<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  </head>
  <body style="margin: 0; padding: 24px 12px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 660px; margin: 0 auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; border: 1px solid #c7d2fe; box-shadow: 0 12px 28px rgba(15, 23, 42, 0.08);">
      <!-- Header -->
      <tr>
        <td style="background-color: #1e1b4b; background-image: linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #0f766e 100%); padding: 34px 28px; color: #ffffff;">
          <span style="display: inline-block; background-color: #fef3c7; color: #92400e; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; padding: 5px 12px; border-radius: 999px; margin-bottom: 14px;">
            👑 Official Community Leader Account
          </span>
          <h1 style="margin: 0; font-size: 25px; line-height: 1.28; font-weight: 800; color: #ffffff;">
            Welcome ${escapeHtml(fullName)} to Your Community Hub Leadership Account!
          </h1>
          <p style="margin: 10px 0 0 0; font-size: 14px; color: rgba(255,255,255,0.88); line-height: 1.5;">
            Designated Hub: <strong>${escapeHtml(townLabel)}</strong> &bull; Standard <strong>70% Revenue Share (Uncapped)</strong>
          </p>
        </td>
      </tr>

      <!-- Body -->
      <tr>
        <td style="padding: 30px 28px; color: #1e293b; font-size: 15px; line-height: 1.65;">
          <p style="margin: 0 0 16px 0;">
            Hi <strong>${escapeHtml(firstName)}</strong>,
          </p>
          <p style="margin: 0 0 18px 0;">
            Congratulations on registering as the Community Leader for <strong>${escapeHtml(townLabel)}</strong>! Once you click the Firebase verification link sent to your inbox, you unlock the <strong>full power of My Community Hub and its Leader Back-Office</strong> — including local broadcasts, push notifications, daily morning briefings, civic polls, emergency resilience tools, and your community&rsquo;s 70% recurring revenue engine.
          </p>

          <!-- 14-Day Mandatory Window Notice -->
          <div style="margin: 20px 0 24px 0; padding: 16px 18px; border-radius: 12px; background-color: #fffbeb; border: 2px solid #f59e0b;">
            <p style="margin: 0 0 6px 0; font-size: 14px; font-weight: 800; color: #92400e; text-transform: uppercase; letter-spacing: 0.04em;">
              ⏳ Important: 14-Day Leader Registration Window
            </p>
            <p style="margin: 0; font-size: 14px; color: #78350f; line-height: 1.55;">
              To protect local towns from inactive claims, you have <strong>14 days</strong> from registration to complete your 3-step Leader Setup (Profile &amp; Terms, Community Boundary, and Stripe Payout Verification). <strong>If registration is not completed within 14 days, your account automatically reverts to a standard Personal Account</strong> and releases ${escapeHtml(townLabel)} for another leader.
            </p>
          </div>

          <!-- Step-by-step Onboarding -->
          <h2 style="margin: 26px 0 12px 0; font-size: 18px; font-weight: 800; color: #0f172a;">
            1. Complete Your Leader Setup in 4 Quick Steps
          </h2>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 22px;">
            <tr>
              <td style="padding: 12px 14px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;">
                <p style="margin: 0 0 10px 0; font-size: 14px;">
                  <strong>Step A — Boundary Map &amp; High Street Pin:</strong> Complete your <a href="${BASE_URL}/leader/onboarding" style="color: #4f46e5; font-weight: 700;">Leader Onboarding</a> &amp; <a href="${BASE_URL}/leader/settings" style="color: #4f46e5; font-weight: 700;">Back-Office Settings</a> to lock in your geofenced boundary and Town Centre Pin (powering live weather, 30-mile roadworks, and GPS welcome alerts).
                </p>
                <p style="margin: 0 0 10px 0; font-size: 14px;">
                  <strong>Step B — Financials &amp; Stripe Payouts:</strong> Open <a href="${BASE_URL}/leader/financials" style="color: #4f46e5; font-weight: 700;">Leader Financials</a> (or Step 3 of Onboarding) to connect your Stripe payout account so your <strong>70% revenue share</strong> pays directly to you automatically.
                </p>
                <p style="margin: 0 0 10px 0; font-size: 14px;">
                  <strong>Step C — Fill In Your Town &ldquo;About&rdquo; &amp; What&rsquo;s On Page:</strong> Visit <a href="${BASE_URL}/leader/about" style="color: #4f46e5; font-weight: 700;">About Page Settings</a> and <a href="${BASE_URL}/leader/whatson" style="color: #4f46e5; font-weight: 700;">What&rsquo;s On</a> to add local photos, town history, and attractions so residents and shopkeepers see an active, welcoming hub immediately.
                </p>
                <p style="margin: 0; font-size: 14px;">
                  <strong>Step D — Print Your Town QR Posters &amp; Sign Up Shops:</strong> Open your built-in <a href="${BASE_URL}/leader/qr-posters" style="color: #4f46e5; font-weight: 700;">QR Subscribe &amp; Print Poster Studio</a>. Every QR code automatically embeds <strong>${escapeHtml(townLabel)}</strong>&rsquo;s Hub ID so businesses and residents join straight into your community!
                </p>
              </td>
            </tr>
          </table>

          <!-- Full Power of Back Office -->
          <h2 style="margin: 26px 0 10px 0; font-size: 18px; font-weight: 800; color: #0f172a;">
            2. The Full Power of Your Leader Back-Office
          </h2>
          <ul style="margin: 0 0 22px 0; padding-left: 20px; font-size: 14px; color: #334155; line-height: 1.7;">
            <li><strong>Broadcasts, Push Notifications &amp; 8:00 AM Daily Briefings:</strong> Send instant community announcements and publish temporary morning notices that reach residents at 8:00 AM.</li>
            <li><strong>Civic Voice &amp; Emergency Resilience (ISO 22301 CEAP):</strong> Run local Polls &amp; Petitions and manage multi-hazard emergency plans, shelters, and volunteer rosters.</li>
            <li><strong>Build a Committee Team:</strong> Invite a Vice-President, Treasurer, Editor, Community Reporter, Local Courier, and Police Liaison Officer in Back-Office Settings.</li>
            <li><strong>Mobile Event Till &amp; QR Fundraising POS:</strong> Take contactless QR payments and donations at local markets, galas, and community events.</li>
          </ul>

          <!-- Business Subscriptions & 70% Revenue Table -->
          <h2 style="margin: 26px 0 8px 0; font-size: 18px; font-weight: 800; color: #0f172a;">
            3. How You Earn: Standard 70% Revenue Share (Uncapped!)
          </h2>
          <p style="margin: 0 0 12px 0; font-size: 14px; color: #334155;">
            Local business subscriptions are what keep the platform running and reward your local leadership. You earn a <strong>standard 70% revenue share</strong> on every subscribed business listing plus <strong>10% on every Virtual High Street storefront</strong> (with 40% funding your local Community Courier pool) in <strong>${escapeHtml(townLabel)}</strong> — with <strong>no upper limit</strong> on how many subscriptions your hub can grow to:
          </p>

          ${earningsTableHtml}

          <p style="margin: 8px 0 24px 0; font-size: 13px; color: #475569;">
            <em>*There is zero cap on subscriptions — whether your community has 20, 60, or 150+ shops, trades, cafés, B&amp;Bs, and Enterprise Partners, you earn <strong>70%</strong> on every active subscription, with 0% order commission charged to your local merchants.</em>
          </p>

          <!-- Primary CTA -->
          <div style="margin: 28px 0 18px 0; text-align: center;">
            <a href="${BASE_URL}/leader/onboarding" style="display: inline-block; background-color: #4f46e5; color: #ffffff; font-size: 15px; font-weight: 800; text-decoration: none; padding: 15px 30px; border-radius: 10px;">
              Complete Your Leader Registration &amp; Open Back-Office &rarr;
            </a>
          </div>

          <div style="margin-top: 24px; padding: 16px 18px; border-radius: 12px; background-color: #f5f7ff; border: 1px solid #c7d2fe;">
            <p style="margin: 0; font-size: 14px; font-weight: 700; color: #1e1b4b;">
              We&rsquo;re thrilled to have you leading ${escapeHtml(townLabel)},
            </p>
            <p style="margin: 4px 0 0 0; font-size: 14px; color: #334155;">
              Allan &amp; The Community Hub Team
            </p>
          </div>
        </td>
      </tr>

      <!-- Footer -->
      <tr>
        <td style="padding: 18px 28px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;">
          <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5;">
            <strong>My Community Hub</strong> &bull; <a href="${BASE_URL}" style="color: #4f46e5; text-decoration: none;">my-community-hub.co.uk</a><br/>
            Remember to first click the Firebase email verification link if you have just created your account.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>
  `.trim();

  const emailRes = await sendEmail({
    to: [{ email: cleanEmail, name: fullName }],
    subject,
    htmlContent,
  });

  if (emailRes.success && userId) {
    try {
      const { firestore } = initializeAdminApp();
      await firestore
        .collection('users')
        .doc(userId)
        .set({ leaderWelcomeEmailSentAt: Timestamp.now() }, { merge: true });
    } catch {}
  }

  return emailRes;
}

export async function sendLeaderHalfwayReminderEmailAction(params: {
  userId?: string;
  email: string;
  leaderName: string;
  communityName?: string | null;
  daysRemaining: number;
}): Promise<{ success: boolean; error?: string }> {
  const { userId, email, leaderName, communityName, daysRemaining } = params;
  const cleanEmail = (email || '').trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, error: 'Valid email is required.' };
  }

  const { firstName, fullName } = extractNames(leaderName);
  const townLabel = (communityName || '').trim() || 'your community';
  const { businessMonthly, storefrontMonthly } = await getLiveSubscriptionPrices();
  const earningsTableHtml = buildEarningsTableHtml(businessMonthly, storefrontMonthly);
  const safeDays = Math.max(1, Math.round(daysRemaining));

  const subject = `⏳ ${safeDays} Day${safeDays === 1 ? '' : 's'} Left, ${firstName} — Complete Your ${townLabel} Leader Setup`;

  const htmlContent = `
<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  </head>
  <body style="margin: 0; padding: 24px 12px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 650px; margin: 0 auto; background-color: #ffffff; border-radius: 18px; overflow: hidden; border: 1px solid #fde68a; box-shadow: 0 12px 28px rgba(15, 23, 42, 0.08);">
      <tr>
        <td style="background-color: #78350f; background-image: linear-gradient(135deg, #78350f 0%, #b45309 55%, #d97706 100%); padding: 32px 28px; color: #ffffff;">
          <span style="display: inline-block; background-color: #fef3c7; color: #78350f; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; padding: 5px 12px; border-radius: 999px; margin-bottom: 12px;">
            ⏳ Halfway Reminder &bull; ${safeDays} Day${safeDays === 1 ? '' : 's'} Remaining
          </span>
          <h1 style="margin: 0; font-size: 24px; line-height: 1.28; font-weight: 800; color: #ffffff;">
            Don&rsquo;t Lose Your Leadership Claim on ${escapeHtml(townLabel)}, ${escapeHtml(firstName)}!
          </h1>
        </td>
      </tr>
      <tr>
        <td style="padding: 28px; color: #1e293b; font-size: 15px; line-height: 1.65;">
          <p style="margin: 0 0 16px 0;">
            Hi <strong>${escapeHtml(firstName)}</strong>,
          </p>
          <p style="margin: 0 0 16px 0;">
            You are halfway through your <strong>14-day Community Leader registration window</strong> for <strong>${escapeHtml(townLabel)}</strong>, and there ${safeDays === 1 ? 'is' : 'are'} <strong>${safeDays} day${safeDays === 1 ? '' : 's'} left</strong> to finish your setup.
          </p>
          <div style="margin: 18px 0 22px 0; padding: 15px 18px; border-radius: 12px; background-color: #fef2f2; border: 1px solid #fca5a5;">
            <p style="margin: 0; font-size: 14px; color: #991b1b;">
              <strong>Automatic 14-Day Reversion Notice:</strong> If your Leader Onboarding (Profile &amp; Terms, Community Boundary, and Stripe Payout Verification) is not completed before Day 14 ends, your account will <strong>automatically revert to a standard Personal Account</strong> and open ${escapeHtml(townLabel)} to other applicants.
            </p>
          </div>

          <p style="margin: 0 0 12px 0; font-size: 14px;">
            Completing setup takes just a few minutes and locks in your <strong>uncapped revenue share</strong> (70% on every local business listing + 10% on every Virtual High Street storefront) across your hub:
          </p>

          ${earningsTableHtml}

          <div style="margin: 26px 0 16px 0; text-align: center;">
            <a href="${BASE_URL}/leader/onboarding" style="display: inline-block; background-color: #d97706; color: #ffffff; font-size: 15px; font-weight: 800; text-decoration: none; padding: 14px 28px; border-radius: 10px;">
              Finish My ${escapeHtml(townLabel)} Leader Setup Now &rarr;
            </a>
          </div>

          <p style="margin: 16px 0 0 0; font-size: 13px; color: #64748b; text-align: center;">
            Once verified, head straight to <a href="${BASE_URL}/leader/about" style="color: #b45309; font-weight: 600;">About Page Settings</a> and <a href="${BASE_URL}/leader/qr-posters" style="color: #b45309; font-weight: 600;">QR Print Posters</a> to start signing up local shops!
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>
  `.trim();

  const res = await sendEmail({
    to: [{ email: cleanEmail, name: fullName }],
    subject,
    htmlContent,
  });

  if (res.success && userId) {
    try {
      const { firestore } = initializeAdminApp();
      await firestore
        .collection('users')
        .doc(userId)
        .set({ leaderHalfwayReminderSentAt: Timestamp.now() }, { merge: true });
    } catch {}
  }

  return res;
}

export async function sendLeaderExpiredRevertedEmailAction(params: {
  email: string;
  leaderName: string;
  communityName?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  const { email, leaderName, communityName } = params;
  const cleanEmail = (email || '').trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, error: 'Valid email is required.' };
  }

  const { firstName, fullName } = extractNames(leaderName);
  const townLabel = (communityName || '').trim() || 'your community';

  const subject = `Account Update: Your ${townLabel} 14-Day Leader Setup Window Has Ended`;

  const htmlContent = `
<!DOCTYPE html>
<html>
  <body style="margin: 0; padding: 24px 12px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #cbd5e1;">
      <tr>
        <td style="background-color: #0f172a; padding: 28px; color: #ffffff;">
          <h1 style="margin: 0; font-size: 22px; font-weight: 800;">
            14-Day Leader Registration Window Ended
          </h1>
        </td>
      </tr>
      <tr>
        <td style="padding: 26px 28px; color: #1e293b; font-size: 15px; line-height: 1.65;">
          <p style="margin: 0 0 14px 0;">Hi <strong>${escapeHtml(firstName)}</strong>,</p>
          <p style="margin: 0 0 14px 0;">
            Because your 14-day Community Leader onboarding and Stripe payout verification for <strong>${escapeHtml(townLabel)}</strong> was not completed in time, your account has automatically reverted to a standard <strong>Personal Resident Account</strong>, and ${escapeHtml(townLabel)} is now open for another local leader to claim.
          </p>
          <p style="margin: 0 0 22px 0;">
            You can continue enjoying full free resident access on My Community Hub — and if ${escapeHtml(townLabel)} still has no leader when you are ready to complete setup, you can re-apply from your account profile.
          </p>
          <div style="text-align: center;">
            <a href="${BASE_URL}/home" style="display: inline-block; background-color: #0f172a; color: #ffffff; font-size: 14px; font-weight: 700; text-decoration: none; padding: 12px 24px; border-radius: 10px;">
              Open My Community Hub &rarr;
            </a>
          </div>
        </td>
      </tr>
    </table>
  </body>
</html>
  `.trim();

  return sendEmail({
    to: [{ email: cleanEmail, name: fullName }],
    subject,
    htmlContent,
  });
}
