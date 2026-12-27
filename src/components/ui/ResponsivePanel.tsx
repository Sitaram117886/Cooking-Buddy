import type { ReactNode } from 'react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { BottomSheet } from './BottomSheet';
import { SidePanel, type SidePanelProps } from './SidePanel';

export interface ResponsivePanelProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  side?: SidePanelProps['side'];
  width?: SidePanelProps['width'];
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
  footer?: ReactNode;
  children: ReactNode;
  /** Optional explicit override for testing or specialized views. */
  forceVariant?: 'side-panel' | 'bottom-sheet';
  className?: string;
}

/**
 * Responsive drawer container (Blueprint §4.1, §8.4):
 * Renders SidePanel at >=640px and BottomSheet below 640px.
 */
export function ResponsivePanel({
  forceVariant,
  side = 'right',
  width = 'md',
  ...props
}: ResponsivePanelProps) {
  const isTabletOrLarger = useMediaQuery('(min-width: 640px)', true);
  const useSidePanel =
    forceVariant === 'side-panel' || (forceVariant === undefined && isTabletOrLarger);

  if (useSidePanel) {
    return <SidePanel side={side} width={width} {...props} />;
  }

  return <BottomSheet {...props} />;
}
