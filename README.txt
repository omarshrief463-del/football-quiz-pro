Football Quiz Pro 21.2.2 — DUEL FREEZE, VERSION & UPDATE FIXES

NEW: Added weekly (rolling 7-day), monthly (rolling 30-day), and all-time leaderboard periods.
NEW: Top 100 opted-in players are shown with points, verified round count, and best accuracy.
PRIVACY: Existing explicit leaderboardOptIn consent is required; players can opt out at any time.
SCORING: Uses server-verified secure-round results only. Local-only quiz results are not counted.
SAFE: Existing accounts, progress, question reports, payments, AdSense, and database settings retained.

Football Quiz Pro 21.1.0 — SMART QUESTION REPORTS

NEW: Signed-in players can report a question after answering in standard and verified rounds.
NEW: Report reasons include incorrect answer, duplicate, unclear wording, outdated information, and other.
SAFEGUARDS: Auth required, per-user rate limit, duplicate report protection for the same question within 24 hours, bounded report storage.
ADMIN: New moderation queue in admin.html with counts and actions to resolve, reject, or reopen reports.
STORAGE: Reports persist to question-reports.json in local mode and the existing PostgreSQL JSONB state when DATABASE_URL is configured.
SAFE: Existing questions, accounts, progress, Google login, payment settings, AdSense, and game flows retained.

Football Quiz Pro 21.0.4 — COMPACT ACCOUNT DASHBOARD

UI: Reduced the height and padding of player level, accuracy, streak, next-goal, weekly-cup, and action cards.
UI: Reorganized the account progress actions into a compact two-column mobile layout.
SAFE: Existing DOM IDs, event handlers, account data, progress calculations, and all application flows retained.

Football Quiz Pro 21.0.3 — MOBILE VISUAL REDESIGN

UI: Reworked the home hero into a compact, clearer layout with a high-contrast primary action.
UI: Refined category cards, spacing, typography, top header, and bottom navigation for small screens.
UI: Added a fresh asset cache-busting version for the brand logo and app icons.
SAFE: Existing application actions, IDs, game data, account flows, payment integrations, ads configuration, and database schema retained.

Football Quiz Pro 21.0.2 — NEW BRAND & PLAYER MENU

NEW: Original Football Quiz Pro shield/football logo in SVG and matching 180/192/512 PNG app icons.
NEW: Cleaner player menu headings and a live search field that filters existing shortcuts without changing their actions.
UI: Refreshed dark stadium-inspired colors, gold/cyan accents, card borders, and keyboard focus states.
SAFE: Existing account, game, progress, Google login, Paymob, AdSense, database, admin, and room logic/configuration retained.

Football Quiz Pro 21.0.1 — VERSION ALIGNMENT & QUESTION BANK VALIDATION

FIX: Unified the current release number across package.json, manifest.webmanifest, the visible site footer, the in-app release history, and the API version source.
FIX: Service Worker shell cache advanced to fqp-shell-v66 so installed clients can fetch the updated interface.
FIX: Added automated validation for the server-side question bank and confirmed that questions.json and data/questions.json are identical.
Question bank clarification:
- Local stage game: 500 unique questions, arranged into 20 stages of 25 questions each (validated by validate.js).
- Server-side modes: 550 unique questions for server-backed rooms/rounds (550 total, including 50 additional server questions; validated by validate-server-bank.mjs).
These are two separate pools by design; 500 and 550 are not competing totals for the same bank.
Preserves existing accounts, Google OAuth, Paymob, AdSense, progress, game modes, admin tools, and configuration files.

Football Quiz Pro 21.0.0 — Player Analytics & Achievement Hub
NEW: Unified player analytics for local practice and server-verified results, with level/XP progress, recent verified rounds, and expanded achievement tracking.
Preserves the separate 500-question local stage bank and 550-question server-side bank.

Football Quiz Pro 20.0.0 — Friends Knockout Tournaments

NEW: Private 4/8-player knockout tournaments with invite codes, server-owned match questions and scoring, automatic bracket progression, and a champion result. Tie-break: correct answers, then a fair random draw if still tied.

Important: tournament lobbies and active matches are held in server memory in this release. They are single-process and are cleared if the server restarts; do not treat them as persistent tournament records.

