import React, { useRef, useEffect, useState } from 'react';

interface PoseKeypoint {
  x: number;
  y: number;
  score: number;
  name: string;
}

interface PoseOverlayProps {
  video: HTMLVideoElement | null;
  pose: PoseKeypoint[] | null;
  perJoint?: Record<string, number>;
}

// Схема соединений суставов для MoveNet (17 ключевых точек)
const POSE_CONNECTIONS = [
  // Голова
  ['left_eye', 'right_eye'],
  ['left_eye', 'nose'],
  ['right_eye', 'nose'],
  ['left_ear', 'left_eye'],
  ['right_ear', 'right_eye'],
  
  // Торс
  ['left_shoulder', 'right_shoulder'],
  ['left_shoulder', 'left_elbow'],
  ['left_elbow', 'left_wrist'],
  ['right_shoulder', 'right_elbow'],
  ['right_elbow', 'right_wrist'],
  
  // Торс к бедрам
  ['left_shoulder', 'left_hip'],
  ['right_shoulder', 'right_hip'],
  ['left_hip', 'right_hip'],
  
  // Ноги
  ['left_hip', 'left_knee'],
  ['left_knee', 'left_ankle'],
  ['right_hip', 'right_knee'],
  ['right_knee', 'right_ankle']
];

// Функция для поиска ключевой точки по имени
const findKeypoint = (keypoints: PoseKeypoint[], name: string): PoseKeypoint | null => {
  return keypoints.find(kp => kp.name === name) || null;
};

// Функция для рисования точки
const drawPoint = (
  ctx: CanvasRenderingContext2D, 
  x: number, 
  y: number, 
  radius: number = 4
) => {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fill();
};

// Функция для рисования линии между точками
const drawLine = (
  ctx: CanvasRenderingContext2D,
  point1: PoseKeypoint,
  point2: PoseKeypoint,
  color: string = 'white',
  lineWidth: number = 2
) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(point1.x, point1.y);
  ctx.lineTo(point2.x, point2.y);
  ctx.stroke();
};

// Функция для определения цвета линии на основе ошибки
const getLineColor = (
  point1: PoseKeypoint,
  point2: PoseKeypoint,
  perJoint: Record<string, number> | undefined,
  threshold: number = 0.3
): string => {
  if (!perJoint) return 'white';
  
  // Проверяем ошибки для обеих точек соединения
  const error1 = perJoint[point1.name] || 0;
  const error2 = perJoint[point2.name] || 0;
  
  // Если любая из точек имеет ошибку выше порога, красим в красный
  if (error1 > threshold || error2 > threshold) {
    return 'red';
  }
  
  return 'white';
};

export const PoseOverlay: React.FC<PoseOverlayProps> = ({ video, pose, perJoint }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  // Синхронизация размера канваса с видео
  useEffect(() => {
    const updateCanvasSize = () => {
      if (video && canvasRef.current) {
        const rect = video.getBoundingClientRect();
        const newSize = {
          width: video.clientWidth,
          height: video.clientHeight
        };
        
        if (newSize.width !== canvasSize.width || newSize.height !== canvasSize.height) {
          setCanvasSize(newSize);
        }
      }
    };

    if (video) {
      updateCanvasSize();
      
      // Обновляем размер при изменении размера видео
      const resizeObserver = new ResizeObserver(updateCanvasSize);
      resizeObserver.observe(video);
      
      return () => {
        resizeObserver.disconnect();
      };
    }
  }, [video, canvasSize.width, canvasSize.height]);

  // Рисование позы на канвасе
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !pose || canvasSize.width === 0 || canvasSize.height === 0) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Рассчитываем масштаб и отступы на основе реального размера видеокадра
    const videoWidth = Math.max(1, video?.videoWidth || canvasSize.width);
    const videoHeight = Math.max(1, video?.videoHeight || canvasSize.height);
    const scale = Math.min(canvasSize.width / videoWidth, canvasSize.height / videoHeight);
    const offsetX = (canvasSize.width - videoWidth * scale) / 2;
    const offsetY = (canvasSize.height - videoHeight * scale) / 2;

    const mapX = (x: number) => offsetX + x * scale;
    const mapY = (y: number) => offsetY + y * scale;

    // Очищаем канвас
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Устанавливаем стили
    ctx.fillStyle = 'white';
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Фильтруем точки с достаточным score (минимум 0.3)
    const validKeypoints = pose.filter(kp => kp.score > 0.3);

    // Рисуем соединения между суставами
    POSE_CONNECTIONS.forEach(([name1, name2]) => {
      const point1 = findKeypoint(validKeypoints, name1);
      const point2 = findKeypoint(validKeypoints, name2);

      if (point1 && point2) {
        const color = getLineColor(point1, point2, perJoint);
        // Преобразуем координаты в пространство канваса
        drawLine(
          ctx,
          { ...point1, x: mapX(point1.x), y: mapY(point1.y) },
          { ...point2, x: mapX(point2.x), y: mapY(point2.y) },
          color
        );
      }
    });

    // Рисуем точки суставов
    validKeypoints.forEach(keypoint => {
      drawPoint(ctx, mapX(keypoint.x), mapY(keypoint.y));
    });

  }, [pose, perJoint, canvasSize]);

  if (!video) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      width={canvasSize.width}
      height={canvasSize.height}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        pointerEvents: 'none',
        zIndex: 10,
        transform: video?.style.transform || 'none'
      }}
    />
  );
};
