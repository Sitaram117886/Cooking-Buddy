import { Link, useParams } from 'react-router';
import { RoutePlaceholder } from '@/components/common';
import { buildCookingStudioPath } from '@/constants/routes';

export function RecipeDetailsPage() {
  const { recipeId = '' } = useParams();

  return (
    <RoutePlaceholder
      title="Recipe Details"
      description={`Recipe detail view for recipe ID "${recipeId || 'unassigned'}" (Overview, Ingredients, Allergy Information, Instructions) will be implemented in Stage 6.`}
      stageLabel="Scheduled for Stage 6"
    >
      {recipeId && (
        <div className="pt-2">
          <Link
            to={buildCookingStudioPath(recipeId)}
            className="inline-flex min-h-11 items-center rounded-[var(--radius-md)] bg-[var(--color-accent-primary)] px-5 py-2.5 text-sm font-medium text-[var(--color-text-on-accent)] hover:bg-[var(--color-accent-primary-hover)]"
          >
            Cooking Studio Route
          </Link>
        </div>
      )}
    </RoutePlaceholder>
  );
}

export default RecipeDetailsPage;
