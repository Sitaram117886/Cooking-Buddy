import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getAllIllustrationAssets } from '@/services/illustrations';
import {
  AI_ILLUSTRATION_DISCLOSURE_LABEL,
  MISSING_ILLUSTRATION_MESSAGE,
  RECIPE_DETAILS_AI_DISCLOSURE_BODY,
  RECIPE_DETAILS_AI_DISCLOSURE_PREFIX,
  RecipeIllustration,
} from './RecipeIllustration';

describe('RecipeIllustration', () => {
  it('renders a local responsive WebP illustration for a recipe mapped to an approved asset', () => {
    const { container } = render(
      <RecipeIllustration
        recipeId="cb-in-00396"
        placeholderKey="placeholder-indian"
        aspectRatio="4/3"
        label="Sweet Potato Dal illustration"
      />,
    );

    const img = screen.getByRole('img', { name: 'Sweet Potato Dal illustration' });
    expect(img.tagName).toBe('IMG');
    expect(img).toHaveAttribute('data-illustration-asset', 'food-001');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img.getAttribute('src')).toContain('/assets/illustrations/768/food-001.webp');
    expect(img.getAttribute('srcset')).toContain('/assets/illustrations/384/food-001.webp 384w');
    expect(img.getAttribute('srcset')).toContain('/assets/illustrations/768/food-001.webp 768w');
    expect(container.querySelector('.aspect-\\[4\\/3\\]')).not.toBeNull();
  });

  it('supports eager high-priority hero rendering and compact square 384w rendering', () => {
    render(
      <RecipeIllustration
        recipeId="cb-in-00065"
        aspectRatio="4/3"
        label="Paneer gravy hero"
        priority
      />,
    );

    const hero = screen.getByRole('img', { name: 'Paneer gravy hero' });
    expect(hero).toHaveAttribute('data-illustration-asset', 'food-002');
    expect(hero).toHaveAttribute('loading', 'eager');
    expect(hero).toHaveAttribute('decoding', 'sync');

    const { container } = render(
      <RecipeIllustration recipeId="cb-in-00065" aspectRatio="square" />,
    );
    const compactImg = container.querySelector('img');
    expect(compactImg).not.toBeNull();
    expect(compactImg?.getAttribute('src')).toContain('/assets/illustrations/384/food-002.webp');
    expect(compactImg).toHaveAttribute('aria-hidden', 'true');
  });

  it('falls back seamlessly to RecipePlaceholderImage when the image triggers onError', () => {
    const { container } = render(
      <RecipeIllustration
        recipeId="cb-in-00396"
        placeholderKey="placeholder-indian"
        label="Sweet Potato Dal illustration"
      />,
    );

    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    fireEvent.error(img!);

    expect(container.querySelector('img')).toBeNull();
    const fallbackSvg = container.querySelector('svg');
    expect(fallbackSvg).not.toBeNull();
    expect(fallbackSvg).toHaveAttribute('role', 'img');
    expect(fallbackSvg).toHaveAttribute('aria-label', 'Sweet Potato Dal illustration');
  });

  it('falls back cleanly to RecipePlaceholderImage for unknown recipe IDs and pending assets', () => {
    const { container: unknownContainer } = render(
      <RecipeIllustration
        recipeId="cb-in-unknown-99999"
        placeholderKey="placeholder-continental"
      />,
    );
    expect(unknownContainer.querySelector('img')).toBeNull();
    expect(unknownContainer.querySelector('svg')).not.toBeNull();

    const pendingAsset = getAllIllustrationAssets().find((a) => !a.available);
    if (pendingAsset) {
      const { container: pendingContainer } = render(
        <RecipeIllustration assetId={pendingAsset.assetId} placeholderKey="placeholder-other" />,
      );
      expect(pendingContainer.querySelector('img')).toBeNull();
      expect(pendingContainer.querySelector('svg')).not.toBeNull();
    }
  });

  it('handles Recipe Details image states: loading -> loaded (expanded AI disclosure), missing (coming soon), and load error (plain fallback)', () => {
    // State 1: Genuinely missing/pending illustration -> shows coming soon message, never AI disclosure
    const pendingAsset = getAllIllustrationAssets().find((a) => !a.available);
    expect(pendingAsset).toBeDefined();

    const { unmount: unmountMissing } = render(
      <RecipeIllustration
        assetId={pendingAsset!.assetId}
        placeholderKey="placeholder-indian"
        aspectRatio="4/3"
        disclosure="caption"
        showMissingIllustrationMessage
      />,
    );
    expect(screen.getByTestId('missing-illustration-message')).toHaveTextContent(
      MISSING_ILLUSTRATION_MESSAGE,
    );
    expect(screen.queryByTestId('ai-illustration-disclosure')).not.toBeInTheDocument();
    unmountMissing();

    // State 2 -> State 3: Valid illustration starts loading (no coming soon, no premature caption),
    // then shows expanded AI disclosure once loaded
    const { unmount: unmountLoaded } = render(
      <RecipeIllustration
        recipeId="cb-in-00065"
        placeholderKey="placeholder-indian"
        aspectRatio="4/3"
        label="Paneer gravy illustration"
        disclosure="caption"
        showMissingIllustrationMessage
      />,
    );
    const heroImg = screen.getByRole('img', { name: 'Paneer gravy illustration' });
    expect(screen.queryByTestId('missing-illustration-message')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ai-illustration-disclosure')).not.toBeInTheDocument();

    fireEvent.load(heroImg);
    const caption = screen.getByTestId('ai-illustration-disclosure');
    expect(caption).toHaveAttribute('data-disclosure-mode', 'caption');
    expect(caption).toHaveTextContent(
      `${RECIPE_DETAILS_AI_DISCLOSURE_PREFIX} ${RECIPE_DETAILS_AI_DISCLOSURE_BODY}`,
    );
    expect(screen.queryByTestId('missing-illustration-message')).not.toBeInTheDocument();
    unmountLoaded();

    // State 4: Existing illustration fails to load -> plain fallback, NO coming soon, NO AI disclosure
    const { container: errorContainer, unmount: unmountError } = render(
      <RecipeIllustration
        recipeId="cb-in-00396"
        placeholderKey="placeholder-indian"
        aspectRatio="4/3"
        label="Dal illustration"
        disclosure="caption"
        showMissingIllustrationMessage
      />,
    );
    const failingImg = screen.getByRole('img', { name: 'Dal illustration' });
    fireEvent.error(failingImg);
    expect(errorContainer.querySelector('img')).toBeNull();
    expect(errorContainer.querySelector('svg')).not.toBeNull();
    expect(screen.queryByTestId('missing-illustration-message')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ai-illustration-disclosure')).not.toBeInTheDocument();
    unmountError();

    // Card badge disclosure retains short "AI-generated illustration" wording untouched
    render(<RecipeIllustration assetId="food-001" disclosure="badge" aspectRatio="4/3" />);
    const badge = screen.getByTestId('ai-illustration-disclosure');
    expect(badge).toHaveAttribute('data-disclosure-mode', 'badge');
    expect(badge).toHaveTextContent(AI_ILLUSTRATION_DISCLOSURE_LABEL);
  });
});
