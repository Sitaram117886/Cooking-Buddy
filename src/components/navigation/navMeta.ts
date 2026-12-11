import {
  BookOpen,
  CalendarDays,
  ChefHat,
  Compass,
  ShoppingBag,
  type LucideIcon,
} from 'lucide-react';
import type { PrimaryNavDestination } from '@/constants/routes';

export interface NavItemMetadata {
  readonly icon: LucideIcon;
  readonly mobileLabel: string;
}

export const PRIMARY_NAV_META: Record<PrimaryNavDestination['id'], NavItemMetadata> = {
  explore: { icon: Compass, mobileLabel: 'Explore' },
  'what-can-i-cook': { icon: ChefHat, mobileLabel: 'Cook' },
  'meal-planner': { icon: CalendarDays, mobileLabel: 'Planner' },
  cookbook: { icon: BookOpen, mobileLabel: 'Cookbook' },
  'shopping-list': { icon: ShoppingBag, mobileLabel: 'List' },
};
