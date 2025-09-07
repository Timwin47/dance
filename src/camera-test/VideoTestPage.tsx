import React, { useState, useRef } from 'react';
import VideoPlayer from '../components/VideoPlayer';
import VideoMovementRecorder from '../components/VideoMovementRecorder';
import PoseOverlaySimple from './PoseOverlaySimple';
import type { MovementRecording } from '../lib/movement/recording';
import type { PoseKeypoint } from './movenet-simple';

const VideoTestPage: React.FC = () => {
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const [currentPose, setCurrentPose] = useState<PoseKeypoint[] | null>(null);
  const [canvasRef, setCanvasRef] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleVideoLoaded = (video: HTMLVideoElement) => {
    setVideoElement(video);
    setError(null);
    console.log('Видео загружено:', video.src);
  };

  const handleVideoError = (errorMessage: string) => {
    setError(errorMessage);
    setVideoElement(null);
    console.error('Ошибка видео:', errorMessage);
  };

  const handleRecordingComplete = (recording: MovementRecording) => {
    console.log('Запись завершена:', recording.name);
    // Можно добавить уведомление пользователю
  };

  const handlePoseUpdate = (pose: PoseKeypoint[] | null) => {
    setCurrentPose(pose);
  };

  return (
    <div style={{
      padding: '20px',
      maxWidth: '1200px',
      margin: '0 auto',
      fontFamily: 'Arial, sans-serif'
    }}>
      <h1 style={{ textAlign: 'center', marginBottom: '30px' }}>
        📹 Тест записи движений с видео
      </h1>

      {/* Ошибки */}
      {error && (
        <div style={{
          marginBottom: '20px',
          padding: '15px',
          backgroundColor: '#f8d7da',
          borderRadius: '8px',
          border: '1px solid #f5c6cb',
          color: '#721c24'
        }}>
          <h3>Ошибка:</h3>
          <p>{error}</p>
        </div>
      )}

      {/* Видео плеер с оверлеем скелета */}
      <VideoPlayer
        onVideoLoaded={handleVideoLoaded}
        onVideoError={handleVideoError}
        renderOverlay={(video) => (
          <PoseOverlaySimple
            video={video}
            pose={currentPose}
            onCanvasRef={setCanvasRef}
          />
        )}
      />

      {/* Запись движений (передаем onPoseUpdate для живого оверлея) */}
      {videoElement && (
        <VideoMovementRecorder
          video={videoElement}
          onRecordingComplete={handleRecordingComplete}
          onPoseUpdate={handlePoseUpdate}
          autoFollowVideo
        />
      )}

      {/* Индикатор скелета под плеером */}
      {videoElement && currentPose && (
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          marginBottom: '10px'
        }}>
          <div style={{
            backgroundColor: 'rgba(76, 175, 80, 0.15)',
            color: '#2e7d32',
            padding: '6px 12px',
            borderRadius: '16px',
            fontSize: '12px',
            fontWeight: 'bold'
          }}>
            СКЕЛЕТ: {currentPose.filter(kp => kp.score > 0.3).length} точек
          </div>
        </div>
      )}

      {/* Информация о позе */}
      {currentPose && (
        <div style={{
          marginTop: '20px',
          padding: '15px',
          backgroundColor: '#e8f5e8',
          borderRadius: '8px',
          border: '1px solid #4CAF50'
        }}>
          <h3>Обнаруженная поза:</h3>
          <p>Количество точек: {currentPose.length}</p>
          <div style={{ marginTop: '10px' }}>
            <h4>Точки тела:</h4>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '5px',
              fontSize: '0.9rem'
            }}>
              {currentPose.map((point, index) => (
                <div key={index} style={{
                  padding: '5px',
                  backgroundColor: '#f0f0f0',
                  borderRadius: '3px',
                  border: '1px solid #ddd'
                }}>
                  <strong>{point.name}:</strong> ({point.x.toFixed(1)}, {point.y.toFixed(1)})
                  <br />
                  <small>Уверенность: {(point.score * 100).toFixed(1)}%</small>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Инструкции */}
      <div style={{
        marginTop: '30px',
        padding: '20px',
        backgroundColor: '#f0f8ff',
        borderRadius: '8px',
        border: '1px solid #2196F3'
      }}>
        <h3>📋 Инструкции:</h3>
        <ol>
          <li><strong>Загрузите видео файл</strong> - нажмите на область загрузки и выберите видео</li>
          <li><strong>Воспроизведите видео</strong> - используйте стандартные элементы управления</li>
          <li><strong>Начните запись движений</strong> - нажмите "Начать запись" когда будете готовы</li>
          <li><strong>Следите за скелетом</strong> - белые точки и линии показывают обнаруженные движения</li>
          <li><strong>Остановите запись</strong> - когда закончите, нажмите "Остановить запись"</li>
          <li><strong>Сохраните результат</strong> - запись автоматически сохранится в браузере</li>
        </ol>
        
        <h4>💡 Советы для лучших результатов:</h4>
        <ul>
          <li>Используйте видео с хорошим освещением</li>
          <li>Убедитесь, что человек в кадре хорошо виден</li>
          <li>Избегайте быстрых движений камеры</li>
          <li>Проверьте, что скелет отображается корректно</li>
        </ul>
      </div>
    </div>
  );
};

export default VideoTestPage;
