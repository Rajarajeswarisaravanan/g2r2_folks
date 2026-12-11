import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { MaterialIcon } from './SharedUI';

export default function LoginTransition() {
  const { loginSplash, finishLoginTransition } = useApp();
  const videoRef = useRef(null);
  const trackRef = useRef(null);
  const progressBarRef = useRef(null);
  const [duration, setDuration] = useState(5.5);

  useEffect(() => {
    if (!loginSplash) return undefined;
    const vid = videoRef.current;
    let rafId = 0;

    if (vid) {
      vid.currentTime = 0;
      vid.play().catch(() => {});
    }

    const syncFrame = () => {
      if (vid && vid.duration && Number.isFinite(vid.duration) && vid.duration > 0) {
        const ratio = Math.min(1, Math.max(0, vid.currentTime / vid.duration));
        if (trackRef.current) {
          trackRef.current.style.transform = `translate3d(calc(${ratio} * (100vw - 100%)), 0, 0)`;
        }
        if (progressBarRef.current) {
          progressBarRef.current.style.width = `${ratio * 100}%`;
        }
      }
      rafId = window.requestAnimationFrame(syncFrame);
    };

    rafId = window.requestAnimationFrame(syncFrame);
    const fallback = window.setTimeout(() => {
      finishLoginTransition();
    }, Math.max(7500, (duration + 2) * 1000));

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(fallback);
    };
  }, [loginSplash, duration]);

  if (!loginSplash) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-white flex flex-col items-center justify-between py-6 sm:py-10 overflow-hidden animate-surface-enter"
      role="status"
      aria-live="polite"
    >
      <div className="w-full max-w-5xl px-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-primary text-brand-sky flex items-center justify-center">
            <MaterialIcon name="track_changes" className="text-[20px]" />
          </span>
          <span className="font-display font-bold text-base text-primary">
            g2r2 folks
          </span>
        </div>

        <button
          type="button"
          onClick={finishLoginTransition}
          className="px-3.5 py-1.5 rounded-full border border-outline-variant text-xs font-semibold text-on-surface-variant hover:text-primary hover:border-primary/40 transition"
        >
          Skip →
        </button>
      </div>

      {/* Full viewport width runway so the robot enters from true left edge and exits true right edge */}
      <div className="w-screen flex-1 flex items-center overflow-hidden">
        <div
          ref={trackRef}
          className="will-change-transform flex items-center justify-center"
          style={{
            width: 'min(68vw, 46vh)',
            height: 'min(68vw, 46vh)',
            transform: 'translate3d(0, 0, 0)',
          }}
        >
          <video
            ref={videoRef}
            src="/robo.mp4"
            autoPlay
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (d && Number.isFinite(d)) setDuration(d);
            }}
            onEnded={finishLoginTransition}
            onError={finishLoginTransition}
            className="w-full h-full object-contain mix-blend-multiply pointer-events-none select-none"
          />
        </div>
      </div>

      <div className="w-full max-w-md px-6 space-y-2.5 text-center">
        <p className="text-sm font-semibold text-primary">
          {loginSplash.subtitle || 'Preparing your workspace...'}
        </p>
        <div className="h-1.5 w-full rounded-full bg-surface-container-low overflow-hidden">
          <div
            ref={progressBarRef}
            className="h-full bg-gradient-to-r from-brand-orange via-brand-sky to-primary transition-none"
            style={{ width: '0%' }}
          />
        </div>
      </div>
    </div>
  );
}
