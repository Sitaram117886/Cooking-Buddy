import {
  AlertTriangle,
  Bookmark,
  ChefHat,
  Clock,
  Play,
  ShieldAlert,
  StickyNote,
  Users,
} from 'lucide-react';
import { Link } from 'react-router';
import { FavouriteButton, RecipeIllustration } from '@/components/recipe';
import { Badge, Button, Surface } from '@/components/ui';
import { buildCookingStudioPath } from '@/constants/routes';
import type { CookingSessionRecord, PersonalRatingRecord } from '@/database';
import { PersonalRatingControl } from '@/features/cookbook/components';
import type { DetailedRecipeAllergyEvaluation } from '@/services/allergy';
import type { RecipeDislikeEvaluation } from '@/services/ingredients';
import type { FullCatalogueRecipe } from '@/types/catalogue';
import { ServingsControl } from './ServingsControl';

export interface RecipeOverviewSectionProps {
  readonly recipe: FullCatalogueRecipe;
  readonly servings: number;
  readonly onServingsChange: (nextServings: number) => void;
  readonly isFavourite: boolean;
  readonly isFavouritePending: boolean;
  readonly onToggleFavourite: () => void;
  readonly collectionCount: number;
  readonly onOpenCollections: () => void;
  readonly notesCount: number;
  readonly onOpenNotes: () => void;
  readonly personalRating: PersonalRatingRecord | null;
  readonly onSetPersonalRating?: (rating: number) => void | Promise<void>;
  readonly onClearPersonalRating?: () => void | Promise<void>;
  readonly resumableSession: CookingSessionRecord | null;
  readonly allergyEvaluation: DetailedRecipeAllergyEvaluation;
  readonly dislikes: RecipeDislikeEvaluation;
}

function formatDurationMins(mins: number | null): string {
  if (mins === null) return 'Unspecified';
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'}`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hours} hr${hours === 1 ? '' : 's'}` : `${hours} hr ${rem} min`;
}

/**
 * Overview section (#overview):
 * - Desktop (>=1024px): artwork and overview side-by-side (`lg:grid-cols-12`, S6-D1).
 * - Tablet & mobile (<1024px): stacked, image first (S6-D1).
 * - Includes servings adjuster (1–100), Start/Resume Cooking handoff, independent Favourite &
 *   Save to Cookbook controls, Personal Notes trigger, read-only private personal rating,
 *   prominent allergy warning banner, and separate neutral D02 disliked-ingredient notice.
 */
