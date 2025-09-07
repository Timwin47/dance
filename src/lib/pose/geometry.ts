import type { PoseKeypoint } from './movenet';

export interface NormalizedPoint {
  x: number;
  y: number;
  score: number;
}

// Функция для поиска ключевой точки по имени
const findKeypoint = (keypoints: PoseKeypoint[], name: string): PoseKeypoint | null => {
  return keypoints.find(kp => kp.name === name) || null;
};

// Функция для вычисления расстояния между двумя точками
const distance = (a: NormalizedPoint, b: NormalizedPoint): number => {
  return Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2));
};

// Функция для нормализации ключевых точек
export const normalize = (keypoints: PoseKeypoint[]): NormalizedPoint[] => {
  // Находим точки бедер для определения центра
  const leftHip = findKeypoint(keypoints, 'left_hip');
  const rightHip = findKeypoint(keypoints, 'right_hip');
  
  if (!leftHip || !rightHip) {
    console.warn('Hip keypoints not found, using default normalization');
    return keypoints.map(kp => ({ x: kp.x, y: kp.y, score: kp.score }));
  }

  // Вычисляем центр (средняя точка между бедрами)
  const centerX = (leftHip.x + rightHip.x) / 2;
  const centerY = (leftHip.y + rightHip.y) / 2;

  // Находим точки плеч для определения масштаба
  const leftShoulder = findKeypoint(keypoints, 'left_shoulder');
  const rightShoulder = findKeypoint(keypoints, 'right_shoulder');
  
  let scale = 1;
  if (leftShoulder && rightShoulder) {
    const shoulderDistance = distance(
      { x: leftShoulder.x, y: leftShoulder.y, score: leftShoulder.score },
      { x: rightShoulder.x, y: rightShoulder.y, score: rightShoulder.score }
    );
    scale = Math.max(1, shoulderDistance);
  }

  // Нормализуем все точки
  return keypoints.map(kp => ({
    x: (kp.x - centerX) / scale,
    y: (kp.y - centerY) / scale,
    score: kp.score
  }));
};

// Функция для вычисления угла ABC в градусах (0..180)
export const angle = (a: NormalizedPoint, b: NormalizedPoint, c: NormalizedPoint): number => {
  // Векторы BA и BC
  const baX = a.x - b.x;
  const baY = a.y - b.y;
  const bcX = c.x - b.x;
  const bcY = c.y - b.y;

  // Скалярное произведение
  const dotProduct = baX * bcX + baY * bcY;

  // Длины векторов
  const baLength = Math.sqrt(baX * baX + baY * baY);
  const bcLength = Math.sqrt(bcX * bcX + bcY * bcY);

  // Проверка на деление на ноль
  if (baLength === 0 || bcLength === 0) {
    return 0;
  }

  // Косинус угла
  const cosAngle = dotProduct / (baLength * bcLength);
  
  // Ограничиваем значение косинуса в диапазоне [-1, 1]
  const clampedCos = Math.max(-1, Math.min(1, cosAngle));
  
  // Преобразуем в градусы
  const angleRad = Math.acos(clampedCos);
  const angleDeg = (angleRad * 180) / Math.PI;
  
  return angleDeg;
};

// Функция для вычисления углов суставов
export const computeJointAngles = (norm: NormalizedPoint[], keypoints: PoseKeypoint[]): Record<string, number> => {
  const result: Record<string, number> = {};

  // Создаем карту точек по именам для быстрого поиска
  const pointMap: Record<string, NormalizedPoint> = {};
  
  // Сопоставляем нормализованные точки с исходными keypoints по индексу
  norm.forEach((point, index) => {
    if (keypoints[index]) {
      pointMap[keypoints[index].name] = point;
    }
  });

  // Функция для безопасного получения точки
  const getPoint = (name: string): NormalizedPoint | null => {
    return pointMap[name] || null;
  };

  // Вычисляем углы для локтей
  const leftElbow = getPoint('left_elbow');
  const leftShoulder = getPoint('left_shoulder');
  const leftWrist = getPoint('left_wrist');
  if (leftElbow && leftShoulder && leftWrist) {
    result.left_elbow = angle(leftShoulder, leftElbow, leftWrist);
  }

  const rightElbow = getPoint('right_elbow');
  const rightShoulder = getPoint('right_shoulder');
  const rightWrist = getPoint('right_wrist');
  if (rightElbow && rightShoulder && rightWrist) {
    result.right_elbow = angle(rightShoulder, rightElbow, rightWrist);
  }

  // Вычисляем углы для плеч
  const leftHip = getPoint('left_hip');
  const rightHip = getPoint('right_hip');
  if (leftShoulder && leftElbow && leftHip) {
    result.left_shoulder = angle(leftElbow, leftShoulder, leftHip);
  }
  if (rightShoulder && rightElbow && rightHip) {
    result.right_shoulder = angle(rightElbow, rightShoulder, rightHip);
  }

  // Вычисляем углы для коленей
  const leftKnee = getPoint('left_knee');
  const leftAnkle = getPoint('left_ankle');
  if (leftHip && leftKnee && leftAnkle) {
    result.left_knee = angle(leftHip, leftKnee, leftAnkle);
  }

  const rightKnee = getPoint('right_knee');
  const rightAnkle = getPoint('right_ankle');
  if (rightHip && rightKnee && rightAnkle) {
    result.right_knee = angle(rightHip, rightKnee, rightAnkle);
  }

  // Вычисляем углы для бедер
  const nose = getPoint('nose');
  if (nose && leftShoulder && leftHip) {
    result.left_hip = angle(nose, leftHip, leftKnee || leftHip);
  }
  if (nose && rightShoulder && rightHip) {
    result.right_hip = angle(nose, rightHip, rightKnee || rightHip);
  }

  return result;
};
