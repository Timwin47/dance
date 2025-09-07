// Динамический импорт для обработки ошибок
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let tf: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let poseDetection: any = null;

// Функция для безопасной загрузки TensorFlow
const loadTensorFlow = async () => {
  if (tf && poseDetection) return { tf, poseDetection };
  
  try {
    tf = await import('@tensorflow/tfjs');
    await import('@tensorflow/tfjs-backend-webgl');
    poseDetection = await import('@tensorflow-models/pose-detection');
    
    return { tf, poseDetection };
  } catch (error) {
    console.error('Failed to load TensorFlow:', error);
    throw new Error('TensorFlow не может быть загружен. Проверьте подключение к интернету.');
  }
};

export type PoseKeypoint = {
  x: number;
  y: number;
  score: number;
  name: string;
}

interface PoseDetector {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  estimate(video: HTMLVideoElement): Promise<any[]>;
  ready: boolean;
}

let detector: PoseDetector | null = null;

export const initMoveNet = async (modelType: 'Lightning' | 'Thunder' = 'Lightning'): Promise<void> => {
  try {
    // Загружаем TensorFlow
    const { tf: tfModule, poseDetection: poseDetectionModule } = await loadTensorFlow();
    
    // Устанавливаем backend WebGL
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (tfModule as any).setBackend('webgl');
    
    // Ждем готовности TensorFlow
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (tfModule as any).ready();
    
    // Создаем детектор MoveNet
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    detector = await (poseDetectionModule as any).createDetector(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (poseDetectionModule as any).SupportedModels.MoveNet,
      {
        modelType: modelType === 'Lightning' 
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ? (poseDetectionModule as any).movenet.modelType.SINGLEPOSE_LIGHTNING
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          : (poseDetectionModule as any).movenet.modelType.SINGLEPOSE_THUNDER
      }
    );
    
    console.log(`MoveNet ${modelType} model initialized successfully`);
  } catch (error) {
    console.error('Failed to initialize MoveNet:', error);
    throw new Error(`MoveNet initialization failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const estimate = async (video: HTMLVideoElement): Promise<any | null> => {
  if (!detector) {
    throw new Error('MoveNet detector not initialized. Call initMoveNet() first.');
  }

  if (!detector.ready) {
    throw new Error('MoveNet detector is not ready');
  }

  try {
    const poses = await detector.estimate(video);
    return poses.length > 0 ? poses[0] : null;
  } catch (error) {
    console.error('Failed to estimate pose:', error);
    throw new Error(`Pose estimation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const toKeypoints = (pose: any | null): PoseKeypoint[] => {
  if (!pose || !pose.keypoints) {
    return [];
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return pose.keypoints.map((keypoint: any) => ({
    x: keypoint.x,
    y: keypoint.y,
    score: keypoint.score || 0,
    name: getKeypointName(keypoint.name)
  }));
};

// Функция для нормализации названий ключевых точек
const getKeypointName = (name: string): string => {
  const nameMap: Record<string, string> = {
    'nose': 'nose',
    'left_eye': 'left_eye',
    'right_eye': 'right_eye',
    'left_ear': 'left_ear',
    'right_ear': 'right_ear',
    'left_shoulder': 'left_shoulder',
    'right_shoulder': 'right_shoulder',
    'left_elbow': 'left_elbow',
    'right_elbow': 'right_elbow',
    'left_wrist': 'left_wrist',
    'right_wrist': 'right_wrist',
    'left_hip': 'left_hip',
    'right_hip': 'right_hip',
    'left_knee': 'left_knee',
    'right_knee': 'right_knee',
    'left_ankle': 'left_ankle',
    'right_ankle': 'right_ankle'
  };

  return nameMap[name] || name.toLowerCase();
};
