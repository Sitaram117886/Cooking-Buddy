import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  UnsavedChangesDialog,
} from '@/components/common';
import { Container } from '@/components/ui';
import { buildCookbookPath, buildMyRecipeDetailPath } from '@/constants/routes';
import type { CreatePersonalRecipeInput } from '@/database';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useUnsavedChangesWarning } from '@/hooks/useUnsavedChangesWarning';
import { PersonalRecipeForm } from './components/PersonalRecipeForm';
import { usePersonalRecipeActions, usePersonalRecipeDetail } from './hooks/usePersonalRecipes';

/**
 * Full-page Create (`/cookbook/my-recipes/new`) and Edit (`/cookbook/my-recipes/:recipeId/edit`)
 * page for Personal Recipes with unsaved-change protection (MR-D1, MR-D4, MR-D10, MR-D11).
 */
export function MyRecipeEditorPage() {
  const { recipeId } = useParams();
  const isEditMode = Boolean(recipeId);
  const navigate = useNavigate();

  const detail = usePersonalRecipeDetail(isEditMode ? recipeId : undefined);
  const { createRecipe, updateRecipe } = usePersonalRecipeActions();

  const [isDirty, setIsDirty] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [postSaveDestination, setPostSaveDestination] = useState<string | null>(null);

  useDocumentTitle(
    isEditMode
      ? detail.recipe
        ? `Edit ${detail.recipe.name} — My Recipes`
        : 'Edit Personal Recipe — My Cookbook'
      : 'Create Personal Recipe — My Cookbook',
  );

  const unsavedWarning = useUnsavedChangesWarning({
    when: isDirty && postSaveDestination === null,
  });

  // Navigate only after dirty guard is cleared so useBlocker never intercepts a successful save.
  useEffect(() => {
    if (postSaveDestination) {
      navigate(postSaveDestination, { replace: true });
    }
  }, [navigate, postSaveDestination]);

  const myRecipesListPath = buildCookbookPath('my-recipes');
  const cancelDestination =
    isEditMode && recipeId ? buildMyRecipeDetailPath(recipeId) : myRecipesListPath;

  if (isEditMode && detail.isLoading) {
    return <PageSkeleton />;
  }

  if (isEditMode && detail.loadError) {
    return (
      <Container className="py-10">
        <ErrorState
          title="Could not load personal recipe for editing"
          message={detail.loadError.message}
          onRetry={() => {
            void detail.refresh();
          }}
        />
      </Container>
    );
  }

  if (isEditMode && !detail.recipe) {
    return (
      <Container className="py-10">
        <EmptyState
          icon={<BookOpen className="h-6 w-6" aria-hidden="true" />}
          title="Personal recipe not found"
          description="This personal recipe could not be found or was deleted."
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

  const handleSubmit = async (input: CreatePersonalRecipeInput) => {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      if (isEditMode && detail.recipe) {
        const res = await updateRecipe(detail.recipe.recipeId, detail.recipe.revision, input);
        if (res.ok && res.data) {
          setIsDirty(false);
          setPostSaveDestination(buildMyRecipeDetailPath(res.data.recipeId));
        } else {
          setSubmitError(res.error ?? 'Could not save changes.');
          if (res.conflict) {
            void detail.refresh();
          }
        }
      } else {
        const res = await createRecipe(input);
        if (res.ok && res.data) {
          setIsDirty(false);
          setPostSaveDestination(buildMyRecipeDetailPath(res.data.recipeId));
        } else {
          setSubmitError(res.error ?? 'Could not save your personal recipe.');
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pb-12">
      <PageHeader
        eyebrow="My Cookbook · My Recipes"
        title={isEditMode ? 'Edit Personal Recipe' : 'Create Personal Recipe'}
        description={
          isEditMode
            ? 'Update your recipe details, ingredients, or cooking instructions.'
            : 'Write down your own recipe to keep in My Recipes and cook anytime in Cooking Studio.'
        }
      />

      <Container className="max-w-3xl space-y-5 pt-6">
        <Link
          to={cancelDestination}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--color-accent-primary)] no-underline hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {isEditMode ? 'Back to Recipe' : 'Back to My Recipes'}
        </Link>

        <PersonalRecipeForm
          key={isEditMode ? detail.recipe?.recipeId : 'new'}
          mode={isEditMode ? 'edit' : 'create'}
          initialRecipe={isEditMode ? detail.recipe : null}
          isSubmitting={isSubmitting}
          submitError={submitError}
          onSubmit={handleSubmit}
          onCancel={() => navigate(cancelDestination)}
          onDirtyChange={setIsDirty}
        />
      </Container>

      <UnsavedChangesDialog
        isOpen={unsavedWarning.isBlocked}
        onKeepEditing={unsavedWarning.reset}
        onDiscard={unsavedWarning.proceed}
        title="Discard recipe changes?"
        description="You have unsaved changes to this personal recipe. Leaving now will discard your edits."
      />
    </div>
  );
}

export default MyRecipeEditorPage;
