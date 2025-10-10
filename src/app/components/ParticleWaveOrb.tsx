'use client';
import { useEffect, useRef, useState } from 'react';
import { TransportEvent } from '@openai/agents/realtime';

type OrbState = 'idle' | 'listening' | 'speaking';

interface ParticleWaveOrbProps {
  events: TransportEvent[];
  isConnected: boolean;
}

interface Particle {
  x: number;
  y: number;
  baseY: number;
  alpha: number;
  size: number;
  speed: number;
  audioScale: number;
  hue: number;
}

/**
 * ParticleWaveOrb
 * Dense particle wave flowing horizontally through multi-layer concentric orb
 * Audio-reactive with frequency-based amplitude, speed, and color
 */
export function ParticleWaveOrb({ events, isConnected }: ParticleWaveOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const animationRef = useRef<number | undefined>(undefined);
  const timeRef = useRef(0);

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

  // Initialize particle system and audio
  useEffect(() => {
    if (!canvasRef.current || !isConnected) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
    if (!ctx) return;

    // Use 3x resolution for sharp rendering
    const scale = 3;
    const width = canvas.width;
    const height = canvas.height;
    const centerY = height / 2;

    // Enable smooth rendering
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Initialize 600 particles (scaled for smaller orb at 3x resolution)
    const particleCount = 600;
    particlesRef.current = Array.from({ length: particleCount }, () => ({
      x: Math.random() * width,
      y: centerY,
      baseY: centerY,
      alpha: Math.random() * 0.6 + 0.4,
      size: (Math.random() * 1.5 + 0.5) * scale,
      speed: (Math.random() * 0.4 + 0.2) * scale,
      audioScale: Math.random() * 0.5 + 0.5,
      hue: Math.random() * 60 + 260, // Purple-pink range
    }));

    let audioData = new Uint8Array(64);

    // Setup audio analysis
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ audio: true, video: false })
        .then((stream) => {
          audioContextRef.current = new AudioContext();
          analyserRef.current = audioContextRef.current.createAnalyser();
          analyserRef.current.fftSize = 128;
          sourceRef.current = audioContextRef.current.createMediaStreamSource(stream);
          sourceRef.current.connect(analyserRef.current);
          audioData = new Uint8Array(analyserRef.current.frequencyBinCount);
        })
        .catch((err) => {
          console.error('Error accessing microphone:', err);
        });
    }

    // Animation loop
    const animate = () => {
      timeRef.current += 0.02;

      // Get audio frequency data
      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(audioData);
      }

      // Calculate audio levels
      const bass = audioData.slice(0, 10).reduce((a, b) => a + b, 0) / 10 / 255;
      const mid = audioData.slice(11, 50).reduce((a, b) => a + b, 0) / 40 / 255;
      const high = audioData.slice(51, 64).reduce((a, b) => a + b, 0) / 14 / 255;

      // Audio-reactive parameters (scaled for smaller orb at 3x resolution)
      let amplitude = 10 * scale;
      let frequency = 0.02;
      let particleColor = { h: 270, s: 70, l: 60 }; // Purple

      if (orbState === 'listening') {
        amplitude = (15 + bass * 20) * scale;
        frequency = 0.025;
        particleColor = { h: 200, s: 80, l: 60 }; // Cyan
      } else if (orbState === 'speaking') {
        amplitude = (18 + mid * 25) * scale;
        frequency = 0.03;
        particleColor = { h: 320, s: 75, l: 60 }; // Pink
      } else {
        amplitude = (8 + bass * 5) * scale;
        frequency = 0.015;
      }

      // Clear canvas with trail effect
      ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
      ctx.fillRect(0, 0, width, height);

      // Update and draw particles
      particlesRef.current.forEach((particle) => {
        // Update position
        particle.x += particle.speed * (1 + mid * 2);

        // Reset particle if it goes off screen
        if (particle.x > width) {
          particle.x = 0;
          particle.y = centerY;
        }

        // Calculate wave position
        const waveY =
          centerY +
          Math.sin(particle.x * frequency + timeRef.current) *
            amplitude *
            particle.audioScale;

        // Smooth interpolation to wave position
        particle.y += (waveY - particle.y) * 0.1;

        // Draw particle with glow (scaled for high-res canvas)
        const glowIntensity = (10 + high * 20) * scale;
        ctx.shadowBlur = glowIntensity;
        ctx.shadowColor = `hsla(${particleColor.h}, ${particleColor.s}%, ${particleColor.l}%, ${particle.alpha})`;
        ctx.fillStyle = `hsla(${particleColor.h}, ${particleColor.s}%, ${particleColor.l}%, ${particle.alpha})`;

        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
      });

      animationRef.current = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      if (sourceRef.current) {
        sourceRef.current.disconnect();
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, [isConnected, orbState]);

  // Get colors for concentric rings based on state
  const getRingColors = () => {
    switch (orbState) {
      case 'listening':
        return {
          outer: 'rgba(59, 130, 246, 0.3)',   // Blue
          mid: 'rgba(37, 99, 235, 0.4)',
          inner: 'rgba(96, 165, 250, 0.5)',
          core: 'rgba(147, 197, 253, 0.6)',
        };
      case 'speaking':
        return {
          outer: 'rgba(236, 72, 153, 0.3)',   // Pink
          mid: 'rgba(168, 85, 247, 0.4)',     // Purple
          inner: 'rgba(219, 39, 119, 0.5)',
          core: 'rgba(244, 114, 182, 0.6)',
        };
      default:
        return {
          outer: 'rgba(139, 92, 246, 0.2)',   // Purple
          mid: 'rgba(99, 102, 241, 0.3)',
          inner: 'rgba(168, 85, 247, 0.4)',
          core: 'rgba(192, 132, 252, 0.5)',
        };
    }
  };

  const colors = getRingColors();
  const sizeClass = 'w-24 h-24'; // 96px orb

  return (
    <div className="relative flex items-center justify-center">
      <div className={`relative ${sizeClass}`}>
        {/* Outer glow - most diffuse */}
        <div
          className={`absolute -inset-8 rounded-full transition-all duration-500 ${
            orbState === 'idle'
              ? 'orb-breathe'
              : orbState === 'listening'
              ? 'orb-pulse-fast'
              : 'orb-pulse-medium'
          }`}
          style={{
            background: `radial-gradient(circle, ${colors.outer}, transparent 70%)`,
            filter: 'blur(40px)',
          }}
        />

        {/* Mid glow */}
        <div
          className={`absolute -inset-4 rounded-full transition-all duration-500 ${
            orbState === 'idle'
              ? 'orb-breathe'
              : orbState === 'listening'
              ? 'orb-pulse-fast'
              : 'orb-pulse-medium'
          }`}
          style={{
            background: `radial-gradient(circle, ${colors.mid}, transparent 65%)`,
            filter: 'blur(20px)',
          }}
        />

        {/* Inner ring */}
        <div
          className={`absolute -inset-2 rounded-full transition-all duration-500 ${
            orbState === 'idle'
              ? 'orb-breathe'
              : orbState === 'listening'
              ? 'orb-pulse-fast'
              : 'orb-pulse-medium'
          }`}
          style={{
            background: `radial-gradient(circle, ${colors.inner}, transparent 60%)`,
            filter: 'blur(10px)',
          }}
        />

        {/* Core ring */}
        <div
          className="absolute inset-0 rounded-full transition-all duration-500"
          style={{
            background: `radial-gradient(circle, ${colors.core}, transparent 50%)`,
            filter: 'blur(5px)',
          }}
        />

        {/* Canvas for particle wave - render at 3x resolution for sharp edges */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 rounded-full"
          width="288"
          height="288"
          style={{
            mixBlendMode: 'screen',
            width: '96px',
            height: '96px',
          }}
        />
      </div>
    </div>
  );
}