Football Quiz Pro 19.0.0 — Weekly Cup

NEW: Added a weekly cup challenge: 30 correct answers per local week grants 250 bonus points once. Progress is stored with the existing player progress and sync flow.

Preserves existing Google OAuth, Paymob, AdSense, accounts, game modes, and existing files/configuration.

Football Quiz Pro v18.2.1 — FOOTER VERSION SYNC FIX
FIX: Visible footer, package metadata, and API health version now match at 18.2.1.
FIX: Manual update checker and Service Worker registration use build 18.2.1.
FIX: Advanced PWA shell cache from v59 to v60 so installed apps fetch the corrected interface.
Preserved existing features and all project files. ZIP keeps all files inside one top-level Football-Quiz-Pro folder.

Football Quiz Pro v17.2.1 — WEEKLY CUP + MANUAL UPDATE CHECK
======================================================
NEW: Weekly tournament with a fixed 10-question set shared by all players during the same UTC week.
NEW: Saves best weekly score, attempts and earned badge locally on the device; clearly distinguished from the server-verified global leaderboard.
NEW: Manual “التحقق من وجود تحديث” button checks the Service Worker and API release version, then offers the existing update action when a waiting worker is found.
FIX: Stronger no-assist detection also watches the hint control and page updates, keeping lifelines hidden during speed mode.
PWA shell cache advanced to fqp-shell-v50.
Version: 17.2.1. Existing question bank, accounts, friend rooms, verified rounds, SEO, AdSense, server leaderboard and other features preserved.
ZIP keeps all files inside one top-level Football-Quiz-Pro folder.

Football Quiz Pro v16.3.0 — DUEL + HISTORY + HARD NO-ASSIST LOCK

NEW: Local 1-vs-1 pass-and-play duel: 10 questions, alternating turns, 5 questions per player, automatic winner/tie result.
NEW: Recent rounds history: stores and displays the latest 10 completed local rounds with mode, score, correct answers and date.
FIX: Speed Challenge lifeline row is now force-hidden with hidden/inert/ARIA state and pointer-event blocking; no helper action can run in no-assist, penalty, duel or verified rounds.
FIX: Main helper control is disabled consistently in every blocked round; the speed round keeps a clear “بدون مساعدات” indicator.
NEW labels are used only on features introduced in this release; older tournament map, penalty shootout, daily challenge and mistake review are not marked NEW.
PWA shell cache bumped to v49 so installed clients can detect the new release.

Preserved: 500-question bank, 20 stages, existing player progress, accounts, friend rooms, verified rounds, admin panel, SEO files, AdSense configuration, PWA install/update flow, existing modes and helper inventory.
ZIP structure: all project files are inside one top-level Football-Quiz-Pro folder.

Football Quiz Pro v16.2.3 — NO-ASSIST ROUND VISIBILITY FIX

NEW: Robustly hides all three lifeline buttons during Speed Challenge / no-assist rounds.
NEW: Adds a round-label observer and explicit hidden/ARIA state so late UI updates cannot reveal lifelines.
NEW: Visible footer version now matches package version 16.2.3.
PWA shell cache bumped to v48.

Football Quiz Pro v16.2.2 — إصلاح قفل المساعدات في تحدي السرعة
- NEW: إخفاء جميع أزرار المساعدات فعليًا في وضع تحدي السرعة.
- NEW: منع تنفيذ أي إجراء مساعدة بالنقر حتى لو كانت الواجهة تحتفظ بحالة قديمة.
- إصلاح توافق حالة الجولة مع واجهة التطبيق المثبتة PWA.
- Service Worker cache: fqp-shell-v47.

FOOTBALL QUIZ PRO — RELEASE 16.2.2

NEW — FAIR SPEED CHALLENGE
- NEW: Clear in-round indicator that speed challenge runs with all assists locked.
- Fixed: Hide all three lifeline controls (remove two answers, change question, +15 seconds) during speed challenge.
- Fixed: Block lifeline click handlers in speed challenge and verified rounds, not just visually disable the main hint button.
- Cleanup: Removed NEW labels from features introduced in earlier releases; NEW is reserved for this release's addition.
- Service worker shell cache advanced to v46 for update delivery.

