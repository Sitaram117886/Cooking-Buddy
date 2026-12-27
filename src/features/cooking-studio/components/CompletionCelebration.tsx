import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { hasCelebratedHistory, markCelebratedHistory } from './celebrationRegistry';

export interface CompletionCelebrationProps {
  /** Unique persisted historyId guaranteeing the celebration plays strictly once per completed session. */
  readonly historyId: string;
}

const CONFETTI_COLORS = [
  '#E07A5F', // terracotta
  '#F0B84B', // warm marigold gold
  '#4F772D', // sage green
  '#38BDF8', // bright sky blue
  '#F4A261', // warm saffron
  '#D946EF', // festive magenta
  '#10B981', // emerald
] as const;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  color: string;
  angle: number;
  angularVelocity: number;
  kind: 'confetti' | 'ribbon';
  waveOffset: number;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Lightweight zero-dependency Final Dish Celebration (Stage 7 UX Spec §8):
 * - Renders a colourful confetti & ribbon streamer burst on a non-blocking fixed <canvas>.
 * - Plays strictly ONCE per persisted `historyId` (enriching rating/notes never replays it).
 * - Never triggered on timer expiry; never interferes with IndexedDB persistence.
 * - Respects `prefers-reduced-motion: reduce` with a calm static festive badge.
 */
export function CompletionCelebration({ historyId }: CompletionCelebrationProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [reducedMotion] = useState<boolean>(() => prefersReducedMotion());
  const [shouldAnimate, setShouldAnimate] = useState<boolean>(
    () => !hasCelebratedHistory(historyId) && !prefersReducedMotion(),
  );

  useEffect(() => {
    if (!shouldAnimate) {
      return;
    }

    markCelebratedHistory(historyId);

    const canvas = canvasRef.current;
    if (!canvas || navigator.userAgent.includes('jsdom')) {
      return;
    }

    const ctx = canvas.getContext?.('2d');
    if (!ctx) {
      return;
    }

    const width = window.innerWidth || 1024;
    const height = window.innerHeight || 768;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.scale(dpr, dpr);

    // Deterministic-feel balanced dual-burst from left, center, and right upper zones
    const particles: Particle[] = [];
    const totalParticles = 96;
    for (let i = 0; i < totalParticles; i += 1) {
      const originBucket = i % 3;
      const originX =
        originBucket === 0 ? width * 0.2 : originBucket === 1 ? width * 0.5 : width * 0.8;
      const isRibbon = i % 3 === 0;
      const spreadAngle = -Math.PI / 2 + (Math.random() - 0.5) * 1.45;
      const speed = 5.5 + Math.random() * 7.5;
      particles.push({
        x: originX + (Math.random() - 0.5) * 60,
        y: height * 0.22 + (Math.random() - 0.5) * 30,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - 1.5,
        width: isRibbon ? 5 : 7 + Math.random() * 5,
        height: isRibbon ? 22 + Math.random() * 14 : 6 + Math.random() * 4,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]!,
        angle: Math.random() * Math.PI * 2,
        angularVelocity: (Math.random() - 0.5) * 0.18,
        kind: isRibbon ? 'ribbon' : 'confetti',
        waveOffset: Math.random() * Math.PI * 2,
      });
    }

    const durationMs = 3_200;
    const startMs = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const elapsed = now - startMs;
      if (elapsed >= durationMs) {
        ctx.clearRect(0, 0, width, height);
        setShouldAnimate(false);
        return;
      }

      const fadeProgress =
        elapsed > durationMs * 0.7 ? (elapsed - durationMs * 0.7) / (durationMs * 0.3) : 0;
      const alpha = Math.max(0, 1 - fadeProgress);

      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = alpha;

      for (const p of particles) {
        p.vy += 0.22; // gentle gravity
        p.vx *= 0.992;
        p.x += p.vx + Math.sin(elapsed * 0.006 + p.waveOffset) * 0.65;
        p.y += p.vy;
        p.angle += p.angularVelocity;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;

        if (p.kind === 'ribbon') {
          // Curved fluttering ribbon streamer
          ctx.beginPath();
          ctx.moveTo(-p.width / 2, -p.height / 2);
          ctx.quadraticCurveTo(p.width, 0, -p.width / 2, p.height / 2);
          ctx.lineTo(p.width / 2, p.height / 2);
          ctx.quadraticCurveTo(-p.width, 0, p.width / 2, -p.height / 2);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
        }
        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [historyId, shouldAnimate]);

  if (reducedMotion) {
    return (
      <div
        data-testid="completion-celebration-reduced"
        aria-hidden="true"
        className="mx-auto inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--cb-progress-gold-start)] bg-[var(--cb-cream-100)] px-3.5 py-1 text-xs font-semibold text-[var(--color-accent-primary-hover)] shadow-[var(--shadow-subtle)]"
      >
        <Sparkles className="h-3.5 w-3.5 text-[var(--cb-progress-gold-start)]" />
        <span>Dish Complete</span>
        <Sparkles className="h-3.5 w-3.5 text-[var(--cb-progress-gold-start)]" />
      </div>
    );
  }

  if (!shouldAnimate) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      data-testid="completion-celebration-canvas"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
}
