import { createBrowserRouter, type RouteObject } from 'react-router';
import { RootLayout } from '@/app/layouts/RootLayout';
import { NotFoundPage } from '@/app/router/NotFoundPage';
import { RouteErrorFallback } from '@/app/router/RouteErrorFallback';
import { LoadingFallback } from '@/components/common';
import { ROUTES } from '@/constants/routes';

export const appRoutes: RouteObject[] = [
  {
    path: ROUTES.EXPLORE,
    Component: RootLayout,
    ErrorBoundary: RouteErrorFallback,
    HydrateFallback: LoadingFallback,
    children: [
      {
        index: true,
        lazy: () =>
          import('@/features/explore/ExplorePage').then((m) => ({ Component: m.ExplorePage })),
      },
      {
        path: 'search',
        lazy: () =>
          import('@/features/search/SearchPage').then((m) => ({ Component: m.SearchPage })),
      },
      {
        path: 'what-can-i-cook',
        lazy: () =>
          import('@/features/what-can-i-cook/WhatCanICookPage').then((m) => ({
            Component: m.WhatCanICookPage,
          })),
      },
      {
        path: 'recipes/:recipeId',
        lazy: () =>
          import('@/features/recipe-details/RecipeDetailsPage').then((m) => ({
            Component: m.RecipeDetailsPage,
          })),
      },
      {
        path: 'recipes/:recipeId/cook',
        lazy: () =>
          import('@/features/cooking-studio/CookingStudioPage').then((m) => ({
            Component: m.CookingStudioPage,
          })),
      },
      {
        path: 'meal-planner',
        lazy: () =>
          import('@/features/meal-planner/MealPlannerPage').then((m) => ({
            Component: m.MealPlannerPage,
          })),
      },
      {
        path: 'cookbook',
        lazy: () =>
          import('@/features/cookbook/CookbookPage').then((m) => ({ Component: m.CookbookPage })),
      },
      {
        path: 'cookbook/collections/:collectionId',
        lazy: () =>
          import('@/features/cookbook/CollectionDetailPage').then((m) => ({
            Component: m.CollectionDetailPage,
          })),
      },
      {
        path: 'cookbook/my-recipes/new',
        lazy: () =>
          import('@/features/cookbook/MyRecipeEditorPage').then((m) => ({
            Component: m.MyRecipeEditorPage,
          })),
      },
      {
        path: 'cookbook/my-recipes/:recipeId',
        lazy: () =>
          import('@/features/cookbook/MyRecipeDetailPage').then((m) => ({
            Component: m.MyRecipeDetailPage,
          })),
      },
      {
        path: 'cookbook/my-recipes/:recipeId/edit',
        lazy: () =>
          import('@/features/cookbook/MyRecipeEditorPage').then((m) => ({
            Component: m.MyRecipeEditorPage,
          })),
      },
      {
        path: 'shopping-list',
        lazy: () =>
          import('@/features/shopping-list/ShoppingListPage').then((m) => ({
            Component: m.ShoppingListPage,
          })),
      },
      {
        path: 'shopping-list/:listId',
        lazy: () =>
          import('@/features/shopping-list/ShoppingListDetailPage').then((m) => ({
            Component: m.ShoppingListDetailPage,
          })),
      },
      {
        path: 'settings',
        lazy: () =>
          import('@/features/settings/SettingsPage').then((m) => ({ Component: m.SettingsPage })),
      },
      {
        path: 'settings/preferences',
        lazy: () =>
          import('@/features/settings/SettingsSubpages').then((m) => ({
            Component: m.CookingPreferencesPage,
          })),
      },
      {
        path: 'settings/allergies',
        lazy: () =>
          import('@/features/settings/SettingsSubpages').then((m) => ({
            Component: m.AllergiesSettingsPage,
          })),
      },
      {
        path: 'settings/notifications',
        lazy: () =>
          import('@/features/settings/SettingsSubpages').then((m) => ({
            Component: m.NotificationsSettingsPage,
          })),
      },
      {
        path: 'settings/data',
        lazy: () =>
          import('@/features/settings/SettingsSubpages').then((m) => ({
            Component: m.DataManagementPage,
          })),
      },
      {
        path: 'settings/about',
        lazy: () =>
          import('@/features/settings/SettingsSubpages').then((m) => ({
            Component: m.AboutAppPage,
          })),
      },
      { path: '*', Component: NotFoundPage },
    ],
  },
];

export const router = createBrowserRouter(appRoutes);