Preserved: speed challenge, tournament map, penalty shootout, daily challenge, mistake review, 500-question bank, 20 stages, accounts, friend rooms, verified rounds, admin panel, SEO, AdSense configuration and PWA update flow.

FOOTBALL QUIZ PRO — RELEASE 16.2.0

NEW — SPEED CHALLENGE
- Added a 10-question speed challenge from the home screen.
- Each question has a 10-second answer window.
- Speed mode uses the existing 500-question bank and avoids previously seen questions.
- Best correct-answer count and number of speed rounds are saved in local player progress.
- Speed challenge is free and marked NEW in the interface.
- Service worker shell cache advanced to v45.

Preserved: SEO metadata, sitemap, 500-question bank, 20 stages, accounts, friend rooms, verified rounds, admin panel, AdSense configuration and PWA update flow.

FOOTBALL QUIZ PRO — RELEASE 16.1.0

NEW — SEO & DISCOVERABILITY
- Improved Arabic search description and page title.
- Added canonical URL, robots directives, Open Graph and Twitter sharing metadata.
- Added WebApplication structured data describing the free Arabic football quiz.
- Added crawlable introduction and FAQ content to the home page.
- Kept sitemap.xml and robots.txt aligned with the published site URL.
- Service worker shell cache: v44.

Preserved: the existing 500-question bank, 20 stages, accounts, friend rooms, verified rounds, admin panel, tournament map, penalty shootout, daily challenge, mistake review, lifelines, AdSense configuration, and PWA update flow.

All current gameplay remains free. The ZIP contains one top-level Football-Quiz-Pro folder.

FOOTBALL QUIZ PRO 16.0.2 — REVIEWED HOTFIX
=================================================
NEW FEATURES
- NEW: Tournament map for the 20 stages, showing unlocked stages and earned stars.
- NEW: Five-shot penalty shootout mode.
- NEW: Daily challenge with a date-seeded question set and once-per-day completion.
- NEW: Review mode for previously missed questions.
- NEW: Three in-round lifelines: remove two answers, swap question, and add 15 seconds.
- NEW: NEW labels on the v16 gameplay modes.
FIXES
- Fixed progress reset so old mistake-review entries and stage stars are cleared too.
- Updated package description and GitHub upload instructions to v16.0.2.
- Added app icons to the service-worker precache for better offline availability.
- Advanced the PWA shell cache to fqp-shell-v42.
- Preserved the 500-question bank, 20 stages, accounts, friend rooms, verified rounds, admin tools, AdSense setup and update prompt.
- ZIP contains one top-level Football-Quiz-Pro folder.

FOOTBALL QUIZ PRO 14.2.0 — PWA AUTO-UPDATE
===========================================
- Set the project/package release version to 14.2.0.
- Advanced the service-worker shell cache to fqp-shell-v38.
- Added automatic update checks when the app opens, returns to the foreground, and periodically while open.
- Added an in-app “تحديث جديد جاهز” notice with Update now / Later actions.
- New service-worker versions wait for the user's confirmation before activation.
- Preserved the AdSense publisher script and existing project files.
- ZIP delivery contains one top-level Football-Quiz-Pro folder.

FOOTBALL QUIZ PRO 14.0.0 – STABILITY & FREE MODE

Release updates
- Unified the package and health API release version at 14.0.0.
- Made the PostgreSQL driver a conditional runtime import: local development can start with JSON storage when DATABASE_URL is absent, while configured PostgreSQL deployments still require the pg package.
- Advanced the PWA shell cache to v35 so clients refresh the app shell.
- Kept all player features free; membership checkout and payment webhooks remain disabled.
- Preserved the 500-question, 20-stage local bank and the separate server question bank.
- ZIP delivery uses one top-level Football-Quiz-Pro folder.


- Friend-room start now reloads and validates the bundled data/questions.json bank at match start, preventing stale/empty database snapshots from producing a 0-question room.
- Added a leave-room action for every room member; if the host leaves, host control transfers to the next player, and empty rooms are removed.
- Rebuilt the achievements panel with visible progress totals and a delegated click handler to prevent silent button failures.
- Improved verified-round entry feedback and shows useful errors inside the page instead of only a hidden notice.
- All features remain free; no payment setup is required.
- ZIP contains one top-level Football-Quiz-Pro folder.

