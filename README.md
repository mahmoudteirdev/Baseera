<p align="center">
  <img src="docs/readme/header.svg" alt="Baseerah: Arabic-first RTL platform for the Islamic sciences, Quran and daily worship" width="100%" />
</p>

<p align="center">
  <a href="https://baseera-app.vercel.app"><img src="https://img.shields.io/badge/🌐%20Live%20Web-baseera--app.vercel.app-C4A66A?style=for-the-badge" alt="Live Web App" /></a>
  <a href="https://github.com/mahmoudteirdev/Baseera/releases"><img src="https://img.shields.io/badge/Version-v1.2.7-145C4B?style=for-the-badge&logo=android&logoColor=white" alt="Version 1.2.7" /></a>
  <img src="https://img.shields.io/badge/Expo-SDK%2058-000020?style=for-the-badge&logo=expo&logoColor=white" alt="Expo SDK 58" />
  <img src="https://img.shields.io/badge/React%20Native-0.88-61DAFB?style=for-the-badge&logo=react&logoColor=0E2A25" alt="React Native 0.88" />
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript strict" />
  <img src="https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
</p>

<p align="center">
  <a href="https://baseera-app.vercel.app"><img src="https://img.shields.io/badge/hosted%20on-Vercel%20Edge-000000?style=flat-square&logo=vercel&logoColor=white" alt="Vercel" /></a>
  <img src="https://img.shields.io/badge/platforms-Web%20%C2%B7%20iOS%20%C2%B7%20Android-145C4B?style=flat-square" alt="Platforms" />
  <img src="https://img.shields.io/badge/RTL-Arabic%20first-C4A66A?style=flat-square" alt="Arabic first" />
  <img src="https://img.shields.io/badge/tests-Jest%20155%20%C2%B7%20PGlite%20SQL%20%C2%B7%20Playwright%20E2E-0E2A25?style=flat-square" alt="Tests" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-145C4B?style=flat-square" alt="MIT License" /></a>
  <a href="https://github.com/mahmoudteirdev/Baseera"><img src="https://img.shields.io/github/last-commit/mahmoudteirdev/Baseera?style=flat-square&color=145C4B" alt="Last commit" /></a>
</p>

<p align="center">
  <a href="docs/COVERAGE.md"><img src="https://img.shields.io/badge/📋%20Coverage%20Report-FAF8F2?style=for-the-badge" alt="Coverage report" /></a>
  <a href="docs/TRACEABILITY.md"><img src="https://img.shields.io/badge/🧭%20Design%20Traceability-FAF8F2?style=for-the-badge" alt="Design traceability" /></a>
  <a href="#%EF%B8%8F-baseerah-console-admin"><img src="https://img.shields.io/badge/🛠️%20Staff%20Console-FAF8F2?style=for-the-badge" alt="Staff console" /></a>
  <a href="docs/IOS_INSTALLATION.md"><img src="https://img.shields.io/badge/🍎%20iOS%20Sideload%20Guide-FAF8F2?style=for-the-badge" alt="iOS installation" /></a>
</p>

## 📑 Table of Contents

