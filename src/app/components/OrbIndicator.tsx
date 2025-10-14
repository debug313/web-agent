// LEGACY: UNUSED - Replaced by ParticleWaveOrb in commit 19de805 (Oct 2024)
// This component is no longer imported or used in the application
// Kept for reference only - can be safely deleted

'use client';
import { TransportEvent } from '@openai/agents/realtime';

interface OrbIndicatorProps {
  events: TransportEvent[];
  inline?: boolean;
}

/**
 * LEGACY: OrbIndicator - NO LONGER USED
 * This component was replaced by ParticleWaveOrb
 * Kept for reference only
 */
export function OrbIndicator({ events, inline = false }: OrbIndicatorProps) {
  // This component is deprecated and should not be used
  throw new Error('OrbIndicator is deprecated. Use ParticleWaveOrb instead.');

  /* Original implementation commented out for reference:

  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [orbState, setOrbState] = useState<OrbState>('idle');

  useEffect(() => {
    if (events.length === 0) return;

    const latestEvent = events[events.length - 1];

    // User starts speaking - pulse animation
    if (latestEvent.type === 'input_audio_buffer.speech_started') {
      setOrbState('listening');
    }
    // User stops speaking - back to idle
    else if (latestEvent.type === 'input_audio_buffer.speech_stopped') {
      setOrbState('idle');
    }
    // AI starts speaking - swirl animation
    else if (latestEvent.type === 'response.audio.delta' ||
             latestEvent.type === 'response.audio_transcript.delta' ||
             latestEvent.type === 'response.output_item.added') {
      setOrbState('speaking');
    }
    // AI done speaking - back to idle
    else if (latestEvent.type === 'response.done' ||
             latestEvent.type === 'response.audio.done') {
      setOrbState('idle');
    }
  }, [events]);

  const containerClass = inline ? 'relative' : 'fixed top-20 right-6 z-30';
  const sizeClass = inline ? 'w-8 h-8' : 'w-12 h-12';
  const glowBlur = inline ? 'blur(4px)' : 'blur(8px)';
  const innerInset = inline ? 'inset-1' : 'inset-2';

  return (
    <div className={containerClass}>
      <div className={`relative ${sizeClass}`}>
        {/* Outer glow */}
        <div
          className={`absolute inset-0 rounded-full transition-all duration-500 ${
            orbState === 'idle' ? 'orb-glow-idle' :
            orbState === 'listening' ? 'orb-glow-listening' :
            'orb-glow-speaking'
          }`}
          style={{
            background: 'radial-gradient(circle, rgba(99, 102, 241, 0.4), transparent 70%)',
            filter: glowBlur,
          }}
        />

        {/* Main orb */}
        <div
          className={`absolute ${innerInset} rounded-full ${
            orbState === 'listening' ? 'orb-pulse' :
            orbState === 'speaking' ? 'orb-swirl' :
            'orb-breathe'
          }`}
          style={{
            background: 'linear-gradient(135deg, #6366F1 0%, #8B5CF6 100%)',
            boxShadow: '0 0 20px rgba(99, 102, 241, 0.6)',
          }}
        >
          {/* Inner swirl effect */}
          {orbState === 'speaking' && (
            <div
              className="absolute inset-0 rounded-full orb-swirl-inner"
              style={{
                background: 'conic-gradient(from 0deg, rgba(139, 92, 246, 0.8), rgba(99, 102, 241, 0.4), rgba(139, 92, 246, 0.8))',
                filter: 'blur(4px)',
              }}
            />
          )}
        </div>
      </div>
    </div>
  );

  End of original implementation */
}