- Repaired question-bank loading by merging bundled seed questions with persisted database questions. This recovers rooms when older database state contains an empty, stale, or malformed question array.
- Added 50 additional football questions for friend-room matches (550 server-side questions total).
- Hardened wallet/mission state normalization so malformed historical mission-claim values cannot crash wallet reads.
- Hardened daily statistics against malformed historical result values.
- Friend rooms now validate the complete question shape and return a useful diagnostic if the server question pool is genuinely unavailable.
- Bumped the PWA cache version so clients receive the updated application shell.
- All player features remain free in this build; payments and ads remain disabled.
- ZIP contains one top-level Football-Quiz-Pro folder.

FOOTBALL QUIZ PRO 13.3.5 — FREE MODE
===================================
CURRENT ACCESS POLICY
- All currently implemented player features are free for every user.
- No membership payment or Paymob checkout is available in this release.
- Membership API reports Free only; checkout and payment webhooks are disabled.
- Planned paid features may be introduced in a future release after clear notice.

FOOTBALL QUIZ PRO 12.0 — ULTIMATE FOUNDATION
===========================================

Release updates
---------------
- Unified the application/package/API version at 12.0.0 (the previous health endpoint incorrectly reported 10.0.0).
- Health endpoint now performs a lightweight PostgreSQL connectivity check and returns HTTP 503 when the configured database cannot be reached. It reports the storage mode and Node runtime without exposing credentials.
- Service-worker cache advanced to v34 so returning PWA users receive the updated shell.
- Preserved the existing 500-question local bank and added 50 server-side friend-room questions (550 server questions total), plus the 20-stage local quiz, account system, admin question tools, verified server rounds, opt-in verified leaderboard, friend challenge rooms, backup/restore, PWA shell and optional disabled-by-default AdSense placements.

Important deployment and production limits
------------------------------------------
- This is still a single-process MVP. Login sessions, active verified rounds and friend rooms are held in memory and are cleared on process restart. Friend rooms use polling, not WebSockets.
- PostgreSQL persistence currently uses one JSONB singleton row. It is suitable only for small-scale testing; it is not a high-concurrency production data model.
- Local JSON fallback is for development only. Set DATABASE_URL in the hosting provider's secret/environment settings; never commit credentials or send connection strings in chat.
- Verified-round results are server-checked, but do not use points, virtual coins, local achievements or friend-room results for cash prizes or valuable rewards.
- AdSense remains disabled until a real approved publisher ID and real ad-unit IDs are configured. No billing, paid subscription checkout, AdMob native Android integration or native Android project is included.
- Before public launch, complete browser/mobile QA, live PostgreSQL deployment tests, backup/restore testing, privacy/consent review, accessibility review, load testing and an independent security review.


FOOTBALL QUIZ PRO 11.1 — ADVERTISING FOUNDATION
================================================
- Added two optional AdSense display placements on the home screen, outside active quiz/gameplay screens.
- Ad code is disabled by default. No ad requests are made until you have a real approved AdSense publisher ID, real ad-unit slot IDs, and explicitly enable the configuration.
- No fake ad IDs, fake impressions, click incentives, or placeholder ads are used.
- PWA service worker cache bumped to v16.

WEB ADSENSE SETUP
-----------------
1. Deploy the website on your own domain over HTTPS.
2. Create/verify your AdSense account and submit the site for review. Approval is controlled by Google and is not guaranteed.
3. Once approved, create two Display ad units in AdSense.
4. Edit ads-config.js:
   - enabled: true
   - publisherId: your ca-pub-XXXXXXXXXXXXXXXX
   - slots.home and slots.stages: the numeric ad-unit slot IDs
5. If Google provides an ads.txt requirement, publish the exact line from your AdSense account at https://YOUR-DOMAIN/ads.txt. Do not copy a guessed publisher ID or use another publisher's ID.
6. Re-test the site on desktop and mobile. Never click your own live ads or ask users to click ads.

