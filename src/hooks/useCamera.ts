import { useRef, useCallback, useState } from 'react';

interface UseCameraReturn {
  start: (constraints?: MediaStreamConstraints) => Promise<HTMLVideoElement>;
  stop: () => void;
  setMirror: (flag: boolean) => void;
  videoRef: React.RefObject<HTMLVideoElement>;
}

export const useCamera = (): UseCameraReturn => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [mirror, setMirror] = useState<boolean>(false);

  const start = useCallback(async (constraints?: MediaStreamConstraints): Promise<HTMLVideoElement> => {
    if (!videoRef.current) {
      throw new Error('Video element not found');
    }

    // Останавливаем предыдущий поток, если есть
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
    }

    // Настройки по умолчанию
    const defaultConstraints: MediaStreamConstraints = {
      video: {
        facingMode: 'user',
        width: { ideal: 480 },
        height: { ideal: 360 }
      },
      audio: false
    };

    // Объединяем пользовательские ограничения с настройками по умолчанию
    const finalConstraints = constraints ? {
      ...defaultConstraints,
      ...constraints,
      video: constraints.video ? {
        ...defaultConstraints.video,
        ...constraints.video
      } : defaultConstraints.video
    } : defaultConstraints;

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia(finalConstraints);
      setStream(mediaStream);

      const video = videoRef.current;
      video.srcObject = mediaStream;
      video.autoplay = true;
      video.playsInline = true;
      video.muted = true;

      // Применяем зеркалирование, если включено
      if (mirror) {
        video.style.transform = 'scaleX(-1)';
      } else {
        video.style.transform = '';
      }

      return video;
    } catch (error) {
      throw new Error(`Failed to start camera: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }, [stream, mirror]);

  const stop = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, [stream]);

  const setMirrorFlag = useCallback((flag: boolean) => {
    setMirror(flag);
    
    if (videoRef.current) {
      if (flag) {
        videoRef.current.style.transform = 'scaleX(-1)';
      } else {
        videoRef.current.style.transform = '';
      }
    }
  }, []);

  return {
    start,
    stop,
    setMirror: setMirrorFlag,
    videoRef
  };
};
