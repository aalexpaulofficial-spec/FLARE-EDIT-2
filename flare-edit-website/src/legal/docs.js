/**
 * FLARE EDIT legal documents — the single source for the website's legal pages (/legal/…), the
 * Windows installer's licence page (desktop/scripts/eula.mjs builds EULA.rtf from `eula`) and the
 * desktop app's first-launch notice. Plain data, no imports, so Node can read it too.
 *
 * Text in [[double brackets]] is a fact only FLAMESONE can supply (legal entity, address, court
 * city, timelines). It is shown highlighted as "To confirm" until replaced. These drafts describe
 * how FLARE EDIT actually works today; have them reviewed by a qualified lawyer before relying on them.
 *
 * Bump LEGAL_VERSION whenever the Terms, EULA or Privacy Policy change in substance — the desktop app
 * then asks once more for acknowledgement (and never again for unchanged documents).
 */

export const LEGAL_VERSION = '2026-12-07';
export const EFFECTIVE = '7 December 2026';
export const UPDATED = '7 December 2026';
export const CONTACT = 'flamesoneofficial@gmail.com';
export const SITE = 'https://flareedit.com';
export const OWNER = 'FLAMESONE';

const contact = (what) => `For ${what}, email ${CONTACT} with the subject line "${what}". We reply within [[7]] working days.`;

