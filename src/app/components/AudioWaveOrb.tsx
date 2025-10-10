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

  // Initialize custom waveform visualization
  useEffect(() => {
    if (!canvasRef.current || !isConnected) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;

    // Get user media for audio visualization
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ audio: true, video: false })
        .then((stream) => {
          // Create audio context and analyser
          audioContextRef.current = new AudioContext();
          analyserRef.current = audioContextRef.current.createAnalyser();
          analyserRef.current.fftSize = 128; // Small for circular visualization
          sourceRef.current = audioContextRef.current.createMediaStreamSource(stream);

          sourceRef.current.connect(analyserRef.current);

          const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
          const centerX = canvas.width / 2;
          const centerY = canvas.height / 2;
          const radius = 35;

          // Draw circular waveform
          const draw = () => {
            if (!analyserRef.current) return;

            analyserRef.current.getByteFrequencyData(dataArray);

            // Clear canvas
            ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Draw circular bars
            const barCount = dataArray.length;
            for (let i = 0; i < barCount; i++) {
              const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2; // Start from top
              const barHeight = (dataArray[i] / 255) * 30; // Scale bar height

              const x1 = centerX + Math.cos(angle) * radius;
              const y1 = centerY + Math.sin(angle) * radius;
              const x2 = centerX + Math.cos(angle) * (radius + barHeight);
              const y2 = centerY + Math.sin(angle) * (radius + barHeight);

              // Color based on orb state
              let gradient;
              if (orbState === 'listening') {
                gradient = ctx.createLinearGradient(x1, y1, x2, y2);
                gradient.addColorStop(0, 'rgba(59, 130, 246, 0.8)'); // Blue
                gradient.addColorStop(1, 'rgba(37, 99, 235, 1)');
              } else if (orbState === 'speaking') {
                gradient = ctx.createLinearGradient(x1, y1, x2, y2);
                gradient.addColorStop(0, 'rgba(236, 72, 153, 0.8)'); // Pink
                gradient.addColorStop(1, 'rgba(168, 85, 247, 1)'); // Purple
              } else {
                gradient = ctx.createLinearGradient(x1, y1, x2, y2);
                gradient.addColorStop(0, 'rgba(139, 92, 246, 0.6)');
                gradient.addColorStop(1, 'rgba(99, 102, 241, 1)');
              }

              ctx.strokeStyle = gradient;
              ctx.lineWidth = 2;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
            }

            animationId = requestAnimationFrame(draw);
          };

          draw();
        })
        .catch((err) => {
          console.error('Error accessing microphone:', err);
        });
    }

    return () => {
      // Cleanup
      if (animationId) {
        cancelAnimationFrame(animationId);
      }
      if (sourceRef.current) {
        sourceRef.current.disconnect();
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, [isConnected, orbState]);

  const sizeClass = 'w-32 h-32'; // 128px - medium size orb

  // Different colors for different states
  const getOrbColors = () => {
    switch (orbState) {
      case 'listening':
        return {
          glow: 'radial-gradient(circle, rgba(59, 130, 246, 0.6), rgba(37, 99, 235, 0.4), transparent 70%)', // Blue
          ring: 'linear-gradient(135deg, rgba(59, 130, 246, 0.6), rgba(37, 99, 235, 0.5))',
          ringGlow: '0 0 60px rgba(59, 130, 246, 0.8), inset 0 0 30px rgba(59, 130, 246, 0.4)',
        };
      case 'speaking':
        return {
          glow: 'radial-gradient(circle, rgba(236, 72, 153, 0.6), rgba(168, 85, 247, 0.4), transparent 70%)', // Pink/Purple
          ring: 'linear-gradient(135deg, rgba(236, 72, 153, 0.6), rgba(168, 85, 247, 0.5))',
          ringGlow: '0 0 60px rgba(236, 72, 153, 0.8), inset 0 0 30px rgba(236, 72, 153, 0.4)',
        };
      default:
        return {
          glow: 'radial-gradient(circle, rgba(139, 92, 246, 0.3), rgba(99, 102, 241, 0.2), transparent 70%)', // Purple
          ring: 'linear-gradient(135deg, rgba(139, 92, 246, 0.4), rgba(99, 102, 241, 0.3))',
          ringGlow: '0 0 40px rgba(139, 92, 246, 0.5), inset 0 0 20px rgba(139, 92, 246, 0.3)',
        };
    }
  };

  const colors = getOrbColors();

  return (
    <div className="relative flex items-center justify-center">
      <div className={`relative ${sizeClass}`}>
        {/* Outer glow ring */}
        <div
          className={`absolute -inset-4 rounded-full transition-all duration-300 ${
            orbState === 'idle'
              ? 'orb-glow-idle'
              : orbState === 'listening'
              ? 'orb-glow-listening'
              : 'orb-glow-speaking'
          }`}
          style={{
            background: colors.glow,
            filter: 'blur(24px)',
          }}
        />

        {/* Main orb ring with animation */}
        <div
          className={`absolute inset-0 rounded-full transition-all duration-300 ${
            orbState === 'listening'
              ? 'orb-bounce-listening'
              : orbState === 'speaking'
              ? 'orb-pulse-speaking'
              : 'orb-breathe'
          }`}
          style={{
            background: colors.ring,
            boxShadow: colors.ringGlow,
          }}
        />

        {/* Canvas for Wave.js visualization */}
        <canvas
          ref={canvasRef}
          id="waveorb"
          className="absolute inset-2 rounded-full"
          width="112"
          height="112"
          style={{
            background: 'radial-gradient(circle, rgba(0, 0, 0, 0.9), rgba(0, 0, 0, 0.7))',
          }}
        />
      </div>
    </div>
  );
}