ANDROID APP ADS
---------------
This repository is a PWA/web project; it does not contain a native Android Gradle project or the Google Mobile Ads SDK. The AdSense web tags above do NOT monetize a native Android app. For a native Android release, create/link the app in AdMob, add the Google Mobile Ads SDK and app/ad unit IDs, use Google demo/test ads during development, then request app readiness review. Do not use production ads as test ads. AdMob integration is a separate native-app build step and is not claimed as completed here.

AD PLACEMENT / USER EXPERIENCE
------------------------------
- Current web placements are on the home page only, not beside answer buttons, not on result controls, and not as forced full-screen interruptions.
- The two placements remain hidden until valid configuration is supplied.
- Before launch, update privacy disclosures for the ad provider, cookies/device identifiers, personalization and consent requirements that apply to the audiences you serve. Obtain any required consent before loading personalized ads.
- No revenue is generated by this build until the site is approved and real ad units are configured.

FOOTBALL QUIZ PRO 11.0 — COMMERCIAL PREPARATION
=============================================
- Added a clearer Free vs. Pro membership presentation with a suggested test price of EGP 49/month.
- Added a local-only interest toggle; it does not transmit personal data or create a paid subscription.
- Explicitly states that checkout, billing, ads and subscriptions are NOT enabled. No card or wallet details are collected.
- Updated the service-worker cache to v15.

IMPORTANT BUSINESS STATUS
-------------------------
This is a commercial-preparation build, not a monetized live service. Do not advertise Pro as purchasable or promise premium benefits until payment processing, server-side entitlement checks, cancellation/refund flows, tax/accounting, privacy terms and provider approval are complete. The suggested EGP price is a hypothesis for testing, not a validated market price.

Football Quiz Pro 10.0
=====================

تحديث واجهة شامل للموبايل وسطح المكتب: تحسين الألوان والتباين، ترتيب شاشة البداية، بطاقات الإحصائيات، أزرار التصنيفات، قوائم المراحل، لوحة اللعب، حالات التركيز وإمكانية تقليل الحركة. لم يتم تغيير آلية اللعب أو عقود API في هذا التحديث.

FOOTBALL QUIZ PRO — COMMERCIAL 10.0 (VISUAL REFRESH + FRIEND ROOMS MVP)
==================================================

Included
- Original mobile-first football quiz: 500 questions, 20 stages, 25 questions per stage.
- Existing local play, daily challenge, profile, sound effects, backup import/export and PWA shell.
- Daily login reward, streak tracking, virtual coins, a helper shop and an in-game 50:50 hint.
- Account registration/login, scrypt password hashing and HttpOnly session cookie.
- Progress synchronization and admin question management.
- PostgreSQL-backed persistent application state when DATABASE_URL is configured.
- Public top-50 leaderboard. A player's display name is listed ONLY after they explicitly opt in from the leaderboard panel.
- Friend challenge rooms: create a six-character invite code, join up to 8 players, host starts a 10-question match, server checks answers/scores, and clients poll live room state every 2.5 seconds. Questions advance when everyone answers or after the 45-second question window.
- Local JSON storage remains as a development fallback when DATABASE_URL is absent.

Quick start with Docker PostgreSQL
1. Install Node.js 20+ and Docker Compose.
2. Copy .env.example to .env.
3. Set a strong ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters).
4. Set POSTGRES_PASSWORD in .env to a long random local password.
5. Start PostgreSQL: docker compose up -d postgres
6. Set DATABASE_URL in .env to:
   postgres://fqp_user:YOUR_LOCAL_DB_PASSWORD@128.0.0.1:5432/football_quiz
   Replace YOUR_LOCAL_DB_PASSWORD with the exact POSTGRES_PASSWORD value.
7. Install packages: npm install
8. Start app: npm start
9. Open http://128.0.0.1:8787/ ; admin: http://128.0.0.1:8787/admin.html

For hosted PostgreSQL
- Create a database with your hosting provider.
- Put the provider's connection string in DATABASE_URL as a hosting secret, not in source code.
- Keep TLS enabled as required by your provider. PGSSL=true enables certificate-verified TLS in pg.
- Set NODE_ENV=production and use HTTPS at the reverse proxy.

