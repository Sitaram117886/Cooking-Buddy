import { useParams } from 'react-router';
import { RoutePlaceholder } from '@/components/common';

export function CookingStudioPage() {
  const { recipeId = '' } = useParams();

  return (
    <RoutePlaceholder
      title="Cooking Studio"
      description={`Task-based cooking workspace for recipe ID "${recipeId || 'unassigned'}" (dependency DAG, independent timers, autosave, and recovery) will be implemented in Stage 7. Session route structure remains refinable in Stage 6/7.`}
      stageLabel="Scheduled for Stage 7"
      tone="warning"
    />
  );
}

export default CookingStudioPage;
