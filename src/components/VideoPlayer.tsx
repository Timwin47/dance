import React, { useState, useRef, useEffect } from 'react';

interface VideoPlayerProps {
  onVideoLoaded?: (video: HTMLVideoElement) => void;
  onVideoError?: (error: string) => void;
  // Рендер-слот для наложения оверлея прямо поверх реального video элемента
  renderOverlay?: (video: HTMLVideoElement | null) => React.ReactNode;
  // Событие начала воспроизведения
  onPlay?: (video: HTMLVideoElement) => void;
  onPause?: (video: HTMLVideoElement) => void;
  onEnded?: (video: HTMLVideoElement) => void;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({ onVideoLoaded, onVideoError, renderOverlay, onPlay, onPause, onEnded }) => {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Обработка загрузки видео
  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Проверяем тип файла
    if (!file.type.startsWith('video/')) {
      setError('Пожалуйста, выберите видео файл');
      return;
    }

    // Проверяем размер файла (максимум 100MB)
    if (file.size > 100 * 1024 * 1024) {
      setError('Размер файла не должен превышать 100MB');
      return;
    }

    setVideoFile(file);
    setError(null);
    setIsLoading(true);

    // Создаем URL для видео
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
  };

  // Храним последние коллбеки в ref, чтобы не перезапускать эффект загрузки
  const onLoadedRef = useRef(onVideoLoaded);
  const onErrorRef = useRef(onVideoError);
  useEffect(() => { onLoadedRef.current = onVideoLoaded; }, [onVideoLoaded]);
  useEffect(() => { onErrorRef.current = onVideoError; }, [onVideoError]);

