import { useRef, useCallback, useState } from 'react';

export interface UseCameraSimpleReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isActive: boolean;
  start: (constraints?: MediaStreamConstraints) => Promise<HTMLVideoElement>;
  stop: () => void;
  setMirror: (flag: boolean) => void;
  mirror: boolean;
}

export function useCameraSimple(): UseCameraSimpleReturn {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isActive, setIsActive] = useState(false);
  const [mirror, setMirrorState] = useState(true);
  const streamRef = useRef<MediaStream | null>(null);

  const start = useCallback(async (constraints: MediaStreamConstraints = {}): Promise<HTMLVideoElement> => {
    if (!videoRef.current) {
      throw new Error('Video element not found');
    }

    const defaultConstraints: MediaStreamConstraints = {
      video: {
        facingMode: 'user',
        width: { ideal: 640 },
        height: { ideal: 480 }
      },
      audio: false,
      ...constraints
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia(defaultConstraints);
      streamRef.current = stream;
      
      videoRef.current.srcObject = stream;
      videoRef.current.autoplay = true;
      videoRef.current.playsInline = true;
      videoRef.current.muted = true;
      
      await new Promise((resolve, reject) => {
        if (!videoRef.current) {
          reject(new Error('Video element not found'));
          return;
        }
        
        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play().then(resolve).catch(reject);
        };
        videoRef.current.onerror = reject;
      });
      
      setIsActive(true);
      return videoRef.current;
    } catch (error) {
      console.error('Error starting camera:', error);
      throw error;
    }
  }, []);

  const stop = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    
    setIsActive(false);
  }, []);

  const setMirror = useCallback((flag: boolean) => {
    setMirrorState(flag);
    if (videoRef.current) {
      videoRef.current.style.transform = flag ? 'scaleX(-1)' : 'none';
    }
  }, []);

  return {
    videoRef,
    isActive,
    start,
    stop,
    setMirror,
    mirror
  };
}