import {
  BookMarked,
  CalendarDays,
  ChefHat,
  Compass,
  HardDrive,
  Search,
  ShoppingBasket,
  Sparkles,
  Timer,
  UtensilsCrossed,
} from 'lucide-react';
import { CulinaryEmblemSvg, ParchmentMenuSection } from './ParchmentFrame';

export type HomepageInfoPage = 1 | 2;

const OFFICIAL_TAGLINE = 'A Buddy to Help. A Chef to Discover.';

const GUIDE_ITEMS = [
  {
    icon: Compass,
    title: 'Discover & Explore',
    detail:
      'Browse 2,594 curated Indian and international recipes by cuisine, Featured Collections, or Quick & Easy cooking times.',
  },
  {
    icon: Search,
    title: 'Search with Smart Filters',
    detail:
      'Find dishes by name or ingredient, refine by course, cuisine, cook time, or difficulty, and apply your saved dietary preferences and allergen alerts.',
  },
  {
    icon: UtensilsCrossed,
    title: 'What Can I Cook?',
    detail:
      'Enter the ingredients already in your kitchen to see matching recipes in Quick Mode or quantity-aware Detailed Mode with helpful substitutions.',
  },
  {
    icon: Timer,
    title: 'Cook Step by Step in Cooking Studio',
    detail:
      'Start with a calm prep countdown, follow one clear instruction at a time, run multiple independent timers, adjust servings, and jot down session notes.',
  },
  {
    icon: BookMarked,
    title: 'Save Recipes & Add Your Own',
    detail:
      'Favourite dishes, organise custom collections, keep private notes and ratings, and create personal recipes in My Cookbook → My Recipes.',
  },
  {
    icon: CalendarDays,
    title: 'Plan Meals & Shopping Lists',
    detail:
      'Map out breakfast, lunch, snack, and dinner in the weekly Meal Planner and track independent checklists in Shopping List.',
  },
] as const;

/**
 * Page 1 — Quick Guide (discover, search, cook, save, plan & shop).
 * Every feature described here is verified directly against the V1.0 Blueprint and codebase.
 */