  // Обработка загрузки видео в элемент (запускается ТОЛЬКО при смене videoUrl)
  useEffect(() => {
    if (!videoUrl || !videoRef.current) return;

    const video = videoRef.current;

    const handleLoadedMetadata = () => {
      setDuration(video.duration);
      setIsLoading(false);
      // Гарантируем автозапуск как фона (разрешено, если muted)
      video.muted = true;
      (video as any).playsInline = true;
      // Не автозапускаем воспроизведение после загрузки файла
      onLoadedRef.current?.(video);
    };

    const handleError = () => {
      const errorMessage = 'Ошибка загрузки видео файла';
      setError(errorMessage);
      setIsLoading(false);
      onErrorRef.current?.(errorMessage);
    };

    const handleTimeUpdate = () => {
      setCurrentTime(video.currentTime);
    };

    const handlePlay = () => { setIsPlaying(true); onPlay?.(video); };
    const handlePause = () => { setIsPlaying(false); onPause?.(video); };
    const handleEnded = () => { setIsPlaying(false); onEnded?.(video); };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('error', handleError);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);
    video.addEventListener('ended', handleEnded);

    // Присваиваем src только при смене videoUrl, чтобы не сбрасывать currentTime
    video.src = videoUrl;

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('error', handleError);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('ended', handleEnded);
    };
  }, [videoUrl]);

  // Очистка URL при размонтировании
  useEffect(() => {
    return () => {
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [videoUrl]);

  const play = () => {
    if (videoRef.current) {
      videoRef.current.play().then(() => {
        if (videoRef.current) onPlay?.(videoRef.current);
      }).catch(() => {/* ignore */});
      setIsPlaying(true);
    }
  };

  const pause = () => {
    if (videoRef.current) {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const stop = () => {
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
      setIsPlaying(false);
    }
  };

  const seek = (time: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = time;
    }
  };

  const setVideoVolume = (vol: number) => {
    if (videoRef.current) {
      videoRef.current.volume = vol;
      setVolume(vol);
    }
  };

  const setVideoPlaybackRate = (rate: number) => {
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
      setPlaybackRate(rate);
    }
  };

  const formatTime = (time: number): string => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const handleFileInputClick = () => {
    fileInputRef.current?.click();
  };

  const clearVideo = () => {
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
    }
    setVideoFile(null);
    setVideoUrl(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setError(null);
    setIsLoading(false);
  };

  return (
    <div style={{
      padding: '20px',
      backgroundColor: '#f8f9fa',
      borderRadius: '8px',
      marginBottom: '20px',
      border: '1px solid #dee2e6'
    }}>
      <h3 style={{ marginTop: 0, color: '#495057' }}>📹 Воспроизведение видео</h3>
      
      {/* Загрузка файла */}
      {!videoFile && (
        <div style={{
          padding: '40px',
          border: '2px dashed #dee2e6',
          borderRadius: '8px',
          textAlign: 'center',
          backgroundColor: '#ffffff',
          cursor: 'pointer',
          transition: 'border-color 0.3s ease'
        }}
        onClick={handleFileInputClick}
        onMouseEnter={(e) => e.currentTarget.style.borderColor = '#007bff'}
        onMouseLeave={(e) => e.currentTarget.style.borderColor = '#dee2e6'}
        >
          <div style={{ fontSize: '48px', marginBottom: '10px' }}>📁</div>
          <div style={{ fontSize: '18px', fontWeight: 'bold', marginBottom: '5px' }}>
            Загрузите видео файл
          </div>
          <div style={{ color: '#6c757d' }}>
            Нажмите для выбора файла или перетащите сюда
          </div>
          <div style={{ fontSize: '12px', color: '#6c757d', marginTop: '10px' }}>
            Поддерживаемые форматы: MP4, WebM, AVI, MOV
          </div>
        </div>
      )}

      {/* Скрытый input для загрузки файлов */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        onChange={handleFileSelect}
        style={{ display: 'none' }}
      />

      {/* Ошибки */}
      {error && (
        <div style={{
          marginTop: '15px',
          padding: '10px',
          backgroundColor: '#f8d7da',
          borderRadius: '5px',
          border: '1px solid #f5c6cb',
          color: '#721c24'
        }}>
          {error}
        </div>
      )}

      {/* Видео плеер */}
      {videoFile && (
        <div>
          {/* Информация о файле */}
          <div style={{
            marginBottom: '15px',
            padding: '10px',
            backgroundColor: '#e9ecef',
            borderRadius: '5px',
            fontSize: '14px'
          }}>
            <div><strong>Файл:</strong> {videoFile.name}</div>
            <div><strong>Размер:</strong> {(videoFile.size / 1024 / 1024).toFixed(2)} MB</div>
            <div><strong>Тип:</strong> {videoFile.type}</div>
          </div>

          {/* Видео элемент с поддержкой оверлея */}
          <div style={{ marginBottom: '15px', position: 'relative', display: 'inline-block' }}>
            <video
              ref={videoRef}
              style={{
                width: '640px',
                height: '480px',
                borderRadius: '8px',
                backgroundColor: '#000',
                display: 'block',
                pointerEvents: 'none' // видео только как фон, клики не принимаем
              }}
              preload="metadata"
              playsInline
            />
            {renderOverlay && (
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none' }}>
                {renderOverlay(videoRef.current)}
              </div>
            )}
          </div>

          {/* Управление */}
          <div style={{
            display: 'flex',
            gap: '10px',
            marginBottom: '15px',
            flexWrap: 'wrap',
            alignItems: 'center'
          }}>
            <button
              onClick={isPlaying ? pause : play}
              disabled={isLoading}
              style={{
                padding: '8px 16px',
                backgroundColor: isPlaying ? '#dc3545' : '#28a745',
                color: 'white',
                border: 'none',
                borderRadius: '5px',
                cursor: isLoading ? 'not-allowed' : 'pointer',
                fontWeight: 'bold'
              }}
            >
              {isLoading ? '⏳ Загрузка...' : (isPlaying ? '⏸️ Пауза' : '▶️ Воспроизведение')}
            </button>

            <button
              onClick={stop}
              disabled={isLoading || currentTime === 0}
              style={{
                padding: '8px 16px',
                backgroundColor: '#6c757d',
                color: 'white',
                border: 'none',
                borderRadius: '5px',
                cursor: isLoading || currentTime === 0 ? 'not-allowed' : 'pointer'
              }}
            >
              ⏹️ Стоп
            </button>

            <button
              onClick={clearVideo}
              style={{
                padding: '8px 16px',
                backgroundColor: '#dc3545',
                color: 'white',
                border: 'none',
                borderRadius: '5px',
                cursor: 'pointer'
              }}
            >
              🗑️ Очистить
            </button>
          </div>

          {/* Прогресс */}
          <div style={{ marginBottom: '15px' }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: '5px',
              fontSize: '14px'
            }}>
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
            <div style={{
              width: '100%',
              height: '6px',
              backgroundColor: '#e9ecef',
              borderRadius: '3px',
              overflow: 'hidden',
              cursor: 'pointer'
            }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const clickX = e.clientX - rect.left;
              const newTime = (clickX / rect.width) * duration;
              seek(newTime);
            }}
            >
              <div style={{
                width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%`,
                height: '100%',
                backgroundColor: '#007bff',
                transition: 'width 0.1s ease'
              }} />
            </div>
          </div>

          {/* Дополнительные настройки */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '15px',
            fontSize: '14px'
          }}>
            <div>
              <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>
                Громкость: {Math.round(volume * 100)}%
              </label>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={volume}
                onChange={(e) => setVideoVolume(parseFloat(e.target.value))}
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>
                Скорость: {playbackRate}x
              </label>
              <select
                value={playbackRate}
                onChange={(e) => setVideoPlaybackRate(parseFloat(e.target.value))}
                style={{
                  width: '100%',
                  padding: '5px',
                  borderRadius: '3px',
                  border: '1px solid #ced4da'
                }}
              >
                <option value={0.5}>0.5x</option>
                <option value={0.75}>0.75x</option>
                <option value={1}>1x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2x</option>
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoPlayer;