Storage design and important limitations
- This migration uses one PostgreSQL JSONB state row to preserve compatibility with the previous JSON-backed account/admin model. It is persistent, but is an MVP storage adapter, not a normalized high-scale schema.
- Run exactly ONE application instance with this JSONB state adapter. Multiple app instances can overwrite stale snapshots. Before scaling horizontally, migrate to normalized users/questions/progress/leaderboard tables with transactions and concurrency controls.
- Friend rooms, active quiz rounds and sessions remain in process memory and are cleared on restart. Friend rooms use REST polling (not WebSocket) and require one application instance; they are an MVP, not a high-scale realtime service. Use a persistent session store before production scale.
- Leaderboard points are derived only from completed server-verified rounds. This reduces client-side score editing but is not a complete anti-cheat guarantee. Do not use the leaderboard for cash prizes or valuable rewards.
- Add CSRF/origin protection, email verification, password reset, account deletion/export, audit logs, backups, monitoring, distributed rate limiting and an independent security review before public launch.
- Payments, subscriptions, ad networks and email delivery are NOT enabled.
- Review privacy/terms, trademarks, content rights and applicable Egyptian/international laws with qualified counsel.
- Independent product; no affiliation or endorsement by FIFA, associations, clubs, leagues or players.

Configuration
- .env.example contains placeholders only. Never commit .env or publish credentials.
- Without DATABASE_URL, the app falls back to local JSON files for development. That is not persistent hosted storage.
- PostgreSQL table is created automatically at startup; schema.sql documents it.


COMMERCIAL 4.1 — INTERFACE & GAMEPLAY FIXES
------------------------------------------
- Refreshed mobile-first home screen, hero area, stage cards, navigation buttons and account panels.
- Improved tap targets, responsive spacing, keyboard focus and reduced-motion behavior.
- Fixed stage replay: previously answered questions inside an unlocked stage are available again when replaying that stage.
- Bumped the service-worker cache version so clients fetch the refreshed interface.
- Existing account, stage, question and admin features retained.

Validation performed for this package: JavaScript syntax checks, question-bank validation, HTML script parsing and ZIP integrity. This does not replace browser/device QA or a live PostgreSQL deployment test.


COMMERCIAL 4.2 — ACCOUNT CREATION FIX
------------------------------------
- Registration now validates name/email/password before sending the request.
- Duplicate and simultaneous same-email registration attempts are handled more safely.
- A successful account creation is no longer reported as failed merely because progress sync temporarily fails.
- Improved mobile account form, autocomplete, focus states and clear connection errors.
- Server binds to 0.0.0.0 by default so another device on the same network can reach it (use firewall controls).
- Added an interactive admin setup command: npm run admin:create. Enter your own real Gmail and a strong password. No default admin credentials are embedded.
- Bumped service-worker cache to v7 and API version to 4.2.0.

ADMIN ACCOUNT SETUP
-------------------
1. Copy .env.example to .env and configure DATABASE_URL if using PostgreSQL.
2. Run npm install.
3. Run npm run admin:create and enter your own Gmail, password (12+ characters), and display name.
4. Run npm start and open /admin.html after signing in with those credentials.
5. There is intentionally no shared/default admin Gmail or password. The admin email must be an address you own; password is the one you choose in the setup prompt.

ACCOUNT TROUBLESHOOTING
-----------------------
- Do not open index.html directly as a file. Start the Node server and open http://localhost:8787 (or your HTTPS deployment URL).
- For phone testing on the same Wi-Fi, open http://YOUR-COMPUTER-LAN-IP:8787 after starting the server; production accounts require HTTPS.
- If deployed behind a proxy, set NODE_ENV=production and terminate HTTPS at the proxy.


COMMERCIAL 5.0 — SECURITY, ACHIEVEMENTS & MOBILE UI
-------------------------------------------------
- Added an achievements screen with seven unlockable milestones and lightweight training goals. These are presentation/progression features, not prize-bearing verified achievements.
- Refined compact mobile navigation and achievement cards to improve touch targets and small-screen layout.
- Added same-origin checks for state-changing browser requests to reduce CSRF exposure.
- Added baseline security response headers for API and static responses.
- Serialized PostgreSQL JSONB snapshot writes within one application process to reduce overlapping-write races.
- Fixed admin creation transaction handling: it now uses one checked-out PostgreSQL client for BEGIN/SELECT FOR UPDATE/COMMIT, and creates/locks the singleton state row before checking for an existing administrator.
- Updated service-worker cache to v9 and API/package version to 5.2.0.

