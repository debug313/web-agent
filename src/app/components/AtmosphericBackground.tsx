'use client';

/**
 * AtmosphericBackground
 * Subtle flowing horizontal streaks creating misty atmospheric effect
 * Pure CSS gradients with blur - no JavaScript needed
 */
export function AtmosphericBackground() {
  const streaks = [
    {
      top: '15%',
      delay: '0s',
      duration: '12s',
      width: '60%',
      color: 'rgba(139, 92, 246, 0.15)', // Purple
    },
    {
      top: '35%',
      delay: '2s',
      duration: '15s',
      width: '50%',
      color: 'rgba(99, 102, 241, 0.12)', // Indigo
    },
    {
      top: '55%',
      delay: '4s',
      duration: '18s',
      width: '70%',
      color: 'rgba(168, 85, 247, 0.1)', // Violet
    },
    {
      top: '75%',
      delay: '1s',
      duration: '14s',
      width: '55%',
      color: 'rgba(59, 130, 246, 0.08)', // Blue
    },
    {
      top: '25%',
      delay: '6s',
      duration: '20s',
      width: '65%',
      color: 'rgba(236, 72, 153, 0.1)', // Pink
    },
  ];

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 1 }}>
      {streaks.map((streak, index) => (
        <div
          key={index}
          className="absolute h-32 streak-flow"
          style={{
            top: streak.top,
            left: '-100%',
            width: streak.width,
            background: `linear-gradient(90deg, transparent 0%, ${streak.color} 50%, transparent 100%)`,
            filter: 'blur(40px)',
            animation: `streak-flow-right ${streak.duration} ease-in-out infinite ${streak.delay}`,
          }}
        />
      ))}

      {/* Vertical gradient overlay for depth */}
      <div
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.3) 50%, transparent 100%)',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}
