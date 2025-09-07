import React, { useState, useEffect, useRef, useCallback } from 'react';
import { VideoRecorder, type VideoRecorderConfig, type VideoRecorderState } from '../lib/video/VideoRecorder';

interface VideoRecorderProps {
  video: HTMLVideoElement | null;
  canvas: HTMLCanvasElement | null;
  isEnabled: boolean;
  onRecordingComplete?: (blob: Blob) => void;
}

const VideoRecorderComponent: React.FC<VideoRecorderProps> = ({
  video,
  canvas,
  isEnabled,
  onRecordingComplete
}) => {
  const [recorder] = useState(() => {
    const config: VideoRecorderConfig = {
      width: 640,
      height: 480,
      frameRate: 30,
      quality: 0.8,
      mimeType: 'video/webm;codecs=vp9'
    };
    return new VideoRecorder(config);
  });

  const [state, setState] = useState<VideoRecorderState>({
    isRecording: false,
    isPaused: false,
    duration: 0,
    frameCount: 0
  });

  const [isInitialized, setIsInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recordingBlob, setRecordingBlob] = useState<Blob | null>(null);

  // Инициализация рекордера
  useEffect(() => {
    if (video && canvas && !isInitialized) {
      initializeRecorder();
    }
  }, [video, canvas, isInitialized]);

  // Обработка изменений состояния
  useEffect(() => {
    recorder.onStateChangeCallback((newState) => {
      setState(newState);
    });
  }, [recorder]);

  const initializeRecorder = async () => {
    try {
      if (!video || !canvas) return;

      await recorder.initialize(video, canvas);
      setIsInitialized(true);
      setError(null);
      console.log('✅ VideoRecorder готов к работе');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Неизвестная ошибка';
      setError(`Ошибка инициализации: ${errorMessage}`);
      console.error('❌ Ошибка инициализации VideoRecorder:', err);
    }
  };

  const startRecording = async () => {
    try {
      if (!isInitialized) {
        throw new Error('Рекордер не инициализирован');
      }

      await recorder.startRecording();
      setError(null);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Неизвестная ошибка';
      setError(`Ошибка записи: ${errorMessage}`);
      console.error('❌ Ошибка записи:', err);
    }
  };

  const stopRecording = async () => {
    try {
      const blob = await recorder.stopRecording();
      setRecordingBlob(blob);
      
      if (onRecordingComplete) {
        onRecordingComplete(blob);
      }
      
      setError(null);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Неизвестная ошибка';
      setError(`Ошибка остановки: ${errorMessage}`);
      console.error('❌ Ошибка остановки записи:', err);
    }
  };

  const pauseRecording = () => {
    recorder.pauseRecording();
  };

  const resumeRecording = () => {
    recorder.resumeRecording();
  };

  const downloadRecording = () => {
    if (recordingBlob) {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `dance_recording_${timestamp}.webm`;
      recorder.downloadVideo(recordingBlob, filename);
    }
  };

  const formatDuration = (ms: number): string => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  if (!isEnabled) {
    return null;
  }

  return (
    <div style={{
      padding: '20px',
      backgroundColor: '#f8f9fa',
      borderRadius: '8px',
      marginBottom: '20px',
      border: '1px solid #dee2e6'
    }}>
      <h3 style={{ marginTop: 0, color: '#495057' }}>🎥 Запись видео с скелетом</h3>
      
      {/* Статус */}
      <div style={{
        marginBottom: '15px',
        padding: '10px',
        backgroundColor: state.isRecording ? '#d4edda' : '#e2e3e5',
        borderRadius: '5px',
        border: `1px solid ${state.isRecording ? '#c3e6cb' : '#d6d8db'}`
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: '12px',
            height: '12px',
            borderRadius: '50%',
            backgroundColor: state.isRecording ? (state.isPaused ? '#ffc107' : '#dc3545') : '#6c757d',
            animation: state.isRecording && !state.isPaused ? 'pulse 1s infinite' : 'none'
          }} />
          <span style={{ fontWeight: 'bold' }}>
            {state.isRecording 
              ? (state.isPaused ? 'Запись приостановлена' : 'Идет запись...')
              : 'Запись остановлена'
            }
          </span>
          {state.isRecording && (
            <span style={{ color: '#495057' }}>
              {formatDuration(state.duration)} ({state.frameCount} кадров)
            </span>
          )}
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

      {/* Управление записью */}
      <div style={{
        display: 'flex',
        gap: '10px',
        marginBottom: '15px',
        flexWrap: 'wrap'
      }}>
        <button
          onClick={startRecording}
          disabled={!isInitialized || state.isRecording}
          style={{
            padding: '10px 20px',
            backgroundColor: !isInitialized || state.isRecording ? '#6c757d' : '#dc3545',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: !isInitialized || state.isRecording ? 'not-allowed' : 'pointer',
            fontWeight: 'bold'
          }}
        >
          {state.isRecording ? '⏺️ Записывается...' : '🔴 Начать запись'}
        </button>

        <button
          onClick={stopRecording}
          disabled={!state.isRecording}
          style={{
            padding: '10px 20px',
            backgroundColor: !state.isRecording ? '#6c757d' : '#28a745',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: !state.isRecording ? 'not-allowed' : 'pointer',
            fontWeight: 'bold'
          }}
        >
          ⏹️ Остановить запись
        </button>

        {state.isRecording && (
          <>
            <button
              onClick={state.isPaused ? resumeRecording : pauseRecording}
              style={{
                padding: '10px 20px',
                backgroundColor: '#ffc107',
                color: '#212529',
                border: 'none',
                borderRadius: '5px',
                cursor: 'pointer',
                fontWeight: 'bold'
              }}
            >
              {state.isPaused ? '▶️ Продолжить' : '⏸️ Пауза'}
            </button>
          </>
        )}
      </div>

      {/* Информация о записи */}
      {recordingBlob && (
        <div style={{
          padding: '15px',
          backgroundColor: '#ffffff',
          borderRadius: '5px',
          border: '1px solid #dee2e6',
          marginBottom: '15px'
        }}>
          <h4 style={{ marginTop: 0, marginBottom: '10px' }}>Последняя запись</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
            <div>
              <strong>Размер:</strong> {formatFileSize(recordingBlob.size)}
            </div>
            <div>
              <strong>Длительность:</strong> {formatDuration(state.duration)}
            </div>
            <div>
              <strong>Кадров:</strong> {state.frameCount}
            </div>
            <div>
              <strong>FPS:</strong> {state.duration > 0 ? Math.round(state.frameCount / (state.duration / 1000)) : 0}
            </div>
          </div>
          
          <button
            onClick={downloadRecording}
            style={{
              marginTop: '10px',
              padding: '8px 16px',
              backgroundColor: '#007bff',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: 'pointer',
              fontWeight: 'bold'
            }}
          >
            💾 Скачать видео
          </button>
        </div>
      )}

      {/* Информация о системе */}
      <div style={{
        padding: '10px',
        backgroundColor: '#e9ecef',
        borderRadius: '5px',
        fontSize: '0.9em',
        color: '#495057'
      }}>
        <div><strong>Статус:</strong> {isInitialized ? '✅ Готов' : '❌ Не готов'}</div>
        <div><strong>Формат:</strong> WebM (VP9)</div>
        <div><strong>Разрешение:</strong> 640x480</div>
        <div><strong>Частота кадров:</strong> 30 FPS</div>
      </div>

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

export default VideoRecorderComponent;