IMPORTANT SECURITY LIMITATIONS
------------------------------
- The leaderboard still uses client-submitted progress. It is NOT cheat-proof and must not be used for cash prizes, paid competitions or valuable rewards.
- PostgreSQL JSONB single-row storage and in-memory sessions remain single-instance MVP architecture. Do not deploy multiple app instances or treat this as high-scale production storage.
- Achievements, streaks, coins and training goals are currently client-side/gameplay UX data, not server-verified rewards.
- Full browser QA, live hosted PostgreSQL tests, load tests and independent security review remain required before public commercial launch.


تحديث 5.1 (سجل التغييرات):
- أضيفت واجهات جولات آمنة تجريبية تحسب صحة الإجابة والنقاط على الخادم، ولا ترسل الإجابة الصحيحة قبل تسليم اللاعب إجابته.
- تم ربط زر «جولة موثقة» بواجهة اللعب، ويتطلب تسجيل الدخول.
- الجولات مؤقتة في ذاكرة الخادم؛ لا تستخدمها حالياً للجوائز أو المسابقات المالية.


Football Quiz Pro 5.2
- The signed-in "جولة موثقة" mode is connected to the server-authoritative round API and appears as a new home-screen action.
- A round uses 10 random questions from the server bank; each question has a 45-second server-side deadline.
- Correct answers are not returned by the public question-list API. They are only revealed after the player submits that question.
- Each answer submission includes its question ID; replaying a prior question submission is rejected.
- The 500 core questions plus 50 additional friend-room questions (550 total) are seeded into data/questions.json for server rounds; admin-added questions can also join the server pool.
- The normal offline/local quiz remains available, but its local scoring is not tamper-proof.
- Server rounds are currently held in server memory and are lost if the server restarts. Use one server instance; this is not yet a persistent multiplayer system.

Football Quiz Pro 6.0
- Completed secure-round results are saved to secure-results.json in local mode or the PostgreSQL state payload.
- The global leaderboard counts only completed server-verified rounds, not client-submitted local progress points.
- Player profile shows verified rounds, points, correct answers, and best accuracy when signed in.
- Public leaderboard participation follows the player's opt-in preference.
- Active rounds and login sessions remain in memory and are cleared on server restart. PostgreSQL still uses a single JSONB state row.
- This release does not yet include friend rooms, live multiplayer, or tournaments.


COMMERCIAL 8.0 — ROUND LIFECYCLE HARDENING
------------------------------------------------
- Invalid or malformed stored password hashes now fail authentication safely instead of causing a server error.
- Expired sessions and rate-limit buckets are cleaned from memory during incoming requests.
- Abandoned secure rounds are automatically removed after two hours; starting a new round replaces that player's abandoned active round.
- Added a global cap on concurrent active rounds to protect server memory.
- Secure-round question pools reject duplicate answer options.
- A failed result persistence attempt now rolls back only that round's result and allows a safe retry.
- Updated application/API version to 8.0.0 and service-worker cache to v12.

Validation is limited to local syntax, data and simulated JSON-storage integration tests. A live PostgreSQL deployment, browser/Android QA, load testing and independent security review are still required before commercial launch.

إصدار 8.0: إضافة إلغاء الجولة الموثقة عند الخروج أو تسجيل الخروج، وتنظيف الجولات المهجورة بعد 15 دقيقة من آخر نشاط بدلاً من ساعتين.


COMMERCIAL 9.0 — FRIEND CHALLENGE ROOMS
--------------------------------------
- Added authenticated room creation and joining with six-character invitation codes.
- Up to 8 players per room; only the host can start after at least 2 players join.
- Ten server-selected questions; answers are validated on the server and repeat submissions are rejected.
- Room standings update through lightweight REST polling; unanswered questions time out after 45 seconds.
- Rooms are temporary in-memory sessions and disappear on server restart or after inactivity. Use one server instance.
- Friend-room scores are not included in the public leaderboard or cash-prize systems.
- UI includes create/join, copy invite code, host start, live question, player status and final standings.

