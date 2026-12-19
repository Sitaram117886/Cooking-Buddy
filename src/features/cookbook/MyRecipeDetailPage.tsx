import { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Flame,
  Info,
  Pencil,
  Play,
  Timer,
  Trash2,
  Users,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from '@/components/common';
import { Badge, Button, ConfirmDialog, Container, Surface } from '@/components/ui';
import {
  buildCookbookPath,
  buildCookingStudioPath,
  buildMyRecipeEditPath,
} from '@/constants/routes';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { MY_RECIPES_PRIVACY_NOTICE } from './components/PersonalRecipeForm';
import { usePersonalRecipeActions, usePersonalRecipeDetail } from './hooks/usePersonalRecipes';

function formatMins(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

/**
 * Full-page Personal Recipe Details view (`/cookbook/my-recipes/:recipeId`)
 * (MR-D1, MR-D3, MR-D5, MR-D6, MR-D7, MR-D11).
 */
export function MyRecipeDetailPage() {
  const { recipeId } = useParams();
  const navigate = useNavigate();
  const { isLoading, loadError, recipe, refresh } = usePersonalRecipeDetail(recipeId);
  const { deleteRecipe } = usePersonalRecipeActions();

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useDocumentTitle(recipe ? `${recipe.name} — My Recipes` : 'My Recipe — My Cookbook');

  const myRecipesListPath = buildCookbookPath('my-recipes');

  if (isLoading) {
    return <PageSkeleton />;
  }

  if (loadError) {
    return (
      <Container className="py-10">
        <ErrorState
          title="Could not load personal recipe"
          message={loadError.message}
          onRetry={() => {
            void refresh();
          }}
        />
      </Container>
    );
  }

  if (!recipe) {
    return (
      <Container className="py-10">
        <EmptyState
          icon={<BookOpen className="h-6 w-6" aria-hidden="true" />}
          title="Personal recipe not found"
          description="This personal recipe may have been deleted or the link is no longer valid. If you deleted it recently, you can restore it within 30 days in Settings → Data Management → Recently Deleted."
          action={
            <Link
              to={myRecipesListPath}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline hover:bg-[var(--color-accent-primary-hover)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to My Recipes
            </Link>
          }
        />
      </Container>
    );
  }

  const orderedIngredients = [...recipe.ingredients].sort((a, b) => a.position - b.position);
  const orderedSteps = [...recipe.steps].sort((a, b) => a.order - b.order);
  const totalTimeMins = recipe.prepTimeMins + recipe.cookTimeMins;
  const cookPath = buildCookingStudioPath(recipe.recipeId, { servings: recipe.servings });
  const editPath = buildMyRecipeEditPath(recipe.recipeId);

  const handleConfirmDelete = async () => {
    setIsDeleting(true);
    try {
      const res = await deleteRecipe(recipe);
      if (res.ok) {
        setDeleteDialogOpen(false);
        navigate(myRecipesListPath, { replace: true });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="pb-12">
      <PageHeader
        eyebrow="My Cookbook · My Recipes"
        title={recipe.name}
        description={recipe.description ?? undefined}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={cookPath}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--color-text-on-accent)] no-underline hover:bg-[var(--color-accent-primary-hover)]"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              Start Cooking
            </Link>
            <Link
              to={editPath}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] px-4 py-2.5 text-sm font-semibold text-[var(--color-text-primary)] no-underline hover:bg-[var(--cb-beige-100)]"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Edit Recipe
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => setDeleteDialogOpen(true)}
              className="gap-1.5 text-[var(--color-status-danger)] hover:bg-[var(--color-status-danger-soft)]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Delete
            </Button>
          </div>
        }
      />

      <Container className="space-y-6 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={myRecipesListPath}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--color-accent-primary)] no-underline hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to My Recipes
          </Link>
          <Badge tone="neutral">My Recipe</Badge>
        </div>

        {/* Metadata Summary Strip */}
        <Surface variant="card" padding="md" radius="lg">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="space-y-0.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-muted)]">
                <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                Prep Time
              </dt>
              <dd className="text-sm font-semibold text-[var(--color-text-primary)]">
                {formatMins(recipe.prepTimeMins)}
              </dd>
            </div>
            <div className="space-y-0.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-muted)]">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                Cook Time
              </dt>
              <dd className="text-sm font-semibold text-[var(--color-text-primary)]">
                {formatMins(recipe.cookTimeMins)}
              </dd>
            </div>
            <div className="space-y-0.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-muted)]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Total Time
              </dt>
              <dd className="text-sm font-semibold text-[var(--color-text-primary)]">
                {formatMins(totalTimeMins)}
              </dd>
            </div>
            <div className="space-y-0.5">
              <dt className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-muted)]">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                Servings
              </dt>
              <dd className="text-sm font-semibold text-[var(--color-text-primary)]">
                {recipe.servings} {recipe.servings === 1 ? 'serving' : 'servings'}
              </dd>
            </div>
          </dl>
        </Surface>

        {/* Mandatory verbatim privacy notice */}
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] px-4 py-3 text-sm text-[var(--color-text-secondary)]"
        >
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent-primary)]"
            aria-hidden="true"
          />
          <p>{MY_RECIPES_PRIVACY_NOTICE}</p>
        </div>

        {/* Ingredients + Instructions Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-start">
          {/* Ingredients */}
          <Surface variant="card" padding="lg" radius="lg" className="space-y-4">
            <div className="space-y-1">
              <h2 className="font-[family-name:var(--font-heading)] text-xl font-semibold text-[var(--color-text-primary)]">
                Ingredients ({orderedIngredients.length})
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">
                Quantities are free-text and shown as written for {recipe.servings}{' '}
                {recipe.servings === 1 ? 'serving' : 'servings'} (no automatic scaling).
              </p>
            </div>

            <ul className="divide-y divide-[var(--color-border-subtle)]" aria-label="Ingredients">
              {orderedIngredients.map((item) => (
                <li
                  key={item.ingredientRowId}
                  className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="text-sm font-medium text-[var(--color-text-primary)]">
                    {item.name}
                  </span>
                  {item.quantity ? (
                    <span className="text-sm font-semibold text-[var(--color-accent-highlight)]">
                      {item.quantity}
                    </span>
                  ) : (
                    <span className="text-xs text-[var(--color-text-muted)]">As written</span>
                  )}
                </li>
              ))}
            </ul>
          </Surface>

          {/* Ordered Cooking Instructions */}
          <Surface variant="card" padding="lg" radius="lg" className="space-y-4">
            <h2 className="font-[family-name:var(--font-heading)] text-xl font-semibold text-[var(--color-text-primary)]">
              Cooking Instructions ({orderedSteps.length})
            </h2>

            <ol className="space-y-3" aria-label="Cooking instructions">
              {orderedSteps.map((step) => (
                <li
                  key={step.stepId}
                  className="flex items-start gap-3.5 rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-cream-100)] p-4"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--cb-terracotta-100)] text-xs font-bold text-[var(--color-accent-primary)]"
                  >
                    {step.order}
                  </span>
                  <p className="flex-1 text-sm leading-relaxed break-words whitespace-pre-wrap text-[var(--color-text-primary)]">
                    {step.text}
                  </p>
                </li>
              ))}
            </ol>
          </Surface>
        </div>
      </Container>

      <ConfirmDialog
        isOpen={deleteDialogOpen}
        onClose={() => {
          if (!isDeleting) setDeleteDialogOpen(false);
        }}
        onConfirm={handleConfirmDelete}
        isConfirming={isDeleting}
        tone="destructive"
        title={`Delete "${recipe.name}"?`}
        description="This personal recipe will be moved to Recently Deleted for 30 days and you can undo right away. Any past Cooking History records for this recipe will stay preserved."
        confirmLabel="Delete Recipe"
      />
    </div>
  );
}

export default MyRecipeDetailPage;
