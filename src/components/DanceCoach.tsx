import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useCamera } from '../hooks/useCamera';
import { extractReference, type ReferenceData } from '../lib/reference/extract';
import { estimate } from '../lib/pose/movenet';
import { normalize, computeJointAngles } from '../lib/pose/geometry';
import { bestWindowMatch } from '../lib/align/windowMatch';
import { toScore, tipFromErrors } from '../lib/pose/scoring';
import { PoseOverlay } from './PoseOverlay';
import type { PoseKeypoint } from '../lib/pose/movenet';

interface DanceCoachProps {
  className?: string;
}

export const DanceCoach: React.FC<DanceCoachProps> = ({ className }) => {
  // Состояние для эталонных данных
  const [referenceData, setReferenceData] = useState<ReferenceData | null>(null);
  const [referenceVideo, setReferenceVideo] = useState<HTMLVideoElement | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [tensorFlowError, setTensorFlowError] = useState<string | null>(null);
  
  // Состояние для камеры и позы
  const [currentPose, setCurrentPose] = useState<PoseKeypoint[] | null>(null);
  const [perJointErrors, setPerJointErrors] = useState<Record<string, number>>({});
  const [currentScore, setCurrentScore] = useState<number>(0);
  const [isCoaching, setIsCoaching] = useState(false);
  
  // Настройки производительности
  const [videoSize, setVideoSize] = useState<'320x240' | '480x360'>('320x240');
  const [mirror, setMirror] = useState<boolean>(true);
  const [, setNoPoseCount] = useState<number>(0);
  const [showNoPoseMessage, setShowNoPoseMessage] = useState<boolean>(false);
  
  // Хук камеры
  const { start: startCamera, stop: stopCamera, setMirror: setCameraMirror, videoRef } = useCamera();
  
  // Refs для управления
  const fileInputRef = useRef<HTMLInputElement>(null);
  const referenceVideoRef = useRef<HTMLVideoElement>(null);
  const coachingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastInferenceTimeRef = useRef<number>(0);
  const animationFrameRef = useRef<number | null>(null);

  // Загрузка эталонного видео из файла
  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.src = url;
    video.crossOrigin = 'anonymous';
    video.preload = 'metadata';
    
    video.onloadedmetadata = () => {
      setReferenceVideo(video);
    };
  }, []);

  // Извлечение эталонных данных
  const handleExtractReference = useCallback(async () => {
    if (!referenceVideo) {
      alert('Сначала загрузите эталонное видео');
      return;
    }

    setIsExtracting(true);
    setTensorFlowError(null);
    try {
      const data = await extractReference(referenceVideo, { fps: 30 });
      setReferenceData(data);
      console.log('Reference data extracted:', data);
    } catch (error) {
      console.error('Failed to extract reference:', error);
      const errorMessage = error instanceof Error ? error.message : 'Неизвестная ошибка';
      setTensorFlowError(errorMessage);
      alert(`Ошибка при извлечении эталонных данных: ${errorMessage}`);
    } finally {
      setIsExtracting(false);
    }
  }, [referenceVideo]);

  // Запуск камеры с настройками размера
  const handleStartCamera = useCallback(async () => {
    try {
      const [width, height] = videoSize.split('x').map(Number);
      const constraints: MediaStreamConstraints = {
        video: {
          width: { ideal: width },
          height: { ideal: height },
          facingMode: 'user'
        },
        audio: false
      };
      
      await startCamera(constraints);
      setCameraMirror(mirror);
    } catch (error) {
      console.error('Failed to start camera:', error);
      alert('Ошибка при запуске камеры');
    }
  }, [startCamera, videoSize, mirror, setCameraMirror]);

  // Остановка камеры
  const handleStopCamera = useCallback(() => {
    stopCamera();
    setIsCoaching(false);
    setNoPoseCount(0);
    setShowNoPoseMessage(false);
    
    if (coachingIntervalRef.current) {
      clearInterval(coachingIntervalRef.current);
      coachingIntervalRef.current = null;
    }
    
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  }, [stopCamera]);

  // Функция для обработки одного цикла анализа с троттлингом
  const processInference = useCallback(async () => {
    const now = Date.now();
    const timeSinceLastInference = now - lastInferenceTimeRef.current;
    
    // Троттлинг: не чаще чем раз в 100мс
    if (timeSinceLastInference < 100) {
      animationFrameRef.current = requestAnimationFrame(processInference);
      return;
    }
    
    lastInferenceTimeRef.current = now;
    
    try {
      if (!videoRef.current || !referenceData) return;

      // Получаем позу
      const pose = await estimate(videoRef.current);
      if (!pose || !pose.keypoints) {
        setCurrentPose(null);
        setNoPoseCount(prev => {
          const newCount = prev + 1;
          setShowNoPoseMessage(newCount >= 5);
          return newCount;
        });
        return;
      }

      // Сбрасываем счетчик отсутствия позы
      setNoPoseCount(0);
      setShowNoPoseMessage(false);
      setCurrentPose(pose.keypoints as PoseKeypoint[]);

              // Нормализуем и вычисляем углы
        const normalized = normalize(pose.keypoints as PoseKeypoint[]);
        const angles = computeJointAngles(normalized, pose.keypoints as PoseKeypoint[]);

      // Находим лучшее совпадение
      const match = bestWindowMatch(referenceData.frames, angles, 10);
      
      // Вычисляем оценку
      const score = toScore(match.error);
      setCurrentScore(score);
      setPerJointErrors(match.perJoint);

    } catch (error) {
      console.error('Error in coaching loop:', error);
    }
    
    // Планируем следующий цикл
    if (isCoaching) {
      animationFrameRef.current = requestAnimationFrame(processInference);
    }
  }, [referenceData, videoRef, isCoaching]);

  // Запуск тренера
  const handleStartCoach = useCallback(() => {
    if (!referenceData || !videoRef.current) {
      alert('Сначала загрузите эталонные данные и запустите камеру');
      return;
    }

    setIsCoaching(true);
    setNoPoseCount(0);
    setShowNoPoseMessage(false);
    
    // Запускаем цикл анализа с троттлингом
    animationFrameRef.current = requestAnimationFrame(processInference);
  }, [referenceData, videoRef, processInference]);

  // Остановка тренера
  const handleStopCoach = useCallback(() => {
    setIsCoaching(false);
    setNoPoseCount(0);
    setShowNoPoseMessage(false);
    
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  }, []);

  // Валидация формата эталонных данных
  const validateReferenceData = useCallback((data: unknown): data is ReferenceData => {
    if (!data || typeof data !== 'object') {
      return false;
    }

    const obj = data as Record<string, unknown>;

    // Проверяем fps
    if (typeof obj.fps !== 'number' || obj.fps <= 0) {
      return false;
    }

    // Проверяем frames
    if (!Array.isArray(obj.frames)) {
      return false;
    }

    // Проверяем каждый кадр
    for (const frame of obj.frames) {
      if (!frame || typeof frame !== 'object') {
        return false;
      }

      const frameObj = frame as Record<string, unknown>;

      // Проверяем angles
      if (!frameObj.angles || typeof frameObj.angles !== 'object') {
        return false;
      }

      // Проверяем, что все значения angles - числа
      for (const [, value] of Object.entries(frameObj.angles)) {
        if (typeof value !== 'number' || isNaN(value)) {
          return false;
        }
      }
    }

    return true;
  }, []);

  // Загрузка эталонных данных из файла
  const handleLoadReference = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    // Проверяем тип файла
    if (!file.name.toLowerCase().endsWith('.json')) {
      alert('Пожалуйста, выберите JSON файл');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const rawData = JSON.parse(e.target?.result as string);
        
        // Валидируем формат данных
        if (!validateReferenceData(rawData)) {
          alert('Неверный формат файла. Ожидается JSON с полями: {fps: number, frames: [{angles: Record<string, number>}]}');
          return;
        }

        const data = rawData as ReferenceData;
        setReferenceData(data);
        console.log('Reference data loaded from file:', data);
        alert(`Эталонные данные загружены успешно!\nКадров: ${data.frames.length}\nFPS: ${data.fps}`);
        
        // Очищаем input для возможности повторной загрузки того же файла
        event.target.value = '';
        
      } catch (error) {
        console.error('Failed to load reference data:', error);
        alert('Ошибка при загрузке файла. Проверьте, что файл содержит валидный JSON.');
      }
    };
    
    reader.onerror = () => {
      alert('Ошибка при чтении файла');
    };
    
    reader.readAsText(file);
  }, [validateReferenceData]);

  // Сохранение эталонных данных в файл
  const handleDownloadReference = useCallback(() => {
    if (!referenceData) {
      alert('Нет данных для сохранения. Сначала извлеките эталонные данные из видео.');
      return;
    }

    try {
      // Создаем имя файла с текущей датой и временем
      const now = new Date();
      const timestamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `dance-reference-${timestamp}.json`;

      const dataStr = JSON.stringify(referenceData, null, 2);
      const dataBlob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(dataBlob);
      
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      
      URL.revokeObjectURL(url);
      
      console.log('Reference data downloaded:', filename);
      alert(`Эталонные данные сохранены в файл: ${filename}`);
      
    } catch (error) {
      console.error('Failed to download reference data:', error);
      alert('Ошибка при сохранении файла');
    }
  }, [referenceData]);

  // Генерация подсказок с использованием tipFromErrors
  const generateHints = useCallback((errors: Record<string, number>): string[] => {
    return tipFromErrors(errors);
  }, []);

  // Обработка изменения зеркалирования
  const handleMirrorChange = useCallback((checked: boolean) => {
    setMirror(checked);
    setCameraMirror(checked);
  }, [setCameraMirror]);

  // Очистка при размонтировании
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      stopCamera();
    };
  }, [stopCamera]);

  const hints = generateHints(perJointErrors);

  return (
    <div className={className} style={{ display: 'flex', height: '100vh', gap: '20px', padding: '20px' }}>
      {/* Левая панель - управление */}
      <div style={{ width: '300px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <h2>Танцевальный тренер</h2>
        
        {/* Загрузка эталонного видео */}
        <div>
          <h3>Эталонное видео</h3>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/x-msvideo"
            onChange={handleFileUpload}
            style={{ marginBottom: '10px' }}
          />
          <small style={{ 
            display: 'block', 
            color: '#666', 
            fontSize: '0.85rem',
            marginBottom: '10px'
          }}>
            📹 Поддерживаемые форматы: MP4, WebM, MOV, AVI<br/>
            💡 Требования: четкое изображение человека, хорошее освещение
          </small>
          {referenceVideo && (
            <video
              ref={referenceVideoRef}
              src={referenceVideo.src}
              controls
              style={{ width: '100%', maxHeight: '200px' }}
            />
          )}
          <button
            onClick={handleExtractReference}
            disabled={!referenceVideo || isExtracting}
            style={{ 
              width: '100%', 
              padding: '10px', 
              backgroundColor: '#007bff', 
              color: 'white', 
              border: 'none', 
              borderRadius: '4px',
              cursor: isExtracting ? 'not-allowed' : 'pointer'
            }}
          >
            {isExtracting ? 'Извлечение...' : 'Extract Reference'}
          </button>
        </div>

        {/* Сохранение/загрузка эталонных данных */}
        <div>
          <h3>Эталонные данные</h3>
          
          {tensorFlowError && (
            <div style={{ 
              padding: '10px', 
              backgroundColor: '#f8d7da', 
              border: '1px solid #f5c6cb', 
              borderRadius: '4px',
              marginBottom: '10px'
            }}>
              <p style={{ margin: '0 0 5px 0', fontWeight: 'bold', color: '#721c24' }}>⚠️ Ошибка TensorFlow</p>
              <p style={{ margin: '0', color: '#721c24', fontSize: '0.9rem' }}>{tensorFlowError}</p>
            </div>
          )}
          
          {referenceData ? (
            <>
              <div style={{ 
                padding: '10px', 
                backgroundColor: '#d4edda', 
                border: '1px solid #c3e6cb', 
                borderRadius: '4px',
                marginBottom: '10px'
              }}>
                <p style={{ margin: '0 0 5px 0', fontWeight: 'bold' }}>✓ Данные загружены</p>
                <p style={{ margin: '0 0 5px 0' }}>Кадров: {referenceData.frames.length}</p>
                <p style={{ margin: '0' }}>FPS: {referenceData.fps}</p>
              </div>
              
              <button
                onClick={handleDownloadReference}
                style={{ 
                  width: '100%', 
                  padding: '10px', 
                  backgroundColor: '#28a745', 
                  color: 'white', 
                  border: 'none', 
                  borderRadius: '4px',
                  cursor: 'pointer',
                  marginBottom: '10px',
                  fontWeight: 'bold'
                }}
              >
                📥 Download Reference
              </button>
            </>
          ) : (
            <div style={{ 
              padding: '10px', 
              backgroundColor: '#f8d7da', 
              border: '1px solid #f5c6cb', 
              borderRadius: '4px',
              marginBottom: '10px'
            }}>
              <p style={{ margin: '0', color: '#721c24' }}>Нет эталонных данных</p>
            </div>
          )}
          
          <div>
            <label style={{ 
              display: 'block', 
              marginBottom: '5px', 
              fontWeight: 'bold' 
            }}>
              📤 Load Reference:
            </label>
            <input
              type="file"
              accept=".json"
              onChange={handleLoadReference}
              style={{ 
                width: '100%', 
                padding: '8px', 
                border: '1px solid #ccc', 
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            />
            <small style={{ 
              display: 'block', 
              marginTop: '5px', 
              color: '#6c757d' 
            }}>
              Выберите JSON файл с эталонными данными
            </small>
          </div>
        </div>

        {/* Настройки камеры */}
        <div>
          <h3>Настройки камеры</h3>
          
          {/* Размер видео */}
          <div style={{ marginBottom: '10px' }}>
            <label style={{ display: 'block', marginBottom: '5px' }}>Размер видео:</label>
            <select
              value={videoSize}
              onChange={(e) => setVideoSize(e.target.value as '320x240' | '480x360')}
              style={{ width: '100%', padding: '5px', borderRadius: '4px', border: '1px solid #ccc' }}
            >
              <option value="320x240">320x240 (быстро)</option>
              <option value="480x360">480x360 (качество)</option>
            </select>
          </div>
          
          {/* Зеркалирование */}
          <div style={{ marginBottom: '10px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <input
                type="checkbox"
                checked={mirror}
                onChange={(e) => handleMirrorChange(e.target.checked)}
              />
              Зеркалирование
            </label>
          </div>
          
          {/* Управление камерой */}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={handleStartCamera}
              style={{ 
                flex: 1, 
                padding: '10px', 
                backgroundColor: '#17a2b8', 
                color: 'white', 
                border: 'none', 
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Запустить камеру
            </button>
            <button
              onClick={handleStopCamera}
              style={{ 
                flex: 1, 
                padding: '10px', 
                backgroundColor: '#dc3545', 
                color: 'white', 
                border: 'none', 
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Остановить
            </button>
          </div>
        </div>

        {/* Управление тренером */}
        <div>
          <h3>Тренер</h3>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={handleStartCoach}
              disabled={!referenceData || !videoRef.current || isCoaching}
              style={{ 
                flex: 1, 
                padding: '10px', 
                backgroundColor: '#ffc107', 
                color: 'black', 
                border: 'none', 
                borderRadius: '4px',
                cursor: (!referenceData || !videoRef.current || isCoaching) ? 'not-allowed' : 'pointer'
              }}
            >
              Start Coach
            </button>
            <button
              onClick={handleStopCoach}
              disabled={!isCoaching}
              style={{ 
                flex: 1, 
                padding: '10px', 
                backgroundColor: '#6c757d', 
                color: 'white', 
                border: 'none', 
                borderRadius: '4px',
                cursor: !isCoaching ? 'not-allowed' : 'pointer'
              }}
            >
              Stop Coach
            </button>
          </div>
        </div>

        {/* Текущая оценка */}
        {isCoaching && (
          <div>
            <h3>Оценка</h3>
            {showNoPoseMessage ? (
              <div style={{ 
                fontSize: '18px', 
                fontWeight: 'bold', 
                color: '#dc3545',
                padding: '10px',
                backgroundColor: '#f8d7da',
                border: '1px solid #f5c6cb',
                borderRadius: '4px'
              }}>
                Не вижу человека
              </div>
            ) : (
              <div style={{ 
                fontSize: '24px', 
                fontWeight: 'bold', 
                color: currentScore > 80 ? '#28a745' : currentScore > 60 ? '#ffc107' : '#dc3545'
              }}>
                {Math.round(currentScore)}%
              </div>
            )}
          </div>
        )}

        {/* Подсказки */}
        {isCoaching && hints.length > 0 && (
          <div>
            <h3>Подсказки</h3>
            <ul style={{ margin: 0, paddingLeft: '20px' }}>
              {hints.map((hint, index) => (
                <li key={index} style={{ color: '#dc3545', marginBottom: '5px' }}>
                  {hint}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Правая панель - видео с камеры */}
      <div style={{ flex: 1, position: 'relative' }}>
        <h3>Камера</h3>
        <div style={{ position: 'relative', width: '100%', height: '500px', backgroundColor: '#000' }}>
          <video
            ref={videoRef}
            style={{ 
              width: '100%', 
              height: '100%', 
              objectFit: 'cover',
              transform: 'scaleX(-1)' // Зеркалирование
            }}
          />
          <PoseOverlay 
            video={videoRef.current} 
            pose={currentPose} 
            perJoint={perJointErrors} 
          />
        </div>
      </div>
    </div>
  );
};
