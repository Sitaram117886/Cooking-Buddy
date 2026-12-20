import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import type { AllergyPreferenceRecord } from '@/database';
import { evaluateCardAllergy } from '@/services/allergy';
import type { RecipeMatchResult } from '@/services/ingredients';
import { MatchRecipeCard } from './MatchRecipeCard';

export interface MatchResultGroupProps {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly badgeTone: 'green' | 'warning' | 'neutral';
  readonly matches: readonly RecipeMatchResult[];
  readonly allergies: readonly AllergyPreferenceRecord[];
  readonly allergenDisplayNames: ReadonlyMap<string, string>;
  readonly isFavourite: (recipeId: string) => boolean;
  readonly isFavouritePending: (recipeId: string) => boolean;
  readonly onToggleFavourite: (recipeId: string, recipeName: string) => void;
}

const INITIAL_VISIBLE_COUNT = 6;

/**
 * Collapsible match classification group (Ready to Cook, Almost Ready, Explore More)
 * with genuine See All / Show fewer behaviour. Empty groups are hidden per Blueprint §5.3.
 */
export function MatchResultGroup({
  id,
  title,
  description,
  badgeTone,
  matches,
  allergies,
  allergenDisplayNames,
  isFavourite,
  isFavouritePending,
  onToggleFavourite,
}: MatchResultGroupProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  // Keyed to the current match list so expansion resets cleanly when the match list changes (AUD-02)
  const listKey = `${matches.length}:${matches[0]?.recipe.recipeId ?? ''}:${matches[matches.length - 1]?.recipe.recipeId ?? ''}`;
  const [expandedAllForKey, setExpandedAllForKey] = useState<string | null>(null);

  // Blueprint §5.3: Empty groups are hidden
  if (matches.length === 0) {
    return null;
  }

  const isShowingAll = expandedAllForKey === listKey;
  const visibleMatches = isShowingAll ? matches : matches.slice(0, INITIAL_VISIBLE_COUNT);
  const remainingCount = matches.length - visibleMatches.length;

  function handleToggleGroup() {
    if (isExpanded) {
      // Collapsing restores the initial visible limit without nested state updaters (AUD-02, AUD2-01)
      setExpandedAllForKey(null);
    }
    setIsExpanded(!isExpanded);
  }

  function handleToggleSeeAll() {
    setExpandedAllForKey((prev) => (prev === listKey ? null : listKey));
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-3">
        <button
          type="button"
          onClick={handleToggleGroup}
          aria-expanded={isExpanded}
          aria-controls={`${id}-panel`}
          className="group flex min-h-11 cursor-pointer items-center gap-2.5 text-left"
        >
          {isExpanded ? (
            <ChevronUp
              className="h-5 w-5 shrink-0 text-[var(--color-text-secondary)]"
              aria-hidden="true"
            />
          ) : (
            <ChevronDown
              className="h-5 w-5 shrink-0 text-[var(--color-text-secondary)]"
              aria-hidden="true"
            />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id={`${id}-heading`}
                className="text-xl font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-accent-primary)] sm:text-2xl"
              >
                {title}
              </h2>
              <Badge tone={badgeTone}>{matches.length.toLocaleString()}</Badge>
            </div>
            <p className="text-sm text-[var(--color-text-secondary)]">{description}</p>
          </div>
        </button>

        {isExpanded && matches.length > INITIAL_VISIBLE_COUNT && (
          <Button type="button" variant="ghost" size="sm" onClick={handleToggleSeeAll}>
            {isShowingAll ? 'Show fewer' : `See All (${matches.length.toLocaleString()})`}
          </Button>
        )}
      </div>

      {isExpanded && (
        <div id={`${id}-panel`} className="space-y-4">
          <div
            data-testid={`${id}-grid`}
            className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3"
          >
            {visibleMatches.map((match) => {
              const allergyEval = evaluateCardAllergy(
                match.recipe,
                allergies,
                allergenDisplayNames,
              );
              return (
                <MatchRecipeCard
                  key={match.recipe.recipeId}
                  match={match}
                  allergyEvaluation={allergyEval}
                  isFavourite={isFavourite(match.recipe.recipeId)}
                  isFavouritePending={isFavouritePending(match.recipe.recipeId)}
                  onToggleFavourite={() =>
                    void onToggleFavourite(match.recipe.recipeId, match.recipe.name)
                  }
                />
              );
            })}
          </div>

          {remainingCount > 0 && (
            <div className="flex justify-center pt-1">
              <Button type="button" variant="secondary" onClick={handleToggleSeeAll}>
                See All in {title} ({remainingCount.toLocaleString()} more)
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