export function RecipeOverviewSection({
  recipe,
  servings,
  onServingsChange,
  isFavourite,
  isFavouritePending,
  onToggleFavourite,
  collectionCount,
  onOpenCollections,
  notesCount,
  onOpenNotes,
  personalRating,
  onSetPersonalRating,
  onClearPersonalRating,
  resumableSession,
  allergyEvaluation,
  dislikes,
}: RecipeOverviewSectionProps) {
  const rawOriginalRecipeName = recipe.source.RecipeName?.trim() ?? '';
  const showOriginalHindiName =
    recipe.sourceTraceability.sourceOrigin === 'hindi_translated' &&
    rawOriginalRecipeName.length > 0 &&
    rawOriginalRecipeName !== recipe.name.trim();

  const startNewPath = buildCookingStudioPath(recipe.recipeId, { servings });
  const resumePath = resumableSession
    ? buildCookingStudioPath(recipe.recipeId, { sessionId: resumableSession.sessionId })
    : null;

  return (
    <section
      id="overview"
      aria-labelledby="recipe-title"
      className="scroll-mt-[var(--recipe-sticky-offset,148px)]"
    >
      <Surface variant="elevated" className="overflow-hidden p-4 sm:p-6 lg:p-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
          {/* Image first on mobile & tablet; left column on desktop >=1024px (S6-D1) */}
          <div className="lg:col-span-5">
            <RecipeIllustration
              recipeId={recipe.recipeId}
              placeholderKey={recipe.image.placeholderKey}
              aspectRatio="4/3"
              label={`${recipe.name} illustration`}
              sizes="(max-width: 1023px) 94vw, 480px"
              disclosure="caption"
              showMissingIllustrationMessage
              priority
            />
          </div>

          {/* Overview metadata and actions */}
          <div className="space-y-5 lg:col-span-7">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="terracotta">{recipe.cuisine.displayLabel}</Badge>
                {recipe.cuisine.displayLabel !== recipe.cuisine.topLevelGroup && (
                  <Badge tone="neutral">{recipe.cuisine.topLevelGroup}</Badge>
                )}
                <Badge tone="neutral">{recipe.course.displayLabel}</Badge>
                <Badge
                  tone={
                    recipe.difficulty === 'Easy'
                      ? 'green'
                      : recipe.difficulty === 'Medium'
                        ? 'warning'
                        : 'danger'
                  }
                >
                  {recipe.difficulty}
                </Badge>
              </div>

              <h1
                id="recipe-title"
                className="font-[family-name:var(--font-heading)] text-2xl leading-tight font-bold tracking-tight text-[var(--color-text-primary)] sm:text-3xl lg:text-4xl"
              >
                {recipe.name}
              </h1>

              {showOriginalHindiName && (
                <p lang="hi" className="text-base text-[var(--color-text-secondary)]">
                  {recipe.source.RecipeName}
                </p>
              )}

              {/* S6-D6: Render description ONLY when present in catalogue; never fabricate */}
              {recipe.description && (
                <p className="text-base leading-relaxed text-[var(--color-text-secondary)]">
                  {recipe.description}
                </p>
              )}
            </div>

            {/* Prominent Allergy Banner in Overview for confirmed conflict or incomplete info (S6-D5) */}
            {allergyEvaluation.status === 'confirmed_conflict' && (
              <div
                role="alert"
                className="flex flex-wrap items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-status-danger)]/40 bg-[var(--color-status-danger-soft)] p-3.5 text-sm text-[var(--color-status-danger-hover)]"
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">
                      Allergy conflict:{' '}
                      {allergyEvaluation.confirmedConflicts.map((c) => c.allergenName).join(', ')}
                    </p>
                    <p className="mt-0.5 text-xs">
                      Matches your saved allergy preferences based on verified ingredient mappings.
                    </p>
                  </div>
                </div>
                <a
                  href="#allergy-information"
                  className="text-xs font-semibold underline underline-offset-2"
                >
                  View allergy details
                </a>
              </div>
            )}

            {allergyEvaluation.status === 'incomplete_info' && (
              <div
                role="status"
                className="flex flex-wrap items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--color-status-warning)]/40 bg-[var(--color-status-warning-soft)] p-3.5 text-sm text-[var(--color-status-warning-hover)]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Allergy information incomplete — verify labels</p>
                    <p className="mt-0.5 text-xs">
                      One or more ingredients have unverified or compound-product allergen links for
                      your saved allergies.
                    </p>
                  </div>
                </div>
                <a
                  href="#allergy-information"
                  className="text-xs font-semibold underline underline-offset-2"
                >
                  View allergy details
                </a>
              </div>
            )}

            {/* D02: Strictly neutral disliked-ingredient notice, completely separate from allergies */}
            {dislikes.hasDislikedIngredients && (
              <div className="rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--cb-beige-100)] px-3.5 py-2.5 text-sm text-[var(--color-text-secondary)]">
                <span className="font-medium text-[var(--color-text-primary)]">
                  Preference note:
                </span>{' '}
                Contains ingredient(s) on your disliked list:{' '}
                <span className="font-medium">
                  {dislikes.matchedDislikes.map((d) => d.displayName).join(', ')}
                </span>
                .
              </div>
            )}

            {/* Time, yield, and conditional private rating metadata */}
            <dl className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-3.5 sm:grid-cols-4">
              <div>
                <dt className="flex items-center gap-1 text-xs font-medium text-[var(--color-text-muted)]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Prep
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-[var(--color-text-primary)]">
                  {formatDurationMins(recipe.prepTimeMins)}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-xs font-medium text-[var(--color-text-muted)]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Cook
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-[var(--color-text-primary)]">
                  {formatDurationMins(recipe.cookTimeMins)}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-xs font-medium text-[var(--color-text-muted)]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Total
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-[var(--color-text-primary)]">
                  {formatDurationMins(recipe.totalTimeMins)}
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-xs font-medium text-[var(--color-text-muted)]">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Original yield
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-[var(--color-text-primary)]">
                  {recipe.servings} {recipe.servings === 1 ? 'serving' : 'servings'}
                </dd>
              </div>
            </dl>

            {/* S8-D3 & D06: Interactive private overall rating synced with My Cookbook */}
            {onSetPersonalRating ? (
              <PersonalRatingControl
                recipeName={recipe.name}
                value={personalRating?.rating ?? null}
                size="sm"
                onChange={onSetPersonalRating}
                onClear={
                  personalRating && onClearPersonalRating ? onClearPersonalRating : undefined
                }
              />
            ) : (
              personalRating && (
                <div className="inline-flex items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--color-border-subtle)] bg-[var(--cb-gold-100)]/60 px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)]">
                  <span>Your rating: {personalRating.rating}/5</span>
                  <span className="text-[var(--color-text-muted)]">(Private)</span>
                </div>
              )
            )}

            {/* Servings Stepper (1..100, S6-D2) */}
            <ServingsControl
              servings={servings}
              baseServings={recipe.servings}
              onChange={onServingsChange}
            />

            {/* Primary & Cookbook actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {resumePath && resumableSession ? (
                <>
                  <Link
                    to={resumePath}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline shadow-[var(--shadow-subtle)] transition-colors hover:bg-[var(--color-accent-primary-hover)]"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Resume Cooking ({resumableSession.status} · {resumableSession.servings}{' '}
                    {resumableSession.servings === 1 ? 'serving' : 'servings'})
                  </Link>
                  {resumableSession.status === 'Paused' && (
                    <Link
                      to={startNewPath}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--color-text-primary)] no-underline transition-colors hover:bg-[var(--cb-beige-200)]"
                    >
                      <ChefHat className="h-4 w-4" aria-hidden="true" />
                      Start New Session
                    </Link>
                  )}
                </>
              ) : (
                <Link
                  to={startNewPath}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline shadow-[var(--shadow-subtle)] transition-colors hover:bg-[var(--color-accent-primary-hover)]"
                >
                  <ChefHat className="h-4 w-4" aria-hidden="true" />
                  Start Cooking
                </Link>
              )}

              <FavouriteButton
                recipeName={recipe.name}
                isFavourite={isFavourite}
                isPending={isFavouritePending}
                onToggle={onToggleFavourite}
              />

              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={onOpenCollections}
                className="gap-2"
              >
                <Bookmark className="h-4 w-4" aria-hidden="true" />
                <span>Save to Cookbook{collectionCount > 0 ? ` (${collectionCount})` : ''}</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={onOpenNotes}
                className="gap-2 border border-[var(--color-border-subtle)]"
              >
                <StickyNote className="h-4 w-4" aria-hidden="true" />
                <span>Personal Notes{notesCount > 0 ? ` (${notesCount})` : ''}</span>
              </Button>
            </div>
          </div>
        </div>
      </Surface>
    </section>
  );
}
