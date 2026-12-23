import React, { useEffect, useRef, useState } from 'react';
import {
  ThumbnailSpec,
  getCachedThumbnail,
  requestThumbnail,
} from '../visuals/thumbnailRenderer';

interface LazyThumbnailProps {
  spec: ThumbnailSpec;
  alt: string;
  className?: string;
  eager?: boolean;
  rootRef?: React.RefObject<HTMLElement | null>;
}

/**
 * Lazily renders a deterministic visual engine thumbnail via IntersectionObserver
 * so off-screen catalog cards never compete with live 60 FPS playback or export.
 */
export const LazyThumbnail: React.FC<LazyThumbnailProps> = ({
  spec,
  alt,
  className = '',
  eager = false,
  rootRef,
}) => {
  const holderRef = useRef<HTMLDivElement | null>(null);
  const [src, setSrc] = useState<string | null>(() => getCachedThumbnail(spec.cacheKey));
  const [visible, setVisible] = useState(eager);

  useEffect(() => {
    const cached = getCachedThumbnail(spec.cacheKey);
    setSrc(cached);
    if (eager) setVisible(true);
  }, [spec.cacheKey, eager]);

  useEffect(() => {
    if (eager || visible || src) return;
    const node = holderRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      {
        root: rootRef?.current ?? null,
        rootMargin: '160px',
      }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [eager, visible, src, rootRef]);

  useEffect(() => {
    if (!visible || src) return;
    return requestThumbnail(spec, (url) => setSrc(url));
  }, [visible, src, spec]);

  return (
    <div
      ref={holderRef}
      className={`relative overflow-hidden bg-[#000000] aspect-video ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover block"
        />
      ) : (
        <div
          aria-hidden="true"
          className="w-full h-full flex items-center justify-center border border-white/15 bg-[#000000]"
        >
          <span className="font-mono text-[10px] text-white/45 tracking-wider">...</span>
        </div>
      )}
    </div>
  );
};