export const DOCS = [
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    short: 'Privacy',
    intro:
      'This policy explains what personal data FLARE EDIT (the website flareedit.com, the web editor and the FLARE EDIT app for Windows) collects, why, who processes it and the choices you have. FLARE EDIT is made by FLAMESONE ("we", "us").',
    sections: [
      {
        h: 'Who is responsible',
        body: [
          'FLAMESONE is the Data Fiduciary (data controller) for the personal data described here. Legal entity and registered address: [[FLAMESONE legal entity name, type and registered address]].',
          `Privacy contact and Grievance Officer: [[name of Grievance Officer]], ${CONTACT}.`,
        ],
      },
      {
        h: 'Your videos and projects stay on your device',
        body: [
          'Footage, images and audio you import into the editor are read and processed on your own device (in your browser or in the FLARE EDIT app). They are not uploaded to our servers. Exported videos are saved directly to your device.',
          'Projects are saved on your device (in your browser\'s storage, or in the FLARE EDIT app) — not in the cloud. Clearing your browser data or removing the app deletes them, so keep your own copies of anything important.',
          'FLARE EDIT\'s AI tools (for example auto captions, background removal, smart reframe and object removal) run entirely on your device. Their models are served by flareedit.com, except the speech-recognition model used for auto captions, which your browser downloads from Hugging Face\'s model hub the first time you use captions. Only the model file is downloaded; your media is never sent.',
          'FLARE VISION (image generation) and FLARE MOTION (video generation) are FLAMESONE\'s AI generation features, built on open-licence models (FLUX.1 by Black Forest Labs and Wan 2.1 by Alibaba). They are not available yet, and no data is sent anywhere for them today. Before they are switched on, this policy will name the service that runs them and what it receives, and the editor will tell you before anything is sent.',
        ],
      },
      {
        h: 'What we collect',
        body: [
          {
            list: [
              'Account data: your name, email address and, if you sign in with Google, your Google profile name and picture. Passwords are handled by our authentication provider and stored only as secure hashes; we never see them.',
              'Plan and billing records: your plan, start and expiry dates, and for each payment the Razorpay order and payment IDs, amount, currency, status, date and receipt number. We do not receive or store card numbers, UPI PINs or bank credentials.',
              'Service messages: in-app notifications and the transactional emails we send you (welcome, receipts, plan reminders).',
              'Email preferences: whether you want product-update emails (announcements about FLARE EDIT). This is switched on when you create an account; you can switch it off at any time in Account → Settings → Email updates.',
              'Technical data: when your browser or the app contacts our servers, our hosting provider records standard request data such as IP address, time, browser/app version and the page or API requested. The Windows app also checks flareedit.com for updates.',
              'Support messages you send us by email.',
            ],
          },
          'We do not use analytics, advertising or tracking tools, and we do not sell or rent personal data.',
        ],
      },
      {
        h: 'Why we use it (and the legal basis)',
        body: [
          {
            list: [
              'To create and secure your account and sign you in — to provide the service you asked for.',
              'To process payments, activate plans, send receipts and expiry reminders — to perform our contract with you and meet tax and accounting obligations.',
              'To send product-update emails while "Email updates" is on — with your consent, which you can withdraw in Account → Settings.',
              'To answer support requests and handle legal requests — with your consent / as required by law.',
              'To keep FLARE EDIT secure and prevent abuse — legitimate uses permitted by law.',
            ],
          },
          'Under India\'s Digital Personal Data Protection Act, 2023 you consent to this processing when you create an account. You can withdraw consent at any time by deleting your account (below); this does not affect processing already carried out.',
        ],
      },
      {
        h: 'Who processes your data',
        body: [
          {
            list: [
              'Supabase — authentication, account and plan database. [[Supabase project region]].',
              'Google — "Continue with Google" sign-in (Google receives the sign-in request under its own privacy policy); Gmail is used to send our transactional emails; Google Fonts supplies the web fonts (your browser requests them from Google).',
              'Razorpay — payment processing (cards, UPI, net banking, wallets). Razorpay handles your payment details under its own privacy policy and RBI rules.',
              'Vercel — hosting of the website, the API and the app\'s update files.',
              'Hugging Face — serves the speech-recognition model file for auto captions (a download only; it receives standard request data such as your IP address, never your media).',
            ],
          },
          'These providers process data on our instructions or as independent controllers for their own services. Some are located outside India, so your data may be processed in other countries with appropriate safeguards.',
        ],
      },
      {
        h: 'How long we keep it',
        body: [
          'Account data is kept while your account exists. Payment records are kept for as long as Indian tax and accounting law requires ([[retention period, e.g. 8 years]]), even after the account is deleted. Hosting logs are kept by our provider for a short period. Emails you send us are kept as long as needed to resolve your request.',
        ],
      },
      {
        h: 'Your rights and how to delete your account',
        body: [
          'You can see your account details, plan and payments in your dashboard, change your name, password and email preferences in Account → Settings, and ask us at any time for a copy of your data, a correction (including a new email address) or erasure of your account.',
          `To delete your account, email ${CONTACT} from your account email with the subject "Delete my FLARE EDIT account". We delete the account, profile and notifications within [[30]] days and confirm by email; payment records required by law are retained as described above. Your projects and exports are on your device and are not affected.`,
          'You may nominate another person to exercise your rights in case of death or incapacity, and you may complain to the Data Protection Board of India if you are not satisfied with our response.',
          'If you are in the EU/UK or another region with its own privacy law, you have the rights that law gives you (access, rectification, erasure, restriction, portability, objection); contact us to use them.',
        ],
      },
      {
        h: 'Security',
        body: [
          'All traffic uses HTTPS. Database rows are protected by row-level security so each account can read only its own data; secret keys stay on the server. Sign-in uses Supabase Auth with PKCE; the Windows app only installs updates signed with our private key. No system is perfectly secure — if a breach affects your data we will notify you and the authorities as the law requires.',
        ],
      },
      {
        h: 'Children',
        body: ['FLARE EDIT is intended for users aged 18 or older. If you are under 18 you may use it only with the verifiable consent of a parent or legal guardian. We do not knowingly track children or target advertising at them.'],
      },
      { h: 'Changes', body: ['We will post changes here with a new "Last updated" date, and tell you in the app or by email before material changes take effect.'] },
      { h: 'Contact', body: [contact('Privacy request')] },
    ],
  },
  {
    slug: 'terms',
    title: 'Terms & Conditions',
    short: 'Terms',
    intro:
      'These Terms govern your use of FLARE EDIT — the website, web editor, Windows app and related services operated by FLAMESONE. By creating an account or using FLARE EDIT you agree to them. If you do not agree, do not use FLARE EDIT.',
    sections: [
      { h: 'Eligibility', body: ['You must be at least 18, or use FLARE EDIT with the consent and supervision of a parent or guardian, and be able to form a binding contract. If you use FLARE EDIT for an organisation, you confirm you may bind it.'] },
      {
        h: 'Your account',
        body: ['Keep your sign-in details secure and accurate. One person per account; do not share accounts. You are responsible for activity under your account. Tell us at once if you suspect unauthorised use.'],
      },
      {
        h: 'Plans',
        body: [
          'The Free plan (FLARE EDIT) includes the core editor. Paid plans (PLUS, PRO, ULTRA) unlock additional tools for a fixed period, as described on the pricing page and in the Subscription & Billing Policy. Payments, renewals, cancellations and refunds are covered by the Subscription & Billing Policy and the Refund & Cancellation Policy, which form part of these Terms.',
        ],
      },
      {
        h: 'Software licence',
        body: ['The FLARE EDIT software — including the Windows app — is licensed, not sold, under the End User License Agreement (EULA).'],
      },
      {
        h: 'Your content',
        body: [
          'You keep all rights in the footage, audio, images and projects you use and in the videos you export. We do not claim ownership of your content and do not use it to train AI models.',
          'You need the rights to everything you edit or publish. When AI generation (FLARE VISION / FLARE MOTION) becomes available and you use it, you give us and the service that runs it the limited permission needed to process what you submit and return the result.',
        ],
      },
      { h: 'Acceptable use', body: ['You must follow the Acceptable Use Policy. We may suspend or close accounts that break it or these Terms.'] },
      {
        h: 'Third-party services',
        body: ['Sign-in, payments, email, hosting and model downloads rely on third parties (Supabase, Google, Razorpay, Vercel, Hugging Face). Their terms also apply to your use of their services, and we are not responsible for their availability.'],
      },
      {
        h: 'Availability and changes',
        body: [
          'We work to keep FLARE EDIT available and to improve it, but features may change and the service may be interrupted for maintenance, updates or reasons outside our control. Features shown as "coming soon" or locked (for example 8K and 10K export) are not yet available and are not part of any current plan.',
        ],
      },
      {
        h: 'Disclaimers',
        body: [
          'FLARE EDIT is provided "as is". To the extent the law allows, we do not guarantee that it is error-free or suitable for a particular purpose, or that exports will play on every device. Keep your own copies of original footage and finished exports. AI-generated output can be inaccurate or unexpected; review it before use.',
          'Nothing in these Terms limits your rights as a consumer under the Consumer Protection Act, 2019 or other law that cannot be excluded.',
        ],
      },
      {
        h: 'Limitation of liability',
        body: [
          'To the extent the law allows, FLAMESONE is not liable for indirect or consequential losses, loss of profits, data or goodwill, and our total liability for any claim relating to FLARE EDIT is limited to the amount you paid us in the 12 months before the claim. This does not limit liability for fraud, gross negligence or anything that cannot be limited by law.',
        ],
      },
      { h: 'Ending use', body: ['You can stop using FLARE EDIT and ask us to delete your account at any time (see the Privacy Policy). We may suspend or end access for serious or repeated breaches, with notice where reasonable.'] },
      {
        h: 'Governing law and disputes',
        body: [
          'These Terms are governed by the laws of India. Please contact us first — most problems can be solved quickly. If a dispute cannot be resolved within 30 days, it may be referred to the courts at [[city, state]], India, without affecting any right you have to approach a consumer commission or the courts where you live.',
          `Grievance Officer (Consumer Protection (E-Commerce) Rules, 2020): [[name]], ${CONTACT}. We acknowledge complaints within 48 hours and aim to resolve them within one month.`,
        ],
      },
      { h: 'Changes to these Terms', body: ['We will post updated Terms here and notify you before material changes take effect. Continuing to use FLARE EDIT after that means you accept them.'] },
      { h: 'Contact', body: [contact('Terms question')] },
    ],
  },
  {
    slug: 'eula',
    title: 'End User License Agreement',
    short: 'EULA',
    intro:
      'This End User License Agreement ("EULA") is between you and FLAMESONE for the FLARE EDIT software, including the FLARE EDIT app for Windows, its updates and the web editor. By installing or using FLARE EDIT you accept this EULA. If you do not accept it, do not install or use the software.',
    sections: [
      {
        h: '1. Ownership',
        body: [
          'FLARE EDIT is owned by FLAMESONE. The FLARE EDIT and FLAMESONE names and logos, the source code, the user-interface designs and other original assets are FLAMESONE\'s intellectual property and are protected by copyright, trademark and other laws. FLARE EDIT is licensed to you, not sold.',
        ],
      },
      {
        h: '2. Licence',
        body: [
          'FLAMESONE grants you a personal, non-exclusive, non-transferable, revocable licence to install and use FLARE EDIT on devices you own or control, to create videos for personal or commercial purposes, with the features of the plan your account has at the time. Paid features are licensed for the period of your plan; when it ends, the account returns to the Free plan.',
        ],
      },
      {
        h: '3. Restrictions',
        body: [
          'Except where the law expressly allows it despite this restriction, you must not:',
          {
            list: [
              'copy, sell, rent, sublicense or redistribute FLARE EDIT or its installer, other than sharing the official download link;',
              'crack, patch, or bypass sign-in, plan checks, locks or update signatures;',
              'reverse engineer, decompile or disassemble the software;',
              'remove copyright notices or use the FLAMESONE or FLARE EDIT brand without permission;',
              'use FLARE EDIT in breach of the Acceptable Use Policy or the law.',
            ],
          },
        ],
      },
      {
        h: '4. Your content',
        body: ['You own the projects you create and the videos you export, together with whatever rights you hold in your source material. FLAMESONE claims no rights in them.'],
      },
      {
        h: '5. Third-party components',
        body: [
          'FLARE EDIT includes or uses third-party software and content under their own licences, which take precedence for those components: open-source libraries (for example React, Supabase client libraries, Tauri, ONNX Runtime and MediaPipe), the Microsoft Edge WebView2 runtime, video codecs provided by your operating system or browser, fonts (for example from Google Fonts under the SIL Open Font License), AI models (FLUX.1 [schnell] and Wan 2.1, Apache-2.0) and sample media and templates. [[Full third-party notices list]].',
        ],
      },
      {
        h: '6. Updates and internet use',
        body: [
          'The Windows app checks flareedit.com for updates and offers to install them; updates are verified with FLAMESONE\'s signature before installation. Sign-in, plan checks, payments and the first download of the captions model need an internet connection.',
        ],
      },
      { h: '7. Plans and payments', body: ['Plans, renewals and refunds are governed by the Subscription & Billing Policy and the Refund & Cancellation Policy.'] },
      { h: '8. Termination', body: ['This licence ends automatically if you materially breach this EULA. You may end it at any time by uninstalling FLARE EDIT and deleting your account.'] },
      {
        h: '9. Warranty and liability',
        body: [
          'The software is provided "as is" without warranties to the extent the law allows. FLAMESONE\'s liability is limited as set out in the Terms & Conditions. Your statutory consumer rights are not affected.',
        ],
      },
      { h: '10. Governing law', body: ['This EULA is governed by the laws of India, with disputes handled as described in the Terms & Conditions.'] },
      { h: 'Contact', body: [contact('Licence question')] },
    ],
  },
  {
    slug: 'cookies',
    title: 'Cookie Policy',
    short: 'Cookies',
    intro: 'This policy explains the small amounts of data FLARE EDIT stores in your browser or app, and the cookies third parties may set when you use their services through FLARE EDIT.',
    sections: [
      {
        h: 'What FLARE EDIT stores',
        body: [
          'FLARE EDIT does not use advertising or analytics cookies. It uses your browser\'s (or the app\'s) local storage only for things that are strictly necessary or that you choose:',
          {
            list: [
              'flare.auth — keeps you signed in (Supabase session). Strictly necessary.',
              'Panel sizes in the editor — remembers your layout. Preference.',
              'flare.update.later — remembers "Update later" in the Windows app. Preference.',
              'flare.legal — records that you read the privacy notice in the Windows app (document version and date).',
            ],
          },
          'Because these are strictly necessary or simple preferences that stay on your device, no consent banner is shown.',
        ],
      },
      {
        h: 'Third-party cookies',
        body: [
          'When you pay, Razorpay\'s checkout may set cookies needed for payment security and fraud prevention. When you choose "Continue with Google", Google\'s sign-in pages use Google\'s cookies. Those are governed by Razorpay\'s and Google\'s own policies.',
        ],
      },
      { h: 'Managing storage', body: ['You can clear site data in your browser settings at any time; you will then be signed out. In the Windows app, signing out clears the session.'] },
      { h: 'Contact', body: [contact('Cookie question')] },
    ],
  },
  {
    slug: 'refunds',
    title: 'Refund & Cancellation Policy',
    short: 'Refunds',
    intro: 'FLARE EDIT paid plans are one-time payments for a fixed period. This policy explains cancellations and when you can get a refund.',
    sections: [
      {
        h: 'No automatic renewal',
        body: ['Paid plans are not subscriptions that renew by themselves. Each payment buys a fixed period of 1, 10, 20 or 48 months (a month is 30 days), paid once upfront; PLUS and PRO purchases also include 1 extra year free. Nothing is charged again unless you choose to renew.'],
      },
      {
        h: 'Cancelling',
        body: ['There is nothing to cancel: if you do not renew, your plan stays active until its expiry date and your account then returns to the Free plan. Your projects and exported videos on your device are not affected.'],
      },
      {
        h: 'When you get a refund',
        body: [
          {
            list: [
              'Payment debited but plan not activated: plans normally activate within minutes; if a failed or incomplete payment was debited, your bank or Razorpay usually reverses it automatically within 5–7 working days. If it does not, contact us and we will refund it.',
              'Duplicate payment for the same plan period: we refund the duplicate.',
              'A paid feature you bought does not work and we cannot fix it within a reasonable time: we refund that payment.',
            ],
          },
          'Because a plan is activated immediately and delivers digital content at once, other payments are not refundable once the plan is active, except where the law requires otherwise. [[Confirm: any additional refund window FLAMESONE wishes to offer]].',
        ],
      },
      {
        h: 'How to ask',
        body: [
          `Email ${CONTACT} from your account email with the subject "Refund request", your receipt number (from the receipt email or Account → Payments) and the reason. Approved refunds are made to the original payment method through Razorpay within [[5–7]] working days of approval; your bank may take a few more days to show it.`,
        ],
      },
      { h: 'Contact', body: [contact('Refund request')] },
    ],
  },
  {
    slug: 'billing',
    title: 'Subscription & Billing Policy',
    short: 'Billing',
    intro: 'How FLARE EDIT plans, prices, payments, renewals and expiry work.',
    sections: [
      {
        h: 'Plans',
        body: [
          {
            list: [
              'FLARE EDIT (Free) — the core editor with 720p and 1080p export. Free, no time limit.',
              'FLARE EDIT PLUS — per month: ₹299 / $4.99 for 1 month, ₹199 / $2.99 for 10 months, ₹149 / $1.99 for 20 months, ₹99 / $1.49 for 48 months. Includes 20 AI credits a month during the paid months.',
              'FLARE EDIT PRO — per month: ₹599 / $8.99 for 1 month, ₹399 / $5.99 for 10 months, ₹299 / $4.99 for 20 months, ₹199 / $2.99 for 48 months; adds 2K (1440p) export. Includes 60 AI credits a month during the paid months.',
              'FLARE EDIT ULTRA — per month: ₹999 / $14.99 for 1 month, ₹799 / $11.99 for 10 months, ₹599 / $8.99 for 20 months, ₹499 / $6.99 for 48 months; adds 4K, 8K and 10K export and unlocks every AI tool, including FLARE VISION and FLARE MOTION once they are available. Includes 200 AI credits a month.',
              'The whole period is paid once upfront (for example 48 × ₹99 = ₹4,752 for PLUS on 48 months). Every PLUS or PRO purchase also adds 1 extra year free on top of the paid months; the extra year includes every editing tool and on-device AI tool, but no AI generation credits.',
              'AI credits pay for AI image and video generation (FLARE VISION and FLARE MOTION) on our servers: 1 credit per image, 20 per 5-second 480p video, 40 per 5-second 720p video or video edit. Credits reset on the 1st of each month and do not roll over. Editing tools that run on your own device do not use credits.',
            ],
          },
          'Each plan includes everything in the plans below it. The pricing page always shows current features and prices. You can pay in US Dollars (USD, international cards) or in Indian Rupees (INR — UPI, cards, net banking and wallets); the amount charged is the one shown at checkout. INR prices include 18% GST; USD prices for customers outside India carry no Indian GST. If your card or bank account is in another currency, your bank may apply its own conversion rate and fees.',
        ],
      },
      {
        h: 'Paying',
        body: [
          'Payments are processed by Razorpay (cards, UPI, net banking and wallets as Razorpay offers). On the website, checkout runs on flareedit.com; the Windows app opens checkout in your browser and picks up the new plan automatically. Your plan activates as soon as Razorpay confirms the payment, and a receipt is emailed to you and listed under Account → Payments. You need a verified email address to buy a plan.',
          'Promotional or coupon codes, when offered, may grant a plan for free or a discount at checkout, under the terms stated with the code. Each code can be used once per account.',
        ],
      },
      {
        h: 'Promotions',
        body: [
          'PLUS free for the first year: every new FLARE EDIT account can claim FLARE EDIT PLUS free for 365 days from its dashboard (after the email address is verified); the 365 days start when it is claimed. It is given once per account, needs no card and is never charged. When the year ends the account moves to FLARE EDIT (Free) unless a plan is bought; we remind you before it ends. The free year includes every PLUS editing tool but no AI generation credits.',
          'V2 – Free for 1 Year: accounts created before the 1 / 10 / 20 / 48-month pricing started in December 2026 keep FLARE EDIT PLUS free until 7 December 2027, with no payment and no card needed. Accounts created after that start on FLARE EDIT (Free). Accounts with PRO or ULTRA keep their own plan. The free PLUS includes every PLUS editing tool but no AI generation credits.',
          'The promotion ends automatically on 7 December 2027. We tell you in your dashboard and by email 30 days, 7 days and 1 day before it ends. Afterwards your account returns to FLARE EDIT (Free) unless you choose a paid plan; nothing is ever charged automatically and your projects are not affected.',
        ],
      },
      {
        h: 'Expiry and renewal',
        body: [
          'Plans do not renew automatically and no card is stored for future charges. We remind you by email and in your dashboard about 3 days before your plan expires. If you renew the same plan before it expires, the new period (1, 10, 20 or 48 months, plus the free year for PLUS and PRO) is added on top of the time you have left. A renewal costs the price shown at checkout for the period you choose then. When a plan expires the account returns to the Free plan; paid features lock again, but nothing on your device is deleted.',
          'You can move up to a higher plan at any time. You cannot buy a lower plan while a higher one is active, because the higher plan already includes it.',
        ],
      },
      { h: 'Price changes', body: ['We may change prices or plan contents for future purchases. Changes never affect a period you have already paid for.'] },
      { h: 'Cancellations and refunds', body: ['See the Refund & Cancellation Policy.'] },
      { h: 'Contact', body: [contact('Billing question')] },
    ],
  },
  {
    slug: 'acceptable-use',
    title: 'Acceptable Use Policy',
    short: 'Acceptable use',
    intro: 'FLARE EDIT is for creating. To keep it safe and lawful for everyone, you agree not to use it to do any of the following.',
    sections: [
      {
        h: 'Content',
        body: [
          {
            list: [
              'Create or share child sexual abuse material, or any sexual content involving minors.',
              'Create non-consensual intimate imagery, or sexual or deceptive deepfakes of real people without their consent.',
              'Impersonate people or organisations, or create content intended to mislead people about real events in a way that could cause harm (including election misinformation).',
              'Promote terrorism or violent extremism, or incite violence, hatred or harassment against people or groups.',
              'Infringe copyright, trademarks, privacy or publicity rights — only edit and publish material you have the right to use.',
              'Break any other applicable law, including India\'s Information Technology Act, 2000 and its rules.',
            ],
          },
        ],
      },
      {
        h: 'The service',
        body: [
          {
            list: [
              'Crack, bypass or tamper with sign-in, plan locks, payments or update signatures.',
              'Share or resell accounts or access.',
              'Overload, attack, probe or scrape our servers or API, or use automated means to generate AI content at scale.',
              'Distribute malware or modified versions of FLARE EDIT.',
            ],
          },
        ],
      },
      {
        h: 'Enforcement',
        body: [`We may remove access to cloud features, suspend or close accounts and report illegal content to the authorities. Report misuse to ${CONTACT} with the subject "Abuse report".`],
      },
    ],
  },
  {
    slug: 'copyright',
    title: 'Copyright & Intellectual Property Policy',
    short: 'Copyright',
    intro: 'How intellectual property works in FLARE EDIT — ours, yours and third parties\' — and how to report infringement.',
    sections: [
      {
        h: 'FLAMESONE\'s rights',
        body: [
          'FLARE EDIT, FLAMESONE, FLARE VISION, FLARE MOTION and FLARE AI, their logos, the software, its source code, user-interface designs, templates and other original assets belong to FLAMESONE. You may not copy or use them except as the EULA allows. [[Confirm: registered trademarks, if any]].',
          'The open-licence AI models that FLARE EDIT features are built on — for example Whisper (OpenAI), FLUX.1 (Black Forest Labs) and Wan 2.1 (Alibaba) — remain the property of their owners and are used under their own licences. FLAMESONE owns the FLARE EDIT features, names and software built around them, not the underlying models.',
        ],
      },
      {
        h: 'Your rights',
        body: ['You own the projects you create and the videos you export, subject to the rights of others in any material you include. We do not claim ownership of your content.'],
      },
      {
        h: 'Third-party material',
        body: [
          'Libraries, codecs, fonts, stock media, sample clips, templates and AI models included with or used by FLARE EDIT remain the property of their owners and are used under their licences. Where a sample clip or asset has its own licence terms, those terms apply when you use it in your videos.',
          'AI-generated output may not be protected by copyright in every country, and may resemble existing works; check it before commercial use.',
        ],
      },
      {
        h: 'Reporting infringement',
        body: [
          `If you believe something made available through FLARE EDIT infringes your rights, email ${CONTACT} with the subject "Copyright notice" and include: your contact details; the work you own; where the infringing material is; a statement that you believe in good faith the use is not authorised; and a statement that the information is accurate and that you are the owner or authorised to act for the owner. We respond within [[36 hours / 15 days]] as required by Indian law, and may remove material and suspend repeat infringers.`,
          'If your content was removed and you believe that was a mistake, reply with your explanation and we will review it.',
        ],
      },
      { h: 'Contact', body: [contact('Copyright notice')] },
    ],
  },
];

export const docBySlug = (slug) => DOCS.find((d) => d.slug === slug);

/** Link to a legal page: pretty URLs on the website; the bundled page (works offline) in the Windows app. */
export const legalHref = (slug, desktop = false) => (desktop ? `/legal.html?doc=${slug}` : `/legal/${slug}`);