- [Visual Preview 📸](#visual-preview-)
- [System Architecture 🗺️](#system-architecture-)
- [About Baseerah 👨‍💻](#-about-baseerah)
- [Key Capabilities ✨](#-key-capabilities)
- [Tools, Tech Stack & Routes 🧰](#-tools-tech-stack--routes)
- [Getting Started & Environment Variables 🚀](#-getting-started--environment-variables)
- [Backend (Supabase) 🗄️](#%EF%B8%8F-backend-supabase)
- [Baseerah Console (`/admin`) 🛠️](#%EF%B8%8F-baseerah-console-admin)
- [Security, Testing & Documentation 🛡️](#-security-testing--documentation)
- [GitHub History & License 📈](#-github-history--license)

---

## Visual Preview 📸

| Desktop View | Core Feature (Quran Reader) | Mobile Responsive |
| :---: | :---: | :---: |
| <img src="docs/screenshots/desktop-home.png" alt="Baseerah Desktop Web Home View" width="100%" /> | <img src="docs/screenshots/desktop-reader.png" alt="Baseerah Madinah Mushaf Reader with Search Highlight" width="100%" /> | <img src="docs/screenshots/mobile-home.png" alt="Baseerah Mobile Responsive Home View" width="240" /> |

<details>
<summary>Additional Native App Previews (Academy & Worship Suite)</summary>
<br />
<p align="center">
  <img src="docs/images/app-home.png" width="190" alt="Native Home" />&nbsp;&nbsp;
  <img src="docs/images/app-academy.png" width="190" alt="Islamic Academy" />&nbsp;&nbsp;
  <img src="docs/images/app-reader.png" width="190" alt="Quran Reader" />&nbsp;&nbsp;
  <img src="docs/images/app-prayer.png" width="190" alt="Prayer Times & Qibla" />
</p>
</details>

---

## System Architecture 🗺️

```mermaid
flowchart LR
  User["User (Web / iOS / Android)"] --> App["Expo Router UI + Responsive Web Grid"]
  App --> Cache["Zustand Local-First Store + AsyncStorage / FileSystem (.part atomic)"]
  App --> CDN["Tanzil Uthmani Data + EveryAyah Audio CDN"]
  App --> Supa["Supabase (PostgreSQL + RLS, PKCE Auth, Deno Edge Functions, Storage)"]
  App -. Web Hosting .-> Vercel["Vercel Edge CDN (Clean URLs, Rewrites, CSP Headers)"]
  App -. OTA Releases .-> GH["GitHub Releases (Signed Android APK)"]
```

---

## 👨‍💻 About Baseerah

```yaml
project:
  name: بصيرة · Baseerah
  version: 1.2.7 (versionCode 10207)
  author: Mahmoud Teir
  website: https://baseera-app.vercel.app
  repository: https://github.com/mahmoudteirdev/Baseera
  purpose: >
    Free, ad-free Arabic-first (RTL) platform for studying the Islamic sciences,
    reading and listening to the Noble Quran, and organizing daily worship.

architecture:
  framework: Expo SDK 58 (React Native 0.88, React 19.3, TypeScript strict, Expo Router)
  database: Supabase PostgreSQL with Row-Level Security + Local-first Zustand persistence
  auth: Supabase Auth (Email, Magic Link, PKCE, Google OAuth)
  hosting: Vercel Edge (Web) · Android APK (GitHub Releases) · iOS (CI / AltStore)

tracks:
  academy: Staged curriculum (Foundations, Consolidation, Specialization), quizzes, certificates & SRS
  tawheed: 7 structured Tawheed & Yaqeen gateways (/tawheed) with interactive progression
  quran: Tanzil Uthmani text (604-page Madinah layout), instant trigram search, per-ayah audio & multi-tafsir
  library: Verified classical texts, 20-volume chunked Al-Bidaya wa Al-Nihaya, & typographic leather covers
  lexicon: Islamic terminology glossary (/terms) & 99 Names of Allah (/names)
  worship: Prayer times (Adhan + foreground alarm service), Android Home Widget, Qibla (compass, map & 3D Kaaba), Adhkar & Tasbeeh
  operations: Native Mobile Admin Console (/admin) & In-App Direct APK Auto-Updater

golden_rule: >
  Religious accuracy first. Source-verified verses, hadiths, tafsir, adhkar, and texts
  go through scholarly review and audit logging before publishing.
```

---

## ✨ Key Capabilities

- **🕌 Responsive Multi-Column Web & Mobile-First App:** Full-width responsive desktop web layouts with top navigation bar, side rail / bottom tabs on native & mobile, zero horizontal overflow, and full RTL typography across Light & Dark themes.
- **📖 Instant Quran Search, 604-Page Mushaf & Resilient Offline Audio:** Built-in 21-bit trigram search across all `6,236` Uthmani ayahs with centered match highlights, 604-page Madinah layout, *As-Saadi / Ibn Kathir / Al-Muyassar / Baghawi / Qurtubi / Tabari* tafsir, concurrent atomic `.part` Juz/Surah downloads with automatic retries, and screen keep-awake.
- **📕 Classical Heritage Covers & Chunked Encyclopedia Reader:** Zero-payload SVG + Amiri display covers in `BookCover.tsx` and on-demand streamed volumes for *Al-Bidaya wa Al-Nihaya* (~13,078 pages) plus 30+ verified classical books and the Islamic glossary (`/terms`).
- **🧭 Worship & Astronomical Precision:** Accurate prayer times (`adhan`), foreground alarm Adhan service on Android (`USAGE_ALARM`), interactive Android Home Screen Prayer Widget, circular-median + gyroscope stabilized Qibla compass, precomputed world Qibla map, 3D Kaaba (`three.js`), Adhkar cards, and haptic Tasbeeh counter.
- **🎓 Structured Academy & Certificate Verification:** Multi-stage lessons, spaced-repetition flashcards (`SRS`), interactive Tawheed gateways (`/tawheed`), and public certificate verification at `/verify/[code]`.
- **📱 Staff Admin Console & GitHub Releases OTA Updater:** Manage books, drafts, curriculum defaults, and roles from `/admin`, while Android builds auto-check signed releases directly from GitHub Releases.

---

## 🧰 Tools, Tech Stack & Routes

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/react/react-original.svg" width="42" title="React / React Native" alt="React" />&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/typescript/typescript-original.svg" width="42" title="TypeScript" alt="TypeScript" />&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/supabase/supabase-original.svg" width="42" title="Supabase" alt="Supabase" />&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/postgresql/postgresql-original.svg" width="42" title="PostgreSQL" alt="PostgreSQL" />&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/denojs/denojs-original.svg" width="42" title="Deno (Edge Functions)" alt="Deno" />&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/threejs/threejs-original.svg" width="42" title="three.js (Kaaba 3D)" alt="three.js" />&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/vercel/vercel-original.svg" width="42" title="Vercel Edge" alt="Vercel" />&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/jest/jest-plain.svg" width="42" title="Jest" alt="Jest" />&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/playwright/playwright-original.svg" width="42" title="Playwright" alt="Playwright" />&nbsp;
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/nodejs/nodejs-original.svg" width="42" title="Node.js" alt="Node.js" />
</p>

| Layer | Technology & Decisions |
|---|---|
| **Framework** | Expo SDK 58, React Native 0.88, React 19.3, TypeScript (strict), React Compiler |
| **Routing & Web** | Expo Router v58 (static export), hosted on **Vercel** (`vercel.json` clean URLs & rewrites) |
| **Motion** | React Native Reanimated 4 + Worklets |
| **State & Validation** | Zustand (persisted to AsyncStorage, local-first) + Zod runtime schemas |
| **Quran & Tafsir** | Tanzil Uthmani v1.1 (`assets/quran/quran-uthmani.txt`), 21-bit trigram index, EveryAyah CDN |
| **Prayer & Worship** | `adhan` astronomical library, `@umalqura/core` Hijri, Android Foreground Adhan Service & Widget |
| **3D & Geospatial** | `three` + `@react-three/fiber` (3D Kaaba), precomputed SVG `worldPaths.ts` Qibla map & compass |
| **Backend** | Supabase PostgreSQL with strict RLS, PKCE Auth, Deno Edge Functions, & Storage |
| **Testing** | Jest + React Native Testing Library, PGlite in-process SQL/RLS harness, Playwright E2E |

### Key Routes & Access Matrix

| Route / Module | Purpose | Access |
|---|---|---|
| `/` | Home dashboard (prayer countdown, study plan, subjects, paths, quotes) | Public |
| `/quran` & `/reader/[surah]` | 114 surahs, 30 ajzaa, trigram search, 604-page Mushaf, audio & tafsir | Public |
| `/academy`, `/academy/subject/[id]`, `/academy/lesson/[code]` | Curriculum stages, lessons, quizzes & results | Public / Authenticated (sync) |
| `/tawheed` & `/tawheed/[id]` | 7 structured Tawheed & Yaqeen study gateways | Public |
| `/library`, `/book/[id]`, `/player/[id]` | Classical books, 20-vol chunked encyclopedia & audio lectures | Public |
| `/prayer`, `/prayer/qibla`, `/prayer/kaaba`, `/tasbeeh` | Prayer timetable, Adhan settings, Qibla compass/map/3D Kaaba & Dhikr | Public |
| `/verify/[code]` | Public certificate authenticity verification | Public |
| `/account`, `/account/settings` | User profile, cloud sync, notebooks, theme & reciter preferences | Authenticated / Local |
| `/admin/*` | Staff dashboard (books, lessons, approvals, certs, releases, roles) | Staff / Admin (`RBAC`) |

<details>
<summary>Project Directory Structure</summary>

```text
src/
  app/            Expo Router screens ((tabs): home, academy, quran, library, account; /admin, /book/[id], /reader/[surah], /tawheed, /terms)
  components/     Core design primitives (Button, Card, Chip, EvidenceBlock, DayNightGlyph, MiniAudioBar, …), layouts & overlays
  features/       Academy, Admin, Encyclopedia, Library Covers, Prayer, Qibla, Kaaba, Quran Search/Downloads, Updater
  services/       Supabase client, Auth, Sync, Audio, Downloads, Muadhin, Tafsir, Notifications, OTA Updater
  state/          Zustand persisted stores (app-store, content-store, config-store, tawheed-store, ui-store)
  data/           Structural taxonomy, Quran metadata/pages, Islamic terms, Tawheed gateways, & defaults
  theme/          Design tokens, Arabic typography helpers, & RTL responsive layout breakpoints
  widgets/        Android Home Screen prayer widget views & background task handler
assets/           Tanzil Quran text, compressed Mono Adhan audio, fonts, & launcher icons
backend/supabase/ Migrations, Deno Edge Functions, & config.toml
plugins/          Expo config plugins (Adhan foreground alarm service, R8/shrinkResources optimizations, signing)
docs/             Screenshots, animated header, coverage report, design traceability, & iOS guide
tests/ e2e/       Jest unit/component suites, Playwright web E2E, & PGlite backend SQL verification
```

</details>

---

## 🚀 Getting Started & Environment Variables

### 1. Prerequisites
- **Node.js 22 LTS+** (verified on Node 26)
- **Android Studio (JDK 21) & Android SDK** *(only required for local native Android APK builds)*

### 2. Clone & Install

```bash
git clone https://github.com/mahmoudteirdev/Baseera.git
cd Baseera
npm install
```

### 3. Environment Configuration

```bash
cp .env.example .env.local
```

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase **publishable/anon** key (if omitted, app runs fully offline/local) |
| `EXPO_PUBLIC_SITE_URL` | Public site URL (`https://baseera-app.vercel.app`) for auth redirects & certificate links |
| `EXPO_PUBLIC_RECITATION_CDN` | Per-ayah audio CDN (defaults to `https://everyayah.com/data`) |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Public Google Web OAuth Client ID (never store `client_secret` here) |
| `EXPO_PUBLIC_BASE_URL` | Optional base path (set automatically for GitHub Pages subpath; leave empty on Vercel) |
| `APP_VARIANT` | `development` \| `staging` \| `production` |

> [!CAUTION]
> Only `EXPO_PUBLIC_*` values are bundled into client builds. Never store `SUPABASE_SERVICE_ROLE_KEY`, admin passwords, or database credentials in client source files.

### 4. Run Locally, Build & Deploy

| Target | Command |
|---|---|
| **Web Dev Server** | `npm run web` (`http://localhost:8081`) |
| **Web Static Export** | `npm run export:web` → `npm run serve:web` (`http://127.0.0.1:4173`) |
| **Deploy Web to Vercel** | `vercel --prod` (uses [vercel.json](vercel.json)) |
| **Android Dev** | `npx expo run:android` |
| **Android Release APK** | `npx expo prebuild -p android` then `npm run build:android:apk` |
| **iOS (Mac / Cloud CI)** | `npx expo run:ios` or `.github/workflows/build-ios.yml` ([Guide](docs/IOS_INSTALLATION.md)) |

---

## 🗄️ Backend (Supabase)

1. **Link & Push Migrations:**
   ```bash
   npx supabase link --workdir backend --project-ref <project-ref>
   npx supabase db push --workdir backend
   ```
2. **Deploy Edge Functions:** `submit-report`, `submit-feedback`, `grade-quiz`, `issue-certificate`, `verify-certificate`, `delete-account`, `notify-reporter`:
   ```bash
   npx supabase functions deploy --workdir backend --use-api
   npx supabase secrets set --workdir backend REPORT_SALT=<random> ALLOWED_ORIGIN=https://baseera-app.vercel.app
   ```
3. **Auth & Admin Role:** Add `https://baseera-app.vercel.app/**` to Supabase Auth Redirect URLs and Google Cloud Authorized JavaScript origins, sign up, then grant `'admin'` in `public.staff` via the Supabase SQL Editor.

---

## 🛠️ Baseerah Console (`/admin`)

Staff members access the console from **المزيد ← الإعدادات ← لوحة الإدارة والتحكم** or `/admin`:

- **Mobile-Native Admin (`MobileAdminDashboard.tsx`):** Overview metrics, Library book & chapter inspection with heritage covers, inline book editor, GitHub Releases status monitor, pending draft approvals, and Islamic glossary browser.
- **Full Desktop Console (`Console.tsx`):** Multi-panel review queues, 2-scholar lesson approval workflow, learner stats, certificate audit logs, feedback inbox, prayer & curriculum defaults, and CSV/JSON exports.

---

## 🛡️ Security, Testing & Documentation

### Security Protections
- **Database Access Control:** Strict PostgreSQL Row-Level Security (`RLS`) policies across learner progress, staff console, and published content tables; staff privileges verified server-side.
- **Authentication & Input Validation:** PKCE auth flow, Zod runtime validation schemas on client stores and API payloads, and strict religious-verification gating (`EvidenceBlock` never renders unattributed text).
- **Web Edge Security Headers ([vercel.json](vercel.json)):** `Content-Security-Policy` (`frame-ancestors 'none'; object-src 'none'; base-uri 'self'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, `Referrer-Policy`, and HSTS (`max-age=63072000`).
- **Offline Integrity:** Atomic `.mp3.part` download staging with byte-size & `Content-Length` checks prevents corrupted or zero-byte audio files.

### Verification Commands

| Command | Scope |
|---|---|
| `npm run typecheck` | TypeScript strict type-checking (`tsc --noEmit`) |
| `npm run lint` | ESLint + React Compiler rules (`expo lint`) |
| `npm test` | Jest unit & component test suites (`155` tests across `9` suites) |
| `npm run test:backend` | PGlite PostgreSQL migrations, RLS, & workflow checks |
| `npm run test:e2e` | Playwright cross-viewport web end-to-end suite |

### Project Documentation
- [Implementation Coverage Report](docs/COVERAGE.md)
- [Design Traceability Matrix](docs/TRACEABILITY.md)
- [iOS Sideload & CI Installation Guide](docs/IOS_INSTALLATION.md)

---

## 📈 GitHub History & License

<p align="center">
  <img src="https://streak-stats.demolab.com?user=mahmoudteirdev&theme=transparent&ring=145C4B&fire=C4A66A&currStreakLabel=145C4B&sideLabels=5B6B67&dates=5B6B67&border=C4A66A&currStreakNum=145C4B&sideNums=145C4B" alt="GitHub Streak & Contributions" />
</p>

<p align="center">
  <img src="https://img.shields.io/github/languages/top/mahmoudteirdev/Baseera?style=for-the-badge&color=145C4B" alt="Top Language" />
  <img src="https://img.shields.io/github/commit-activity/m/mahmoudteirdev/Baseera?style=for-the-badge&color=C4A66A" alt="Commit Activity" />
  <a href="https://github.com/mahmoudteirdev/Baseera/stargazers"><img src="https://img.shields.io/github/stars/mahmoudteirdev/Baseera.svg?style=for-the-badge&logo=github&color=0E2A25&cacheSeconds=3600" alt="GitHub Stars" /></a>
  <img src="https://img.shields.io/github/repo-size/mahmoudteirdev/Baseera?style=for-the-badge&color=145C4B" alt="Repository Size" />
</p>

<p align="center">
  <img src="https://ghchart.rshah.org/145C4B/mahmoudteirdev" alt="GitHub Contribution Chart" width="95%" />
</p>

### Content & License
- **Code License:** Licensed under the [MIT License](LICENSE) — Maintained by **Mahmoud Teir** (`mahmoudteirdev`).
- **Quran Text:** Tanzil Project, Uthmani v1.1 (`assets/quran/quran-uthmani.txt`), licensed CC BY 3.0.
- **Recitation:** Streamed per ayah via EveryAyah CDN.
- **Typography:** IBM Plex Sans Arabic, Amiri, Amiri Quran, Aref Ruqaa, Noto Naskh Arabic, and Tajawal (SIL Open Font License).
