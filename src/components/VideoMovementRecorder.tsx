import React, { useState, useEffect, useRef } from 'react';
import { MovementRecorder, MovementStorage, type MovementRecording } from '../lib/movement/recording';
import { initMoveNetSimple, estimatePose, toKeypoints } from '../camera-test/movenet-simple';
import type { PoseKeypoint } from '../camera-test/movenet-simple';

interface VideoMovementRecorderProps {
  video: HTMLVideoElement | null;
  onRecordingComplete: (recording: MovementRecording) => void;
  onPoseUpdate?: (pose: PoseKeypoint[] | null) => void;
  // Если true, автоматически запускает запись при воспроизведении видео и останавливает при паузе/окончании
  autoFollowVideo?: boolean;
}

const VideoMovementRecorder: React.FC<VideoMovementRecorderProps> = ({
  video,
  onRecordingComplete,
  onPoseUpdate,
  autoFollowVideo
}) => {
  const [recorder] = useState(() => new MovementRecorder(10)); // 10 FPS
  const [isRecording, setIsRecording] = useState(false);
  const [isMoveNetReady, setIsMoveNetReady] = useState(false);
  const [currentPose, setCurrentPose] = useState<PoseKeypoint[] | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [frameCount, setFrameCount] = useState(0);
  const [savedRecordings, setSavedRecordings] = useState<MovementRecording[]>([]);
  const [showRecordings, setShowRecordings] = useState(false);

  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const pendingAutoStartRef = useRef<boolean>(false);

  // Инициализация MoveNet
  useEffect(() => {
    const initModel = async () => {
      try {
        console.log('Инициализация MoveNet для видео...');
        await initMoveNetSimple();
        setIsMoveNetReady(true);
        console.log('MoveNet готов для видео');
      } catch (err) {
        console.error('Ошибка инициализации MoveNet:', err);
        setError(`Ошибка инициализации MoveNet: ${err instanceof Error ? err.message : 'Неизвестная ошибка'}`);
      }
    };

    initModel();
  }, []);

  // Загрузка сохраненных записей
  useEffect(() => {
    const recordings = MovementStorage.getAllRecordings();
    setSavedRecordings(recordings);
  }, []);

  // Обработка кадров видео
  const processVideoFrame = async () => {
    if (!isMoveNetReady || !video || isProcessing || !isRecording) return;

    // Без валидных размеров видео выходим, иначе модель получит 0x0 текстуру
    if (video.readyState < 2 /* HAVE_CURRENT_DATA */) return;
    if (!video.videoWidth || !video.videoHeight) return;
    // Опционально: не обрабатывать, если видео на паузе
    // if (video.paused || video.ended) return;

    setIsProcessing(true);
    try {
      const pose = await estimatePose(video);
      if (pose) {
        const keypoints = toKeypoints(pose);
        setCurrentPose(keypoints);
        onPoseUpdate?.(keypoints);
        recorder.addFrame(keypoints);
        setFrameCount(recorder.getCurrentFrameCount());
        console.log(`Обработан кадр: ${keypoints.length} точек`);
      } else {
        setCurrentPose(null);
        onPoseUpdate?.(null);
        console.log('Поза не обнаружена в кадре');
      }
    } catch (err) {
      console.error('Ошибка обработки кадра:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  // Запуск обработки кадров (плавно через rAF, но с ограничением частоты ~10 FPS)
  useEffect(() => {
    if (!isRecording || !video || !isMoveNetReady) return;

    let rafId: number | null = null;
    let lastTime = 0;
    const frameIntervalMs = 100; // ~10 FPS

    const loop = (now: number) => {
      if (!isRecording || !video || !isMoveNetReady) return;

      if (now - lastTime >= frameIntervalMs) {
        lastTime = now;
        void processVideoFrame();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isRecording, video, isMoveNetReady]);

  // Таймер записи
  useEffect(() => {
    if (isRecording) {
      intervalRef.current = setInterval(() => {
        setRecordingDuration(recorder.getCurrentDuration());
      }, 100);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isRecording, recorder]);

  const startRecording = () => {
    if (!video) {
      setError('Видео не загружено');
      return;
    }

    if (!isMoveNetReady) {
      setError('MoveNet не готов');
      return;
    }

    // Не трогаем video.src/currentTime: запись идёт с оверлейного канваса
    recorder.startRecording();
    setIsRecording(true);
    setRecordingDuration(0);
    setFrameCount(0);
    setError(null);
    console.log('🎬 Начата запись движения с видео');
  };

  const stopRecording = () => {
    const recording = recorder.stopRecording();
    setIsRecording(false);
    setRecordingDuration(0);
    setFrameCount(0);

    if (recording) {
      // Сохраняем запись
      MovementStorage.saveRecording(recording);
      setSavedRecordings(prev => [...prev, recording]);
      onRecordingComplete(recording);
      console.log('✅ Запись завершена и сохранена');
    }
  };

  // Автоуправление по событиям видео
  useEffect(() => {
    if (!video || !autoFollowVideo) return;

    const handlePlay = () => {
      // Если модель не готова — откладываем запуск и приостанавливаем видео
      if (!isMoveNetReady) {
        pendingAutoStartRef.current = true;
        try { video.pause(); } catch {}
        return;
      }
      if (!isRecording) startRecording();
    };
    const handlePause = () => {
      if (isRecording) stopRecording();
    };
    const handleEnded = () => {
      if (isRecording) stopRecording();
    };

    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);
    video.addEventListener('ended', handleEnded);

    return () => {
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('ended', handleEnded);
    };
  }, [video, autoFollowVideo, isRecording, isMoveNetReady]);

  // Когда MoveNet становится готовым — если ожидали автозапуск, запускаем видео и запись
  useEffect(() => {
    if (!autoFollowVideo || !video) return;
    if (isMoveNetReady && pendingAutoStartRef.current) {
      pendingAutoStartRef.current = false;
      // Стартуем видео и запись
      try {
        void video.play();
      } catch {}
      if (!isRecording) startRecording();
    }
  }, [isMoveNetReady, autoFollowVideo, video, isRecording]);

  const deleteRecording = (id: string) => {
    if (MovementStorage.deleteRecording(id)) {
      setSavedRecordings(prev => prev.filter(rec => rec.id !== id));
      console.log('🗑️ Запись удалена');
    }
  };

  const exportRecording = (recording: MovementRecording) => {
    const dataStr = MovementStorage.exportRecording(recording);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = `${recording.name.replace(/[^a-z0-9]/gi, '_')}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const formatDuration = (ms: number): string => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  return (
    <div style={{
      padding: '20px',
      backgroundColor: '#f8f9fa',
      borderRadius: '8px',
      marginBottom: '20px',
      border: '1px solid #dee2e6'
    }}>
      <h3 style={{ marginTop: 0, color: '#495057' }}>🎬 Запись движений с видео</h3>
      
      {/* Статус системы */}
      <div style={{
        marginBottom: '15px',
        padding: '10px',
        backgroundColor: '#e9ecef',
        borderRadius: '5px',
        fontSize: '14px'
      }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
          <div>MoveNet: {isMoveNetReady ? '✅ Готов' : '❌ Не готов'}</div>
          <div>Видео: {video ? '✅ Загружено' : '❌ Не загружено'}</div>
          <div>Поза: {currentPose ? `✅ ${currentPose.length} точек` : '❌ Не обнаружена'}</div>
          <div>Запись: {isRecording ? '⏺️ Активна' : '⏹️ Остановлена'}</div>
        </div>
      </div>

      {/* Ошибки */}
      {error && (
        <div style={{
          marginBottom: '15px',
          padding: '10px',
          backgroundColor: '#f8d7da',
          borderRadius: '5px',
          border: '1px solid #f5c6cb',
          color: '#721c24'
        }}>
          {error}
        </div>
      )}

      {/* Статус записи */}
      {isRecording && (
        <div style={{
          marginBottom: '15px',
          padding: '10px',
          backgroundColor: '#d4edda',
          borderRadius: '5px',
          border: '1px solid #c3e6cb'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '12px',
              height: '12px',
              borderRadius: '50%',
              backgroundColor: '#dc3545',
              animation: 'pulse 1s infinite'
            }} />
            <span style={{ fontWeight: 'bold' }}>Идет запись...</span>
            <span style={{ color: '#495057' }}>
              {formatDuration(recordingDuration)} ({frameCount} кадров)
            </span>
          </div>
        </div>
      )}

      {/* Управление записью */}
      <div style={{
        display: 'flex',
        gap: '10px',
        marginBottom: '15px',
        flexWrap: 'wrap'
      }}>
        <button
          onClick={startRecording}
          disabled={isRecording || !video || !isMoveNetReady}
          style={{
            padding: '10px 20px',
            backgroundColor: isRecording || !video || !isMoveNetReady ? '#6c757d' : '#dc3545',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: isRecording || !video || !isMoveNetReady ? 'not-allowed' : 'pointer',
            fontWeight: 'bold'
          }}
        >
          {isRecording ? '⏺️ Записывается...' : '🔴 Начать запись'}
        </button>

        <button
          onClick={stopRecording}
          disabled={!isRecording}
          style={{
            padding: '10px 20px',
            backgroundColor: !isRecording ? '#6c757d' : '#28a745',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: !isRecording ? 'not-allowed' : 'pointer',
            fontWeight: 'bold'
          }}
        >
          ⏹️ Остановить запись
        </button>

        <button
          onClick={() => setShowRecordings(!showRecordings)}
          style={{
            padding: '10px 20px',
            backgroundColor: '#007bff',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer',
            fontWeight: 'bold'
          }}
        >
          📚 {showRecordings ? 'Скрыть' : 'Показать'} записи ({savedRecordings.length})
        </button>
      </div>

      {/* Список сохраненных записей */}
      {showRecordings && (
        <div style={{
          marginTop: '15px',
          border: '1px solid #dee2e6',
          borderRadius: '5px',
          overflow: 'hidden'
        }}>
          <div style={{
            backgroundColor: '#e9ecef',
            padding: '10px',
            fontWeight: 'bold',
            borderBottom: '1px solid #dee2e6'
          }}>
            Сохраненные записи
          </div>
          
          {savedRecordings.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#6c757d' }}>
              Нет сохраненных записей
            </div>
          ) : (
            <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
              {savedRecordings.map((recording) => (
                <div key={recording.id} style={{
                  padding: '10px',
                  borderBottom: '1px solid #dee2e6',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}>
                  <div>
                    <div style={{ fontWeight: 'bold' }}>{recording.name}</div>
                    <div style={{ fontSize: '0.9em', color: '#6c757d' }}>
                      {formatDuration(recording.duration)} • {recording.totalFrames} кадров • 
                      {new Date(recording.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '5px' }}>
                    <button
                      onClick={() => exportRecording(recording)}
                      style={{
                        padding: '5px 10px',
                        backgroundColor: '#17a2b8',
                        color: 'white',
                        border: 'none',
                        borderRadius: '3px',
                        cursor: 'pointer',
                        fontSize: '0.8em'
                      }}
                    >
                      📥 Экспорт
                    </button>
                    <button
                      onClick={() => deleteRecording(recording.id)}
                      style={{
                        padding: '5px 10px',
                        backgroundColor: '#dc3545',
                        color: 'white',
                        border: 'none',
                        borderRadius: '3px',
                        cursor: 'pointer',
                        fontSize: '0.8em'
                      }}
                    >
                      🗑️ Удалить
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CSS для анимации пульса */}
      <style>
        {`
          @keyframes pulse {
            0% { opacity: 1; }
            50% { opacity: 0.5; }
            100% { opacity: 1; }
          }
        `}
      </style>
    </div>
  );
};

export default VideoMovementRecorder;
