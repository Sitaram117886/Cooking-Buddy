import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '@/components/ui';
import { FavouriteButton } from './FavouriteButton';
import { RecipeCard } from './RecipeCard';

describe('RecipeCard (Standard & Compact variants)', () => {
  it('renders Standard variant with local illustration, metadata, allergy conflict badge, and link', () => {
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

    const img = container.querySelector('img');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('data-illustration-asset', 'food-024');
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
          recipeId="cb-in-placeholder-1"
          name="Recipe One"
          cuisineDisplay="Indian"
          totalTimeMins={20}
          placeholderKey="placeholder-indian"
        />
        <RecipeCard
          recipeId="cb-in-placeholder-2"
          name="Recipe Two"
          cuisineDisplay="Indian"
          totalTimeMins={30}
          placeholderKey="placeholder-indian"
        />
        <RecipeCard
          recipeId="cb-in-placeholder-3"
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

  it('provides full-surface hover/active/reduced-motion affordance, keyboard Enter navigation, and isolates FavouriteButton clicks', async () => {
    const user = userEvent.setup();
    const onToggleFav = vi.fn();

    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <RecipeCard
                recipeId="cb-in-00001"
                name="Masala Karela Recipe"
                cuisineDisplay="Indian"
                totalTimeMins={45}
                difficulty="Medium"
                to="/recipes/cb-in-00001"
                action={
                  <FavouriteButton
                    recipeName="Masala Karela Recipe"
                    isFavourite={false}
                    onToggle={onToggleFav}
                  />
                }
              />
            }
          />
          <Route path="/recipes/:recipeId" element={<h1>Recipe Detail Destination</h1>} />
        </Routes>
      </MemoryRouter>,
    );

    const surface = container.querySelector('article > div');
    expect(surface).toHaveClass(
      'cursor-pointer',
      'hover:-translate-y-1',
      'active:scale-[0.99]',
      'motion-reduce:hover:translate-y-0',
    );

    // Favourite button click stays isolated (does not trigger recipe navigation)
    const favBtn = screen.getByRole('button', { name: 'Save Masala Karela Recipe to favourites' });
    await user.click(favBtn);
    expect(onToggleFav).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole('heading', { name: 'Recipe Detail Destination' }),
    ).not.toBeInTheDocument();

    // Card link is keyboard-focusable and activates on Enter
    const cardLink = screen.getByRole('link', { name: 'Masala Karela Recipe' });
    cardLink.focus();
    expect(cardLink).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(
      await screen.findByRole('heading', { name: 'Recipe Detail Destination' }),
    ).toBeInTheDocument();
  });

  it('renders mobileCompactGrid four-part layout with isolated FavouriteButton and allergy badge preservation (UX-D6)', async () => {
    const user = userEvent.setup();
    const onToggleFav = vi.fn();

    const { container } = render(
      <MemoryRouter>
        <RecipeCard
          recipeId="cb-in-00001"
          name="Masala Karela Recipe"
          cuisineDisplay="Indian"
          totalTimeMins={45}
          difficulty="Medium"
          to="/recipes/cb-in-00001"
          allergyIndicator="conflict"
          allergyLabel="Contains Dairy"
          mobileCompactGrid
          action={
            <FavouriteButton
              recipeName="Masala Karela Recipe"
              isFavourite={false}
              compactOnMobile
              onToggle={onToggleFav}
            />
          }
        />
      </MemoryRouter>,
    );

    expect(container.querySelector('article')).toHaveAttribute('data-mobile-compact-card', 'true');
    expect(screen.getByRole('link', { name: 'Masala Karela Recipe' })).toHaveAttribute(
      'href',
      '/recipes/cb-in-00001',
    );
    expect(screen.getByText('Contains Dairy')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Save Masala Karela Recipe to favourites' }),
    );
    expect(onToggleFav).toHaveBeenCalledTimes(1);
  });
});
