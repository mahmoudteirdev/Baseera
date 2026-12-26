@AGENTS.md

# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.


## 5. UI & Anti-Slop Rule

- Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.
- Strip AI clichés: no eyebrow pill badges above headings, no decorative icons next to every list item, no generic neon/purple gradients, and no nested cards-inside-cards.

## 6. MCP-First Design & Component Rule

- Before writing UI components from scratch or searching the web, **always check connected MCP servers first** (e.g., 21st.dev, shadcn, Figma, Playwright/Browser,Neon , or any UI/inspiration MCP).
- Use available MCP tools directly to fetch real components, design tokens, or authenticated references, and inspect the live rendered UI via browser MCP if available.

## 7. Default Tech Stack (Golden Stack)

For all **new projects**, default to the matching stack below—UNLESS the existing repository already uses a different stack or I explicitly request otherwise:

### Shared Backend & Core
- **Language:** TypeScript (strict mode)
- **Database & Backend:** Supabase (PostgreSQL) *(or MongoDB Atlas when NoSQL is specified)*Neon (Serverless PostgreSQL)
- **Driver & ORM:** `@neondatabase/serverless` + Drizzle ORM (`drizzle-orm/neon-http` for single queries, `drizzle-orm/neon-serverless` for transactions)
- **Authentication:** Better Auth
- **Emails:** Resend
- **Package Manager:** pnpm
- **Neon Rule:** Use the pooled `DATABASE_URL` in app code and the unpooled `DIRECT_URL` for migrations/seeding. Never run destructive migrations on `main`/production branches without explicit approval.

### Web Projects
- **Framework:** Next.js (App Router)
- **Styling & UI:** Tailwind CSS + ShadCN UI + Phosphor Icons
- **Deployment:** Vercel

### Mobile App Projects (iOS & Android)
- **Framework:** React Native with **Expo** (Expo Router)
- **Styling & UI:** NativeWind (Tailwind for RN) + React Native Reusables (ShadCN-style) + Phosphor Icons
- **Build & Release:** EAS Build (Expo Application Services)
- Always use `npx expo install <package>` instead of `npm/pnpm install` for Expo/native packages to ensure SDK compatibility.
- Use `EAS Build` for generating production `.aab` / `.apk` builds cleanly without local native build headaches.

### Combined Web + Mobile (Same Product)
- **Structure:** Monorepo using **Turborepo** (`apps/web` for Next.js, `apps/mobile` for Expo, `packages/shared` for shared TypeScript types, Zod validation schemas, and API/Supabase client).

### Stack Rules
- Never introduce alternative frameworks, ORMs, or state libraries unless strictly necessary and approved first.
- Keep folder structure clean, modular, and consistent across projects.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, cleaner human-crafted UIs, and clarifying questions come before implementation rather than after mistakes.




