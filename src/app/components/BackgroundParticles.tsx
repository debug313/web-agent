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
        // Particle count - increase for visibility
        count: 100,

        // Speed and direction
        speed: 0.5,
        minSpeed: 0.2,
        maxSpeed: 0.8,
        drift: 1,
        direction: 45, // Diagonal flow

        // Particle size - make them more visible
        minSize: 2,
        maxSize: 5,

        // Opacity - increase for visibility
        minAlpha: 0.3,
        maxAlpha: 0.7,

        // Colors - purple, blue, pink gradient
        color: ['#8B5CF6', '#6366F1', '#A855F7', '#EC4899'],

        // Glow effect - increase
        glow: 20,
        glowSpeed: 0.5,

        // Shape
        shape: 'circle',

        // Parallax (depth effect)
        parallax: 1,

        // Connection lines between particles
        connectParticles: true,
        connections: {
          distance: 200,
          lineWidth: 1,
          opacity: 0.3,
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
        zIndex: 1,
      }}
    />
  );
}
