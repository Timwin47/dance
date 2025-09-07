// Упрощенная версия MoveNet для теста камеры
// Не зависит от основной системы

export type PoseKeypoint = {
  x: number;
  y: number;
  score: number;
  name: string;
};

let detector: any = null;
let tf: any = null;
let poseDetection: any = null;

// Инициализация TensorFlow и MoveNet
export async function initMoveNetSimple(): Promise<void> {
  try {
    console.log('Loading TensorFlow...');
    
    // Динамический импорт TensorFlow
    tf = await import('@tensorflow/tfjs');
    await tf.ready();
    
    // Установка WebGL бэкенда
    await import('@tensorflow/tfjs-backend-webgl');
    tf.setBackend('webgl');
    
    console.log('TensorFlow loaded successfully');
    
    // Динамический импорт pose detection
    poseDetection = await import('@tensorflow-models/pose-detection');
    
    // Создание детектора
    detector = await poseDetection.createDetector(poseDetection.SupportedModels.MoveNet, {
      modelType: poseDetection.movenet.SINGLEPOSE_LIGHTNING
    });
    
    console.log('MoveNet initialized successfully');
  } catch (error) {
    console.error('Failed to initialize MoveNet:', error);
    throw new Error(`MoveNet initialization failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

// Оценка позы
export async function estimatePose(video: HTMLVideoElement): Promise<any | null> {
  if (!detector) {
    throw new Error('MoveNet not initialized');
  }
  
  try {
    const poses = await detector.estimatePoses(video);
    return poses && poses.length > 0 ? poses[0] : null;
  } catch (error) {
    console.error('Error estimating pose:', error);
    return null;
  }
}

// Конвертация позы в ключевые точки
export function toKeypoints(pose: any | null): PoseKeypoint[] {
  if (!pose || !pose.keypoints) {
    return [];
  }
  
  const keypointNames = [
    'nose', 'left_eye', 'right_eye', 'left_ear', 'right_ear',
    'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow',
    'left_wrist', 'right_wrist', 'left_hip', 'right_hip',
    'left_knee', 'right_knee', 'left_ankle', 'right_ankle'
  ];
  
  return pose.keypoints.map((kp: any, index: number) => ({
    x: kp.x,
    y: kp.y,
    score: kp.score || 0,
    name: keypointNames[index] || `point_${index}`
  }));
}

// Очистка ресурсов
export function cleanup(): void {
  if (detector) {
    detector.dispose();
    detector = null;
  }
  if (tf) {
    tf.disposeVariables();
  }
}
