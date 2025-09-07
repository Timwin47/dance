import React, { useEffect, useRef, useState } from 'react';
import type { PoseKeypoint } from './movenet-simple';

interface PoseOverlaySimpleProps {
  video: HTMLVideoElement | null;
  pose: PoseKeypoint[] | null;
  onCanvasRef?: (canvas: HTMLCanvasElement | null) => void;
}

const PoseOverlaySimple: React.FC<PoseOverlaySimpleProps> = ({ video, pose, onCanvasRef }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  // Синхронизация размера канваса с видео
  useEffect(() => {
    const updateCanvasSize = () => {
      if (video && canvasRef.current) {
        // Не обновляем нулевые размеры, чтобы избежать 0x0 мерцаний
        const width = Math.max(1, video.clientWidth || 0);
        const height = Math.max(1, video.clientHeight || 0);
        const newSize = { width, height };
        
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
    if (!canvas || !pose || pose.length === 0 || canvasSize.width <= 0 || canvasSize.height <= 0) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Рассчитываем масштаб и отступы с учетом реального размера видеокадра (letterbox/pillarbox)
    const videoWidth = Math.max(1, video?.videoWidth || canvasSize.width);
    const videoHeight = Math.max(1, video?.videoHeight || canvasSize.height);
    const scale = Math.min(canvasSize.width / videoWidth, canvasSize.height / videoHeight);
    const offsetX = (canvasSize.width - videoWidth * scale) / 2;
    const offsetY = (canvasSize.height - videoHeight * scale) / 2;

    const mapX = (x: number) => offsetX + x * scale;
    const mapY = (y: number) => offsetY + y * scale;

    // Очистка канваса
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Рисование скелета
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 3;
    ctx.fillStyle = 'white';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Соединения между точками (скелет) - правильная схема MoveNet
    const connections = [
      // Голова
      [0, 1], [0, 2], [1, 3], [2, 4], [3, 4],
      // Торс
      [5, 6], [5, 7], [6, 8], [7, 9], [8, 10], [9, 11],
      // Левая рука
      [5, 7], [7, 9], [9, 11],
      // Правая рука
      [6, 8], [8, 10], [10, 12],
      // Торс
      [5, 11], [6, 12], [11, 12],
      // Левая нога
      [11, 13], [13, 15],
      // Правая нога
      [12, 14], [14, 16]
    ];

    // Рисование линий (с преобразованием координат в пространство канваса)
    connections.forEach(([startIdx, endIdx]) => {
      if (startIdx < pose.length && endIdx < pose.length) {
        const start = pose[startIdx];
        const end = pose[endIdx];
        
        if (start.score > 0.3 && end.score > 0.3) {
          ctx.beginPath();
          ctx.moveTo(mapX(start.x), mapY(start.y));
          ctx.lineTo(mapX(end.x), mapY(end.y));
          ctx.stroke();
        }
      }
    });

    // Рисование точек (с преобразованием координат)
    pose.forEach((point) => {
      if (point.score > 0.3) {
        ctx.beginPath();
        ctx.arc(mapX(point.x), mapY(point.y), 5, 0, 2 * Math.PI);
        ctx.fill();
      }
    });

  }, [pose, canvasSize]);

  // Передаем canvas ref родительскому компоненту
  useEffect(() => {
    if (onCanvasRef) {
      onCanvasRef(canvasRef.current);
    }
  }, [onCanvasRef]);

  if (!video) return null;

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
        transform: video.style.transform || 'none' // Синхронизация с зеркальным отображением видео
      }}
    />
  );
};

export default PoseOverlaySimple;
