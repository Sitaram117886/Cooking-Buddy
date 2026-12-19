import { useState } from 'react';
import { BookOpen, Info, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/common';
import { ConfirmDialog } from '@/components/ui';
import { ROUTES } from '@/constants/routes';
import type { PersonalRecipeRecord } from '@/database';
import type { CookbookMutationResult } from '../hooks/useCookbookData';
import { MyRecipeCard } from './MyRecipeCard';
import { MY_RECIPES_PRIVACY_NOTICE } from './PersonalRecipeForm';

export interface MyRecipesSectionProps {
  readonly recipes: readonly PersonalRecipeRecord[];
  readonly onDeleteRecipe: (recipe: PersonalRecipeRecord) => Promise<CookbookMutationResult>;
}

/**
 * My Recipes tab panel inside My Cookbook (MR-D1, MR-D3, MR-D5, MR-D7, MR-D9, MR-D11).
 */
export function MyRecipesSection({ recipes, onDeleteRecipe }: MyRecipesSectionProps) {
  const [deletingRecipe, setDeletingRecipe] = useState<PersonalRecipeRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!deletingRecipe) return;
    setIsDeleting(true);
    try {
      await onDeleteRecipe(deletingRecipe);
      setDeletingRecipe(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-heading)] text-xl font-semibold text-[var(--color-text-primary)]">
            My Recipes ({recipes.length})
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Your own homemade recipes — cook them in Cooking Studio anytime, stored privately on
            this device.
          </p>
        </div>

        <Link
          to={ROUTES.MY_RECIPE_NEW}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline hover:bg-[var(--color-accent-primary-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create Recipe
        </Link>
      </div>

      {/* Mandatory verbatim privacy / boundary clarification */}
      <div
        role="note"
        data-testid="my-recipes-tab-privacy-notice"
        className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] px-4 py-3 text-sm text-[var(--color-text-secondary)]"
      >
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-primary)]"
          aria-hidden="true"
        />
        <p>{MY_RECIPES_PRIVACY_NOTICE}</p>
      </div>

      {recipes.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" aria-hidden="true" />}
          title="No personal recipes yet"
          description="Save your family favourites and everyday originals here. Personal recipes work seamlessly with Cooking Studio and Cooking History."
          action={
            <Link
              to={ROUTES.MY_RECIPE_NEW}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline hover:bg-[var(--color-accent-primary-hover)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Your First Recipe
            </Link>
          }
        />
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="My personal recipes">
          {recipes.map((recipe) => (
            <li key={recipe.recipeId}>
              <MyRecipeCard recipe={recipe} onRequestDelete={setDeletingRecipe} />
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        isOpen={deletingRecipe !== null}
        onClose={() => {
          if (!isDeleting) setDeletingRecipe(null);
        }}
        onConfirm={handleConfirmDelete}
        isConfirming={isDeleting}
        tone="destructive"
        title={deletingRecipe ? `Delete "${deletingRecipe.name}"?` : 'Delete personal recipe?'}
        description="This personal recipe will be moved to Recently Deleted for 30 days and you can undo right away. Any past Cooking History records for this recipe will stay preserved."
        confirmLabel="Delete Recipe"
      />
    </div>
  );
}
