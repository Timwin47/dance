import React, { useState, useEffect, useCallback } from 'react';
import { useCameraSimple } from './useCameraSimple';
import { initMoveNetSimple, estimatePose, toKeypoints } from './movenet-simple';
import type { PoseKeypoint } from './movenet-simple';
import PoseOverlaySimple from './PoseOverlaySimple';
import MovementComparatorComponent from '../components/MovementComparator';
import VideoPlayer from '../components/VideoPlayer';
import VideoMovementRecorder from '../components/VideoMovementRecorder';
import type { MovementRecording } from '../lib/movement/recording';
import type { ComparisonResult } from '../lib/movement/comparison';
import { useDispatch } from 'react-redux';
import { addResult } from '../store/resultsSlice';
import ResultsTable from '../components/ResultsTable';

const CameraTestPage: React.FC = () => {
  const { videoRef, isActive, start, stop, setMirror, mirror } = useCameraSimple();
  const [isMoveNetReady, setIsMoveNetReady] = useState(false);
  const [currentPose, setCurrentPose] = useState<PoseKeypoint[] | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fps, setFps] = useState(0);
  const [selectedRecording, setSelectedRecording] = useState<MovementRecording | null>(null);
  const [comparisonResult, setComparisonResult] = useState<ComparisonResult | null>(null);
  
  const [uiStep, setUiStep] = useState<'select_ref' | 'camera' | 'video' | 'done'>('select_ref');
  const [videoStartedKey, setVideoStartedKey] = useState(0);
  const [videoStoppedKey, setVideoStoppedKey] = useState(0);
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [lastComparisonResult, setLastComparisonResult] = useState<ComparisonResult | null>(null);
  const [showResults, setShowResults] = useState(false);
  // Блок воспроизведения эталонной записи
  const refCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [isRefPlaying, setIsRefPlaying] = useState(false);
  const [refFrameIndex, setRefFrameIndex] = useState(0);
  const [refPlaybackRate, setRefPlaybackRate] = useState(1);
  const dispatch = useDispatch();

  // Инициализация MoveNet при загрузке компонента
  useEffect(() => {
    const initModel = async () => {
      try {
        console.log('Initializing MoveNet for camera test...');
        await initMoveNetSimple();
        setIsMoveNetReady(true);
        console.log('MoveNet initialized successfully for camera test');
      } catch (err) {
        console.error('Failed to initialize MoveNet:', err);
        setError(`Ошибка инициализации MoveNet: ${err instanceof Error ? err.message : 'Неизвестная ошибка'}`);
      }
    };

    initModel();
  }, []);

  // Обработка кадров с камеры
  const processFrame = async () => {
    if (!isMoveNetReady || !videoRef.current || isProcessing) return;

    setIsProcessing(true);
    try {
      const pose = await estimatePose(videoRef.current);
      if (pose) {
        const keypoints = toKeypoints(pose);
        setCurrentPose(keypoints);
        console.log(`Detected ${keypoints.length} keypoints`);
        
        // Дополнительная отладочная информация
        const validKeypoints = keypoints.filter(kp => kp.score > 0.3);
        console.log(`Valid keypoints: ${validKeypoints.length}`);
        if (validKeypoints.length > 0) {
          console.log('First valid keypoint:', validKeypoints[0]);
        }
      } else {
        setCurrentPose(null);
        console.log('No pose detected');
      }
    } catch (err) {
      console.error('Error processing frame:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  // Запуск обработки кадров
  useEffect(() => {
    if (!isActive || !isMoveNetReady) return;

    let frameCount = 0;
    let lastTime = Date.now();
    
    const interval = setInterval(() => {
      processFrame();
      
      // Подсчет FPS
      frameCount++;
      const now = Date.now();
      if (now - lastTime >= 1000) {
        setFps(frameCount);
        frameCount = 0;
        lastTime = now;
      }
    }, 100); // 10 FPS

    return () => clearInterval(interval);
  }, [isActive, isMoveNetReady]);

  // Обработка кадров из видео при воспроизведении (только когда камера неактивна)
  useEffect(() => {
    if (!isVideoPlaying || !isMoveNetReady || !videoElement) return;
    if (isActive) return; // не мешаем потоку с камеры

    let rafId: number | null = null;
    let lastTime = 0;
    const frameIntervalMs = 100; // ~10 FPS

    const processVideoFrame = async () => {
      if (!videoElement) return;
      if (videoElement.readyState < 2) return; // HAVE_CURRENT_DATA
      if (!videoElement.videoWidth || !videoElement.videoHeight) return;

      try {
        const pose = await estimatePose(videoElement);
        if (pose) {
          const keypoints = toKeypoints(pose);
          setCurrentPose(keypoints);
        } else {
          setCurrentPose(null);
        }
      } catch (err) {
        // Молча игнорируем редкие ошибки кадра
      }
    };

    const loop = (now: number) => {
      if (!isVideoPlaying || !videoElement) return;
      if (now - lastTime >= frameIntervalMs) {
        lastTime = now;
        void processVideoFrame();
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => { if (rafId) cancelAnimationFrame(rafId); };
  }, [isVideoPlaying, isMoveNetReady, videoElement]);

  // Отрисовка кадра эталонной записи на canvas
  useEffect(() => {
    if (!selectedRecording) return;
    const canvas = refCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const canvasWidth = canvas.width;
    const canvasHeight = canvas.height;

    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    const frame = selectedRecording.frames[Math.min(refFrameIndex, selectedRecording.frames.length - 1)];
    if (!frame) return;

    // Вычисляем ограничивающую рамку по валидным точкам и вписываем в canvas
    const valid = frame.keypoints.filter(kp => Number.isFinite(kp.x) && Number.isFinite(kp.y) && kp.score > 0.1);
    let mapX = (x: number) => x;
    let mapY = (y: number) => y;
    if (valid.length >= 2) {
      const minX = Math.min(...valid.map(k => k.x));
      const maxX = Math.max(...valid.map(k => k.x));
      const minY = Math.min(...valid.map(k => k.y));
      const maxY = Math.max(...valid.map(k => k.y));
      const bbWidth = Math.max(1, maxX - minX);
      const bbHeight = Math.max(1, maxY - minY);
      const padding = 1.2; // небольшой отступ по краям
      const scale = Math.min(
        canvasWidth / (bbWidth * padding),
        canvasHeight / (bbHeight * padding)
      );
      const drawWidth = bbWidth * scale;
      const drawHeight = bbHeight * scale;
      const offsetX = (canvasWidth - drawWidth) / 2 - minX * scale;
      const offsetY = (canvasHeight - drawHeight) / 2 - minY * scale;
      mapX = (x: number) => offsetX + x * scale;
      mapY = (y: number) => offsetY + y * scale;
    } else {
      // Фолбэк на исходные размеры, если не хватает точек
      const recWidth = Math.max(1, selectedRecording.metadata?.videoWidth || 640);
      const recHeight = Math.max(1, selectedRecording.metadata?.videoHeight || 480);
      const scale = Math.min(canvasWidth / recWidth, canvasHeight / recHeight);
      const offsetX = (canvasWidth - recWidth * scale) / 2;
      const offsetY = (canvasHeight - recHeight * scale) / 2;
      mapX = (x: number) => offsetX + x * scale;
      mapY = (y: number) => offsetY + y * scale;
    }

    const connections: Array<[number, number]> = [
      [0,1],[0,2],[1,3],[2,4],[3,4],
      [5,6],[5,7],[6,8],[7,9],[8,10],[9,11],
      [5,7],[7,9],[9,11],
      [6,8],[8,10],[10,12],
      [5,11],[6,12],[11,12],
      [11,13],[13,15],
      [12,14],[14,16]
    ];

    ctx.strokeStyle = 'white';
    ctx.lineWidth = 3;
    ctx.fillStyle = 'white';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    connections.forEach(([a, b]) => {
      if (a < frame.keypoints.length && b < frame.keypoints.length) {
        const p1 = frame.keypoints[a];
        const p2 = frame.keypoints[b];
        if (p1.score > 0.3 && p2.score > 0.3) {
          ctx.beginPath();
          ctx.moveTo(mapX(p1.x), mapY(p1.y));
          ctx.lineTo(mapX(p2.x), mapY(p2.y));
          ctx.stroke();
        }
      }
    });

    frame.keypoints.forEach((kp) => {
      if (kp.score > 0.3) {
        ctx.beginPath();
        ctx.arc(mapX(kp.x), mapY(kp.y), 5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }, [selectedRecording, refFrameIndex]);

  // Анимация проигрывания эталонной записи
  useEffect(() => {
    if (!selectedRecording) return;
    if (!isRefPlaying) return;
    const fpsRec = Math.max(1, selectedRecording.frameRate);
    const intervalMs = 1000 / (fpsRec * Math.max(0.25, refPlaybackRate));
    const id = setInterval(() => {
      setRefFrameIndex((idx) => (idx + 1) % Math.max(1, selectedRecording.totalFrames));
    }, intervalMs);
    return () => clearInterval(id);
  }, [isRefPlaying, selectedRecording, refPlaybackRate]);

  const handleStartCamera = async () => {
    try {
      setError(null);
      await start();
    } catch (err) {
      console.error('Failed to start camera:', err);
      setError(`Ошибка камеры: ${err instanceof Error ? err.message : 'Неизвестная ошибка'}`);
    }
  };

  const handleStopCamera = () => {
    stop();
    setCurrentPose(null);
    setFps(0);
    // по требованию: скрываем загрузчик видео вместе с камерой (оставляем на шаге camera)
  };

  const handleMirrorToggle = () => {
    setMirror(!mirror);
  };

  const handleComparisonResult = useCallback((result: ComparisonResult | null) => {
    setComparisonResult(result);
  }, []);

  const handleRecordingSelect = (recording: MovementRecording | null) => {
    setSelectedRecording(recording);
    if (recording) setUiStep('camera');
    else setUiStep('select_ref');
  };

  
  return (
    <div style={{ 
      padding: '20px', 
      width: '100%',
      maxWidth: '100%',
      margin: 0,
      fontFamily: 'Arial, sans-serif'
    }}>
      <h1 style={{ textAlign: 'center', marginBottom: '30px' }}>
        🎥 Тест камеры и скелета
      </h1>

      {/* Статус (показываем всегда компактно) */}
      <div style={{ marginBottom: '16px', fontSize: '14px', color: '#333' }}>
        MoveNet: {isMoveNetReady ? '✅' : '❌'} · Камера: {isActive ? '✅' : '❌'} · FPS: {fps}
        {comparisonResult && ` · Точность: ${comparisonResult.overallScore.toFixed(1)}%`}
        {error && <span style={{ color: 'red' }}> · Ошибка: {error}</span>}
      </div>

      {/* Шаг 1: выбор эталона (все остальное скрыто) */}
      {(uiStep === 'select_ref') && (
        <div style={{ marginBottom: '16px' }}>
          <MovementComparatorComponent
            currentPose={currentPose}
            isCameraActive={false}
            selectedRecording={selectedRecording}
            onComparisonResult={handleComparisonResult}
            onRecordingSelect={handleRecordingSelect}
            mode="select-only"
          />
        </div>
      )}

      {/* Предпросмотр эталонной записи на шаге выбора */}
      {uiStep === 'select_ref' && selectedRecording && (
        <div style={{ margin: '12px 0 16px', padding: '12px', border: '1px solid #dee2e6', borderRadius: '6px', background: '#fff' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <div style={{ fontWeight: 'bold' }}>🎬 Эталонная запись — предпросмотр</div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button onClick={() => setIsRefPlaying((p) => !p)} style={{ padding: '6px 12px' }}>
                {isRefPlaying ? '⏸️ Пауза' : '▶️ Воспроизвести'}
              </button>
              <label style={{ fontSize: '12px', color: '#495057' }}>Скорость:</label>
              <select value={refPlaybackRate} onChange={(e) => setRefPlaybackRate(Number(e.target.value))} style={{ padding: '4px 8px' }}>
                <option value={0.5}>0.5x</option>
                <option value={0.75}>0.75x</option>
                <option value={1}>1x</option>
                <option value={1.25}>1.25x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2x</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', width: 640, height: 480, maxWidth: '100%' }}>
              <canvas
                ref={refCanvasRef}
                width={640}
                height={480}
                style={{ width: '100%', height: 'auto', background: '#000', borderRadius: '8px', border: '1px solid #ddd', display: 'block' }}
              />
            </div>
            <div style={{ flex: '1 1 260px', minWidth: '260px' }}>
              <div style={{ marginBottom: '8px', fontSize: '12px', color: '#495057' }}>
                Кадр: {refFrameIndex + 1} / {selectedRecording.totalFrames} • Длина: {Math.floor(selectedRecording.duration / 1000)}с • FPS: {selectedRecording.frameRate}
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, selectedRecording.totalFrames - 1)}
                value={refFrameIndex}
                onChange={(e) => { setRefFrameIndex(Number(e.target.value)); }}
                onMouseDown={() => setIsRefPlaying(false)}
                style={{ width: '100%' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Шаг 2: включение камеры после выбора эталона — кнопки всегда видны на этом шаге */}
      {uiStep === 'camera' && (
        <div style={{ marginBottom: '16px', display: 'flex', gap: 8, justifyContent: 'center' }}>
          <button onClick={handleStartCamera} disabled={isActive || !isMoveNetReady} style={{ padding: '8px 16px' }}>
            {isActive ? 'Камера включена' : 'Включить камеру'}
          </button>
          <button onClick={handleStopCamera} disabled={!isActive} style={{ padding: '8px 16px' }}>Выключить камеру</button>
          <button onClick={handleMirrorToggle} disabled={!isActive} style={{ padding: '8px 16px' }}>{mirror ? 'Зеркало: ВКЛ' : 'Зеркало: ВЫКЛ'}</button>
        </div>
      )}

      {/* При шаге камеры, пока камера не включена — показываем блок выбора эталона и предпросмотр */}
      {uiStep === 'camera' && !isActive && (
        <div style={{ marginBottom: '16px' }}>
          <MovementComparatorComponent
            currentPose={currentPose}
            isCameraActive={false}
            selectedRecording={selectedRecording}
            onComparisonResult={handleComparisonResult}
            onRecordingSelect={handleRecordingSelect}
            mode="select-only"
          />

          {selectedRecording && (
            <div style={{ marginTop: '12px', padding: '12px', border: '1px solid #dee2e6', borderRadius: '6px', background: '#fff' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <div style={{ fontWeight: 'bold' }}>🎬 Эталонная запись — предпросмотр</div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <button onClick={() => setIsRefPlaying((p) => !p)} style={{ padding: '6px 12px' }}>
                    {isRefPlaying ? '⏸️ Пауза' : '▶️ Воспроизвести'}
                  </button>
                  <label style={{ fontSize: '12px', color: '#495057' }}>Скорость:</label>
                  <select value={refPlaybackRate} onChange={(e) => setRefPlaybackRate(Number(e.target.value))} style={{ padding: '4px 8px' }}>
                    <option value={0.5}>0.5x</option>
                    <option value={0.75}>0.75x</option>
                    <option value={1}>1x</option>
                    <option value={1.25}>1.25x</option>
                    <option value={1.5}>1.5x</option>
                    <option value={2}>2x</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', width: 640, height: 480, maxWidth: '100%' }}>
                  <canvas
                    ref={refCanvasRef}
                    width={640}
                    height={480}
                    style={{ width: '100%', height: 'auto', background: '#000', borderRadius: '8px', border: '1px solid #ddd', display: 'block' }}
                  />
                </div>
                <div style={{ flex: '1 1 260px', minWidth: '260px' }}>
                  <div style={{ marginBottom: '8px', fontSize: '12px', color: '#495057' }}>
                    Кадр: {refFrameIndex + 1} / {selectedRecording.totalFrames} • Длина: {Math.floor(selectedRecording.duration / 1000)}с • FPS: {selectedRecording.frameRate}
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, selectedRecording.totalFrames - 1)}
                    value={refFrameIndex}
                    onChange={(e) => { setRefFrameIndex(Number(e.target.value)); }}
                    onMouseDown={() => setIsRefPlaying(false)}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Блок сравнения перенесён ближе к видеоплееру */}

      {/* Превью камеры (должно существовать ДО нажатия "Включить камеру") */}
      {uiStep === 'camera' && (
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
          <div style={{ position: 'relative', display: 'inline-block', borderRadius: 8, overflow: 'hidden', border: '1px solid #ddd' }}>
            <video
              ref={videoRef}
              style={{
                width: '640px',
                height: '480px',
                backgroundColor: '#000',
                borderRadius: '8px',
                transform: mirror ? 'scaleX(-1)' : 'none',
                display: 'block'
              }}
              playsInline
              muted
            />
            <PoseOverlaySimple video={videoRef.current} pose={currentPose} />
          </div>
        </div>
      )}

      {/* Загрузка/плеер видео: показываем под камерой ТОЛЬКО когда камера включена */}
      {uiStep === 'camera' && isActive && (
        <div style={{ marginBottom: '16px' }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', width: '100%' }}>
            {/* Левая колонка: видео + прогресс + запись */}
            <div style={{ flex: '1 1 50%', minWidth: 0 }}>
              <VideoPlayer
                onVideoLoaded={(v) => { setVideoElement(v); }}
                onVideoError={(e) => setError(e)}
                onPlay={() => { setIsVideoPlaying(true); setShowResults(false); setVideoStartedKey(k => k + 1); }}
                onPause={() => {
                  setIsVideoPlaying(false);
                  setVideoStoppedKey(k => k + 1);
                  if (comparisonResult) {
                    setLastComparisonResult(comparisonResult);
                    // Расчет баллов: 1 балл ≥50, 2 ≥70, 3 ≥90
                    const score = comparisonResult.overallScore;
                    const points = score >= 90 ? 3 : score >= 70 ? 2 : score >= 50 ? 1 : 0;
                    dispatch(addResult({
                      id: `attempt_${Date.now()}`,
                      timestamp: Date.now(),
                      overallScore: comparisonResult.overallScore,
                      hitCount: comparisonResult.hitCount,
                      missCount: comparisonResult.missCount,
                      totalCompared: comparisonResult.totalCompared,
                      passThreshold: comparisonResult.passThreshold,
                      points
                    }));
                    setShowResults(true);
                  }
                }}
                onEnded={() => {
                  setIsVideoPlaying(false);
                  setVideoStoppedKey(k => k + 1);
                  if (comparisonResult) {
                    setLastComparisonResult(comparisonResult);
                    const score = comparisonResult.overallScore;
                    const points = score >= 90 ? 3 : score >= 70 ? 2 : score >= 50 ? 1 : 0;
                    dispatch(addResult({
                      id: `attempt_${Date.now()}`,
                      timestamp: Date.now(),
                      overallScore: comparisonResult.overallScore,
                      hitCount: comparisonResult.hitCount,
                      missCount: comparisonResult.missCount,
                      totalCompared: comparisonResult.totalCompared,
                      passThreshold: comparisonResult.passThreshold,
                      points
                    }));
                    setShowResults(true);
                  }
                }}
                renderOverlay={(v) => (<PoseOverlaySimple video={v} pose={null} />)}
              />
              {/* Автозапись движений с видео */}
              <div style={{ marginTop: 12 }}>
                <VideoMovementRecorder
                  video={videoElement}
                  autoFollowVideo
                  onRecordingComplete={(rec) => {
                    console.log('Готова запись с видео:', rec);
                  }}
                />
              </div>
              {/* Прогресс/ошибки под видео */}
              <div style={{ marginTop: '12px' }}>
                {error && (
                  <div style={{
                    marginBottom: '10px',
                    padding: '10px',
                    backgroundColor: '#f8d7da',
                    borderRadius: '5px',
                    border: '1px solid #f5c6cb',
                    color: '#721c24'
                  }}>
                    {error}
                  </div>
                )}
                {isVideoPlaying && comparisonResult && (
                  <div style={{
                    padding: '12px',
                    backgroundColor: '#fff',
                    border: '1px solid #dee2e6',
                    borderRadius: '6px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span>Прогресс:</span>
                      <span>{Math.round(comparisonResult.timeProgress * 100)}%</span>
                    </div>
                    <div style={{ width: '100%', height: 10, background: '#e9ecef', borderRadius: 5, overflow: 'hidden', marginBottom: 8 }}>
                      <div style={{ width: `${comparisonResult.timeProgress * 100}%`, height: '100%', background: '#007bff', transition: 'width 0.2s ease' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Текущая точность:</span>
                      <span style={{ fontWeight: 'bold' }}>{comparisonResult.overallScore.toFixed(1)}%</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Правая колонка: результаты сравнения */}
            <div style={{ flex: '1 1 50%', minWidth: 0 }}>
              {selectedRecording && (
                <MovementComparatorComponent
                  currentPose={currentPose}
                  isCameraActive={isActive}
                  selectedRecording={selectedRecording}
                  onComparisonResult={handleComparisonResult}
                  onRecordingSelect={handleRecordingSelect}
                  autoStart
                  startKey={videoStartedKey}
                  stopKey={videoStoppedKey}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Итоговые результаты — не скрываем, если они уже есть */}
      {lastComparisonResult && (
        <div style={{
          margin: '0 auto 16px',
          maxWidth: '640px',
          padding: '12px',
          backgroundColor: '#ffffff',
          border: '1px solid #dee2e6',
          borderRadius: '6px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontWeight: 'bold' }}>Итоговая точность (последняя попытка):</span>
            <span style={{ fontWeight: 'bold' }}>{lastComparisonResult.overallScore.toFixed(1)}%</span>
          </div>
          <div style={{ width: '100%', height: 10, background: '#e9ecef', borderRadius: 5, overflow: 'hidden', marginBottom: 8 }}>
            <div style={{ width: `${lastComparisonResult.overallScore}%`, height: '100%', background: '#28a745' }} />
          </div>
          {/* Статистика попаданий/ошибок */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: 8,
            marginBottom: 8
          }}>
            <div style={{ padding: 10, background: '#f1f8e9', border: '1px solid #c5e1a5', borderRadius: 6 }}>
              <div style={{ fontSize: 12, color: '#558b2f' }}>Попадания ≥ {Math.round(lastComparisonResult.passThreshold)}%</div>
              <div style={{ fontSize: 18, fontWeight: 'bold', color: '#33691e' }}>{lastComparisonResult.hitCount}</div>
            </div>
            <div style={{ padding: 10, background: '#ffebee', border: '1px solid #ef9a9a', borderRadius: 6 }}>
              <div style={{ fontSize: 12, color: '#c62828' }}>Ошибки &lt; {Math.round(lastComparisonResult.passThreshold)}%</div>
              <div style={{ fontSize: 18, fontWeight: 'bold', color: '#b71c1c' }}>{lastComparisonResult.missCount}</div>
            </div>
            <div style={{ padding: 10, background: '#e3f2fd', border: '1px solid #90caf9', borderRadius: 6 }}>
              <div style={{ fontSize: 12, color: '#1565c0' }}>Всего кадров</div>
              <div style={{ fontSize: 18, fontWeight: 'bold', color: '#0d47a1' }}>{lastComparisonResult.totalCompared}</div>
            </div>
          </div>
          {lastComparisonResult.feedback.length > 0 && (
            <div>
              <div style={{ fontWeight: 'bold', marginBottom: 6 }}>Советы:</div>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {lastComparisonResult.feedback.map((tip, i) => (
                  <li key={i} style={{ color: '#495057' }}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Таблица результатов (глобальная) */}
      <div style={{ margin: '16px 0' }}>
        <ResultsTable />
      </div>

      {/* Модалка с таблицей результатов после завершения */}
      {showResults && lastComparisonResult && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999
        }}>
          <div style={{
            width: 'min(800px, 95vw)',
            maxHeight: '90vh',
            overflow: 'auto',
            background: '#fff',
            borderRadius: 8,
            border: '1px solid #dee2e6',
            boxShadow: '0 10px 30px rgba(0,0,0,0.2)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottom: '1px solid #eee' }}>
              <div style={{ fontSize: 18, fontWeight: 'bold' }}>📊 Итоги раунда</div>
              <button onClick={() => setShowResults(false)} style={{ padding: '6px 12px', background: '#007bff', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer' }}>Закрыть</button>
            </div>
            <div style={{ padding: 16 }}>
              {/* Сводка */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginBottom: 16 }}>
                <div style={{ padding: 10, background: '#f8f9fa', border: '1px solid #dee2e6', borderRadius: 6 }}>
                  <div style={{ fontSize: 12, color: '#495057' }}>Общая точность</div>
                  <div style={{ fontSize: 22, fontWeight: 'bold' }}>{lastComparisonResult.overallScore.toFixed(1)}%</div>
                </div>
                <div style={{ padding: 10, background: '#f8f9fa', border: '1px solid #dee2e6', borderRadius: 6 }}>
                  <div style={{ fontSize: 12, color: '#495057' }}>Порог попадания</div>
                  <div style={{ fontSize: 22, fontWeight: 'bold' }}>{Math.round(lastComparisonResult.passThreshold)}%</div>
                </div>
                <div style={{ padding: 10, background: '#f1f8e9', border: '1px solid #c5e1a5', borderRadius: 6 }}>
                  <div style={{ fontSize: 12, color: '#558b2f' }}>Попадания</div>
                  <div style={{ fontSize: 22, fontWeight: 'bold', color: '#33691e' }}>{lastComparisonResult.hitCount}</div>
                </div>
                <div style={{ padding: 10, background: '#ffebee', border: '1px solid #ef9a9a', borderRadius: 6 }}>
                  <div style={{ fontSize: 12, color: '#c62828' }}>Ошибки</div>
                  <div style={{ fontSize: 22, fontWeight: 'bold', color: '#b71c1c' }}>{lastComparisonResult.missCount}</div>
                </div>
                <div style={{ padding: 10, background: '#e3f2fd', border: '1px solid #90caf9', borderRadius: 6 }}>
                  <div style={{ fontSize: 12, color: '#1565c0' }}>Всего кадров</div>
                  <div style={{ fontSize: 22, fontWeight: 'bold', color: '#0d47a1' }}>{lastComparisonResult.totalCompared}</div>
                </div>
              </div>

              {/* Таблица по суставам (из последнего кадра) */}
              <div style={{ marginBottom: 12, fontWeight: 'bold' }}>Точность по суставам (последний кадр)</div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left', padding: '8px', borderBottom: '1px solid #dee2e6' }}>Сустав</th>
                      <th style={{ textAlign: 'right', padding: '8px', borderBottom: '1px solid #dee2e6' }}>Score, %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(lastComparisonResult.jointScores)
                      .sort((a, b) => a[1] - b[1])
                      .map(([joint, score]) => (
                        <tr key={joint}>
                          <td style={{ padding: '8px', borderBottom: '1px solid #f1f3f5' }}>{joint}</td>
                          <td style={{ padding: '8px', textAlign: 'right', borderBottom: '1px solid #f1f3f5' }}>{score.toFixed(1)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {lastComparisonResult.feedback.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <div style={{ fontWeight: 'bold', marginBottom: 6 }}>Советы по улучшению</div>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {lastComparisonResult.feedback.map((tip, i) => (
                      <li key={i} style={{ color: '#495057' }}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Камера (отображаем только на шагах select_ref/camera) */}
      {(uiStep === 'select_ref' || uiStep === 'camera') && currentPose && (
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
          <li>Нажмите "Включить камеру" и разрешите доступ к камере</li>
          <li>Встаньте перед камерой так, чтобы вас было хорошо видно</li>
          <li>Белые точки и линии показывают обнаруженный скелет</li>
          <li>Если скелет не отображается, попробуйте:
            <ul>
              <li>Улучшить освещение</li>
              <li>Встать ближе к камере</li>
              <li>Убедиться, что вы находитесь в кадре</li>
            </ul>
          </li>
          <li>Используйте переключатель "Зеркало" для удобства</li>
        </ol>
      </div>
    </div>
  );
};

export default CameraTestPage;
