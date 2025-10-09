'use client';
import { useEffect, useRef } from 'react';

/**
 * BackgroundParticles
 * Renders subtle glowing particle streaks in the background using Sparticles
 * Creates a modern, futuristic atmosphere
 */
export function BackgroundParticles() {
  const containerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const instanceRef = useRef<any>(null);

  useEffect(() => {
    // Only run on client side
    if (typeof window === 'undefined' || !containerRef.current) return;

    // Dynamically import Sparticles (client-side only)
    // @ts-expect-error - Sparticles doesn't have TypeScript definitions
    import('sparticles').then((module) => {
      const Sparticles = module.default;

      // Create particle instance with configuration
      instanceRef.current = new Sparticles(containerRef.current, {
        // Particle count - keep low for performance
        count: 50,

        // Speed and direction
        speed: 0.3,
        minSpeed: 0.1,
        maxSpeed: 0.5,
        drift: 0.5,
        direction: 45, // Diagonal flow

        // Particle size
        minSize: 1,
        maxSize: 3,

        // Opacity
        minAlpha: 0.1,
        maxAlpha: 0.3,

        // Colors - purple, blue, pink gradient
        color: ['#8B5CF6', '#6366F1', '#A855F7', '#EC4899'],

        // Glow effect
        glow: 10,
        glowSpeed: 0.3,

        // Shape
        shape: 'circle',

        // Parallax (depth effect)
        parallax: 0.5,

        // Connection lines between particles
        connectParticles: true,
        connections: {
          distance: 150,
          lineWidth: 0.5,
          opacity: 0.15,
          color: ['#8B5CF6', '#6366F1'],
        },

        // Responsiveness
        responsive: true,

        // Composition mode for glow
        composition: 'lighter',
      });
    });

    return () => {
      // Cleanup on unmount
      if (instanceRef.current && instanceRef.current.destroy) {
        instanceRef.current.destroy();
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 pointer-events-none"
      style={{
        zIndex: 0,
        background: 'linear-gradient(180deg, #000000 0%, #0a0a0a 100%)',
      }}
    />
  );
}
