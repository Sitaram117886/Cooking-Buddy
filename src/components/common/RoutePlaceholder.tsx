import type { ReactNode } from 'react';
import { Badge, Container, Surface } from '@/components/ui';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

export interface RoutePlaceholderProps {
  title: string;
  description: string;
  stageLabel: string;
  tone?: 'neutral' | 'terracotta' | 'green' | 'warning';
  children?: ReactNode;
}

export function RoutePlaceholder({
  title,
  description,
  stageLabel,
  tone = 'terracotta',
  children,
}: RoutePlaceholderProps) {
  useDocumentTitle(title);

  return (
    <Container className="py-8 sm:py-12">
      <Surface variant="card" padding="lg" radius="xl" className="space-y-4">
        <Badge tone={tone}>{stageLabel}</Badge>
        <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
        <p className="max-w-2xl text-base text-[var(--color-text-secondary)]">{description}</p>
        {children}
      </Surface>
    </Container>
  );
}