Validation performed: server and inline-script syntax checks, 500-question local bank validation, 550-question server bank validation, two-player room startup integration test (10 questions successfully loaded), wallet-state API integration test, and ZIP integrity. Tests used local JSON storage and a temporary pg module stub; no live PostgreSQL service was configured.


VERSION 12.3.0 - DAILY MISSIONS
- Adds a daily missions panel with three local progression goals: answer 5 questions,
  reach 10 correct answers, and earn 100 points.
- Claims are limited to once per mission per local calendar day and award virtual coins.
- Mission progress and claims use this device's local game progress storage; they are
  not server-authoritative, not synchronized across devices, and have no cash value.
- Verify behavior in a browser before production deployment.


12.3.1 FIXES
- Daily mission progress now uses per-day counters instead of lifetime totals.
- Production startup refuses to run without DATABASE_URL (prevents accidental ephemeral JSON storage).
- PWA shell cache version bumped to v20.
- Daily missions, coins and login rewards remain client-side/local progress in this release; do not treat them as secure currency or prizes.


Version 12.3.2 maintenance notes:
- Health endpoint reports the actual package version and process uptime.
- UI clarifies that coins, missions and daily rewards are local-device data, not server-synced balances.
- No real-money wallet or payment processing is included.


Version 12.4.0 economy API:
- GET /api/economy/state (authenticated): wallet, daily reward status and missions.
- POST /api/economy/daily-claim (authenticated): once per UTC day.
- POST /api/economy/mission-claim {missionId} (authenticated): rewards are based only on server-verified rounds.
- POST /api/economy/shop/hints (authenticated): spends 30 server-side coins for 3 hints.
Wallet/economy state is stored in PostgreSQL JSONB state or data/economy.json for local development. Existing legacy localStorage coins are not imported as trusted balance. Active economy endpoints require login.


FOOTBALL QUIZ PRO 13.0 - MEGA EVOLUTION
=======================================
- Added a server-derived career hub API at GET /api/career.
- Career level and XP are calculated only from server-verified quiz rounds.
- Added six verified achievement milestones and recent-round history.
- Added a Career button to the main toolbar; sign-in is required.
- Existing question bank, stages, friend rooms, weekly leaderboard and server economy are retained.
- Career progression is derived data; it does not create cash value or prizes.

Deployment note: install dependencies with npm install, set DATABASE_URL in the host environment, then run npm start.
PostgreSQL and live hosting must be tested in the target hosting account before public launch.


13.3.2 PATCH (2026-12-25)
- Fixed wallet loading when older account economy records are incomplete or malformed.
- Added safe defaults for wallet, daily reward, and mission data in the client.
- Hardened coin/hint/streak values to non-negative integers.


13.3.2 HOTFIX
- Normalizes legacy/corrupt persisted JSON/JSONB collections before economy routes run.
- Hardens daily metrics against malformed secure-results records.
- Preserves wallet account repair and defensive UI fallbacks from 13.3.1.

Football Quiz Pro 18.3.0 — Google OAuth setup
1. In Google Auth Platform, create a Web application OAuth client.
2. Authorized JavaScript origin: https://football-quiz-pro.bonto.page
3. Authorized redirect URI: https://football-quiz-pro.bonto.page/api/auth/google/callback
4. In the hosting provider's server environment, set APP_URL=https://football-quiz-pro.bonto.page, GOOGLE_REDIRECT_URI to the exact redirect URI above, and add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET from the Google OAuth client.
5. Keep GOOGLE_CLIENT_SECRET server-side only. Never place it in index.html, a public repository, screenshots, or chat.
6. For an External app still in Testing, add test Google accounts in Google Auth Platform > Audience > Test users. Before opening sign-in to everyone, complete the Google publishing/verification steps required for the scopes and app.
7. Restart/redeploy the server after setting environment variables. The Google button returns a clear setup error until all four variables are configured.

Google OAuth uses authorization-code flow with PKCE and a one-time state value. Google verified email is required. When a verified Google email matches an existing Football Quiz Pro account, the Google identity is linked to that account so existing progress and purchases remain associated with the same user ID. No existing password is overwritten.
