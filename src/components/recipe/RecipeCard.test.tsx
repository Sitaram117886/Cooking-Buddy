import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '@/components/ui';
import { RecipeCard } from './RecipeCard';

describe('RecipeCard (Standard & Compact variants)', () => {
  it('renders Standard variant with SVG placeholder (no photos), metadata, allergy conflict badge, and link', () => {
    const { container } = render(
      <MemoryRouter>
        <RecipeCard
          recipeId="cb-in-00001"
          name="Masala Karela Recipe"
          cuisineDisplay="Indian"
          totalTimeMins={45}
          difficulty="Medium"
          placeholderKey="placeholder-indian"
          to="/recipes/cb-in-00001"
          allergyIndicator="conflict"
          action={<Button size="sm">Save</Button>}
        />
      </MemoryRouter>,
    );

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Masala Karela Recipe' })).toHaveAttribute(
      'href',
      '/recipes/cb-in-00001',
    );
    expect(screen.getByText('Indian')).toBeInTheDocument();
    expect(screen.getByText('45 min')).toBeInTheDocument();
    expect(screen.getByText('Medium')).toBeInTheDocument();
    expect(screen.getByText('Allergy conflict')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('renders Compact variant with formatted hours, incomplete allergy warning, and onSelect callback', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(
      <RecipeCard
        recipeId="cb-in-00002"
        name="Slow Simmered Dal"
        cuisineDisplay="North Indian"
        totalTimeMins={75}
        difficulty="Hard"
        variant="compact"
        onSelect={onSelect}
        allergyIndicator="incomplete"
        metaNote="Saved yesterday"
      />,
    );

    expect(screen.getByText('1 hr 15 min')).toBeInTheDocument();
    expect(screen.getByText('Allergy info incomplete')).toBeInTheDocument();
    expect(screen.getByText('Saved yesterday')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Slow Simmered Dal' }));
    expect(onSelect).toHaveBeenCalledWith('cb-in-00002');
  });

  it('generates unique SVG linearGradient IDs when multiple recipe placeholders render together', () => {
    const { container } = render(
      <div>
        <RecipeCard
          recipeId="cb-in-00001"
          name="Recipe One"
          cuisineDisplay="Indian"
          totalTimeMins={20}
          placeholderKey="placeholder-indian"
        />
        <RecipeCard
          recipeId="cb-in-00002"
          name="Recipe Two"
          cuisineDisplay="Indian"
          totalTimeMins={30}
          placeholderKey="placeholder-indian"
        />
        <RecipeCard
          recipeId="cb-in-00003"
          name="Recipe Three"
          cuisineDisplay="Indian"
          totalTimeMins={40}
          placeholderKey="placeholder-indian"
        />
      </div>,
    );

    const gradients = Array.from(container.querySelectorAll('linearGradient'));
    const ids = gradients.map((node) => node.getAttribute('id'));
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);

    const rects = Array.from(container.querySelectorAll('svg rect'));
    expect(rects.map((node) => node.getAttribute('fill'))).toEqual(ids.map((id) => `url(#${id})`));
  });
});
