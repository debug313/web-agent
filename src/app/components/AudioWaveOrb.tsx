'use client';
import { useEffect, useRef, useState } from 'react';
import { TransportEvent } from '@openai/agents/realtime';

type OrbState = 'idle' | 'listening' | 'speaking';

interface AudioWaveOrbProps {
  events: TransportEvent[];
  isConnected: boolean;
}

/**
 * AudioWaveOrb
 * Modern circular audio visualization orb using Wave.js
 * Displays real-time waveform animation based on voice activity
 */
export function AudioWaveOrb({ events, isConnected }: AudioWaveOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const waveRef = useRef<any>(null);
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  // Track state based on events
  useEffect(() => {
    if (events.length === 0) return;

    const latestEvent = events[events.length - 1];

    if (latestEvent.type === 'input_audio_buffer.speech_started') {
      setOrbState('listening');
    } else if (latestEvent.type === 'input_audio_buffer.speech_stopped') {
      setOrbState('idle');
    } else if (
      latestEvent.type === 'response.audio.delta' ||
      latestEvent.type === 'response.audio_transcript.delta' ||
      latestEvent.type === 'response.output_item.added'
    ) {
      setOrbState('speaking');
    } else if (
      latestEvent.type === 'response.done' ||
      latestEvent.type === 'response.audio.done'
    ) {
      setOrbState('idle');
    }
  }, [events]);

  // Initialize Wave.js visualization
  useEffect(() => {
    if (!canvasRef.current || !isConnected) return;

    // Dynamically import Wave.js (client-side only)
    import('@foobar404/wave').then(({ Wave }) => {
      if (!canvasRef.current) return;

      // Get user media for audio visualization
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices
          .getUserMedia({ audio: true, video: false })
          .then((stream) => {
            // Create audio context and analyser
            audioContextRef.current = new AudioContext();
            analyserRef.current = audioContextRef.current.createAnalyser();
            sourceRef.current = audioContextRef.current.createMediaStreamSource(stream);

            sourceRef.current.connect(analyserRef.current);

            // Create audio element for Wave.js
            const audioElement = document.createElement('audio');
            audioElement.srcObject = stream;
            audioElement.id = 'waveorb-audio';

            // Create Wave instance and add visualization
            if (canvasRef.current) {
              waveRef.current = new Wave(audioElement, canvasRef.current);

              // Add circular ring visualization
              waveRef.current.addAnimation(
                new waveRef.current.animations.Rings({
                  fillColor: { gradient: ['#8B5CF6', '#6366F1', '#A855F7'], rotate: 90 },
                  lineColor: { gradient: ['#8B5CF6', '#6366F1'], rotate: 45 },
                  lineWidth: 3,
                  diameter: 0.8,
                  particles: 100,
                })
              );
            }
          })
          .catch((err) => {
            console.error('Error accessing microphone:', err);
          });
      }
    });

    return () => {
      // Cleanup
      if (sourceRef.current) {
        sourceRef.current.disconnect();
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, [isConnected]);

  const sizeClass = 'w-64 h-64'; // 256px - about 5x bigger than old orb (48px)

  return (
    <div className="relative flex items-center justify-center">
      <div className={`relative ${sizeClass}`}>
        {/* Outer glow ring */}
        <div
          className={`absolute inset-0 rounded-full transition-all duration-500 ${
            orbState === 'idle'
              ? 'orb-glow-idle'
              : orbState === 'listening'
              ? 'orb-glow-listening'
              : 'orb-glow-speaking'
          }`}
          style={{
            background:
              'radial-gradient(circle, rgba(139, 92, 246, 0.3), rgba(99, 102, 241, 0.2), transparent 70%)',
            filter: 'blur(20px)',
          }}
        />

        {/* Orange/gold outer ring */}
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background:
              'linear-gradient(135deg, rgba(251, 191, 36, 0.4), rgba(245, 158, 11, 0.3))',
            boxShadow: '0 0 40px rgba(251, 191, 36, 0.3), inset 0 0 40px rgba(251, 191, 36, 0.2)',
          }}
        />

        {/* Canvas for Wave.js visualization */}
        <canvas
          ref={canvasRef}
          id="waveorb"
          className="absolute inset-4 rounded-full"
          width="224"
          height="224"
          style={{
            background: 'radial-gradient(circle, rgba(0, 0, 0, 0.8), rgba(0, 0, 0, 0.6))',
          }}
        />

        {/* Idle state - show pulsing gradient when no audio */}
        {orbState === 'idle' && !isConnected && (
          <div
            className="absolute inset-6 rounded-full orb-breathe"
            style={{
              background: 'linear-gradient(135deg, #6366F1 0%, #8B5CF6 50%, #A855F7 100%)',
              boxShadow: '0 0 60px rgba(99, 102, 241, 0.6)',
            }}
          />
        )}
      </div>
    </div>
  );
}
