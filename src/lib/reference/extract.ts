import { estimate, initMoveNet } from '../pose/movenet';
import { normalize, computeJointAngles } from '../pose/geometry';
import type { PoseKeypoint } from '../pose/movenet';

export interface ReferenceFrame {
  angles: Record<string, number>;
}

export interface ReferenceData {
  fps: number;
  frames: ReferenceFrame[];
}

// Функция для извлечения эталонных данных из видео
export async function extractReference(
  video: HTMLVideoElement, 
  opts: { fps?: number } = {}
): Promise<ReferenceData> {
  const fps = opts.fps || 30;
  const frameInterval = 1 / fps; // Шаг по времени в секундах
  const frames: ReferenceFrame[] = [];
  
  // Сохраняем исходное время видео
  const originalTime = video.currentTime;
  const duration = video.duration;
  
  if (isNaN(duration) || duration <= 0) {
    throw new Error('Video duration is invalid or not loaded');
  }

  console.log(`Extracting reference data from video (${duration.toFixed(2)}s at ${fps} FPS)`);
  
  // Инициализируем MoveNet перед извлечением
  console.log('Initializing MoveNet...');
  try {
    await initMoveNet('Lightning');
    console.log('MoveNet initialized successfully');
  } catch (error) {
    console.error('Failed to initialize MoveNet:', error);
    throw new Error(`MoveNet initialization failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
  
  try {
    // Проходим по видео с заданным интервалом
    for (let time = 0; time < duration; time += frameInterval) {
      // Устанавливаем время видео
      video.currentTime = time;
      
      // Ждем, пока видео обновится (с таймаутом)
      await waitForVideoSeek(video, time);
      
      // Небольшая дополнительная задержка для стабилизации
      await new Promise(resolve => setTimeout(resolve, 50));
      
      // Пропускаем кадры, если видео не готово
      if (video.readyState < 2) { // HAVE_CURRENT_DATA
        console.warn(`Skipping frame at ${time.toFixed(2)}s - video not ready (readyState: ${video.readyState})`);
        continue;
      }
      
      // Дополнительная проверка готовности видео
      if (video.paused || video.ended) {
        console.warn(`Skipping frame at ${time.toFixed(2)}s - video paused or ended`);
        continue;
      }
      
      try {
        // Получаем позу из текущего кадра
        const pose = await estimate(video);
        
        if (!pose || !pose.keypoints) {
          console.warn(`No pose detected at ${time.toFixed(2)}s - skipping frame`);
          continue;
        }
        
        // Проверяем количество ключевых точек
        const keypoints = pose.keypoints as PoseKeypoint[];
        console.log(`Frame at ${time.toFixed(2)}s: ${keypoints.length} keypoints detected`);
        
        // Нормализуем ключевые точки
        const normalizedPoints = normalize(keypoints);
        
        // Вычисляем углы суставов
        const angles = computeJointAngles(normalizedPoints, keypoints);
        
        // Проверяем, что есть хотя бы один угол
        if (Object.keys(angles).length === 0) {
          console.warn(`No joint angles computed at ${time.toFixed(2)}s - skipping frame`);
          continue;
        }
        
        // Сохраняем кадр
        frames.push({ angles });
        
        console.log(`✅ Processed frame at ${time.toFixed(2)}s - ${Object.keys(angles).length} joints`);
        
      } catch (error) {
        console.warn(`Error processing frame at ${time.toFixed(2)}s:`, error);
        continue;
      }
    }
    
    console.log(`Extraction complete: ${frames.length} frames extracted`);
    
    if (frames.length === 0) {
      throw new Error('No valid frames extracted from video. Возможные причины:\n1. В видео нет людей\n2. Плохое освещение\n3. Человек слишком далеко от камеры\n4. TensorFlow не может загрузиться\n\nПопробуйте:\n- Видео с четко видимым человеком\n- Хорошее освещение\n- Человек занимает большую часть кадра');
    }
    
    return {
      fps,
      frames
    };
    
  } finally {
    // Восстанавливаем исходное время видео
    video.currentTime = originalTime;
  }
}

// Вспомогательная функция для ожидания обновления видео
function waitForVideoSeek(video: HTMLVideoElement, targetTime: number): Promise<void> {
  return new Promise((resolve) => {
    let attempts = 0;
    const maxAttempts = 50; // Максимум 500мс ожидания
    
    const checkTime = () => {
      attempts++;
      
      // Проверяем, что время видео достаточно близко к целевому
      if (Math.abs(video.currentTime - targetTime) < 0.1) {
        resolve();
        return;
      }
      
      // Если превышен лимит попыток, продолжаем без ожидания
      if (attempts >= maxAttempts) {
        console.warn(`Video seek timeout at ${targetTime.toFixed(2)}s, continuing anyway`);
        resolve();
        return;
      }
      
      // Ждем немного и проверяем снова
      setTimeout(checkTime, 10);
    };
    
    // Начинаем проверку
    checkTime();
  });
}

// Дополнительная функция для предварительного просмотра извлеченных данных
export function previewReferenceData(data: ReferenceData): void {
  console.log('Reference Data Preview:');
  console.log(`- FPS: ${data.fps}`);
  console.log(`- Total frames: ${data.frames.length}`);
  console.log(`- Duration: ${(data.frames.length / data.fps).toFixed(2)}s`);
  
  if (data.frames.length > 0) {
    const firstFrame = data.frames[0];
    console.log(`- Joints in first frame: ${Object.keys(firstFrame.angles).join(', ')}`);
    
    // Показываем статистику по углам
    const allJoints = new Set<string>();
    data.frames.forEach(frame => {
      Object.keys(frame.angles).forEach(joint => allJoints.add(joint));
    });
    console.log(`- All detected joints: ${Array.from(allJoints).join(', ')}`);
  }
}