export function WelcomeGuidePage() {
  return (
    <div data-testid="parchment-page-1" className="mx-auto max-w-2xl space-y-5 pb-2">
      {/* Centered vintage menu title cartouche */}
      <div className="flex flex-col items-center text-center">
        <div className="mb-1 flex justify-center">
          <CulinaryEmblemSvg />
        </div>
        <div className="inline-flex flex-col items-center rounded-[10px] border border-[#B0822D]/70 bg-[#FFFDF7]/85 px-5 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] sm:px-7">
          <span className="text-[10px] font-semibold tracking-[0.2em] text-[#8D611B] uppercase">
            Cooking Buddy
          </span>
          <h2
            id="homepage-info-title"
            className="mt-0.5 font-[family-name:var(--font-heading)] text-xl font-bold tracking-tight text-[#3A2618] sm:text-2xl"
          >
            Quick Kitchen Guide
          </h2>
        </div>
        <p className="mt-2.5 max-w-lg text-xs leading-relaxed text-[#6B4F3B] sm:text-sm">
          Welcome to your calm, everyday kitchen companion. Here is everything you can do inside
          Cooking Buddy.
        </p>
      </div>

      {/* Bracketed menu section: Core Workflow */}
      <ParchmentMenuSection title="How to Use Cooking Buddy">
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 sm:gap-3.5">
          {GUIDE_ITEMS.map(({ icon: Icon, title, detail }) => (
            <li
              key={title}
              className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[#C79B44]/35 bg-[#FFFDF8]/72 p-3 shadow-[0_1px_2px_rgba(74,46,18,0.04)]"
            >
              <span
                aria-hidden="true"
                className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#B0822D]/40 bg-[#F9EED8] text-[#8E5D1A]"
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <h4 className="text-xs font-semibold text-[#3A2618] sm:text-[13px]">{title}</h4>
                <p className="text-[11px] leading-relaxed text-[#644A37] sm:text-xs">{detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </ParchmentMenuSection>

      {/* Compact tip bar */}
      <ParchmentMenuSection title="Good to Know">
        <div className="flex flex-col gap-2 text-xs leading-relaxed text-[#5E4432] sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p className="inline-flex items-start gap-2">
            <ShoppingBasket
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9B6B22]"
              aria-hidden="true"
            />
            <span>
              Reopen this guide anytime using the <strong>ⓘ</strong> button in the bottom-right
              corner of the homepage.
            </span>
          </p>
          <p className="inline-flex items-start gap-2">
            <HardDrive className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9B6B22]" aria-hidden="true" />
            <span>
              Export a JSON backup, restore deleted items (30-day recovery), or reset data in{' '}
              <strong>Settings</strong>.
            </span>
          </p>
        </div>
      </ParchmentMenuSection>
    </div>
  );
}

/**
 * Page 2 — About Cooking Buddy (purpose, philosophy, local-first privacy, and AI illustration disclosure).
 */
export function WelcomeAboutPage() {
  return (
    <div data-testid="parchment-page-2" className="mx-auto max-w-2xl space-y-5 pb-2">
      {/* Untouched official logo & tagline header */}
      <div className="flex flex-col items-center text-center">
        <img
          src="/assets/branding/cooking-buddy-logo-hero.webp"
          alt="Cooking Buddy logo"
          width={774}
          height={612}
          data-testid="parchment-brand-logo"
          className="h-24 w-auto object-contain select-none sm:h-28"
        />
        <h2
          id="homepage-info-title"
          className="mt-1 font-[family-name:var(--font-heading)] text-lg font-bold tracking-tight text-[#3A2618] sm:text-xl"
        >
          About Cooking Buddy
        </h2>
        <p className="mt-0.5 font-[family-name:var(--font-heading)] text-xs italic text-[#8D611B] sm:text-sm">
          {OFFICIAL_TAGLINE}
        </p>
      </div>

      {/* Purpose & Philosophy */}
      <ParchmentMenuSection title="Our Purpose & Philosophy">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#B0822D]/40 bg-[#F9EED8] text-[#8E5D1A] sm:inline-flex"
          >
            <ChefHat className="h-4 w-4" />
          </span>
          <p className="text-xs leading-relaxed text-[#4E3727] sm:text-sm">
            Cooking Buddy is an Indian-first kitchen companion crafted to make everyday cooking
            calmer, clearer, and more enjoyable. Whether you are deciding what to cook with
            ingredients already in your kitchen or keeping track of timers across a multi-step
            recipe, every screen is designed to stay warm, readable, and free of clutter.
          </p>
        </div>
      </ParchmentMenuSection>

      {/* Local-First Privacy */}
      <ParchmentMenuSection title="Local-First & Private by Design">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#B0822D]/40 bg-[#F9EED8] text-[#8E5D1A] sm:inline-flex"
          >
            <HardDrive className="h-4 w-4" />
          </span>
          <div className="space-y-1.5 text-xs leading-relaxed text-[#4E3727] sm:text-sm">
            <p>
              Cooking Buddy works directly in your browser with{' '}
              <strong>no accounts, no sign-ups, and no cloud tracking</strong>. Your saved recipes,
              personal recipes, notes, allergy settings, meal plans, shopping lists, and cooking
              history are stored locally on your device and remain available offline.
            </p>
            <p className="text-[11px] text-[#6B4F3B] sm:text-xs">
              Use <strong>Settings → Data Management</strong> anytime to export or import a local
              JSON backup, or to reset all personal data back to defaults.
            </p>
          </div>
        </div>
      </ParchmentMenuSection>

      {/* AI-Generated Illustration Disclosure */}
      <ParchmentMenuSection title="AI-Generated Illustration Disclosure">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#B0822D]/40 bg-[#F9EED8] text-[#8E5D1A] sm:inline-flex"
          >
            <Sparkles className="h-4 w-4" />
          </span>
          <p className="text-xs leading-relaxed text-[#4E3727] sm:text-sm">
            All recipes in Cooking Buddy come from our curated culinary catalogue, while the
            hand-drawn dish illustrations displayed across recipe cards, featured collections, and
            recipe pages are <strong>AI-generated illustrations</strong> created for visual warmth
            and cookbook charm. They serve as artistic illustrations rather than photographs of
            finished dishes, and Cooking Buddy uses no runtime AI or chatbot while you cook.
          </p>
        </div>
      </ParchmentMenuSection>
    </div>
  );
}
