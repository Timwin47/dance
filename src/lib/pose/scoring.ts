// Веса суставов для вычисления похожести поз
export const JOINT_WEIGHTS: Record<string, number> = {
  // Основные суставы (вес 1.0)
  'left_shoulder': 1.0,
  'right_shoulder': 1.0,
  'left_elbow': 1.0,
  'right_elbow': 1.0,
  'left_knee': 1.0,
  'right_knee': 1.0,
  'left_hip': 1.0,
  'right_hip': 1.0,
  
  // Конечности (вес 0.5)
  'left_wrist': 0.5,
  'right_wrist': 0.5,
  'left_ankle': 0.5,
  'right_ankle': 0.5
};

// Функция для вычисления угловой ошибки между двумя позами
export function angularError(
  a: Record<string, number>, 
  b: Record<string, number>
): { perJoint: Record<string, number>, weighted: number } {
  const perJoint: Record<string, number> = {};
  let weightedSum = 0;
  let totalWeight = 0;

  // Получаем все уникальные ключи из обеих поз
  const allKeys = new Set([...Object.keys(a), ...Object.keys(b)]);

  for (const joint of allKeys) {
    const angleA = a[joint];
    const angleB = b[joint];
    const weight = JOINT_WEIGHTS[joint] || 0;

    // Пропускаем суставы, которые отсутствуют в одной из поз или не имеют веса
    if (angleA === undefined || angleB === undefined || weight === 0) {
      continue;
    }

    // Вычисляем ошибку для данного сустава: |a - b| / 180
    const error = Math.abs(angleA - angleB) / 180;
    perJoint[joint] = error;

    // Добавляем к взвешенной сумме
    weightedSum += error * weight;
    totalWeight += weight;
  }

  // Вычисляем итоговую взвешенную ошибку: sum(err[j] * w[j]) / sum(w)
  const weighted = totalWeight > 0 ? weightedSum / totalWeight : 0;

  return { perJoint, weighted };
}

// Функция для преобразования взвешенной ошибки в оценку (0-100)
export function toScore(weightedError: number): number {
  // clamp(100 - weighted * 100, 0, 100)
  const score = 100 - weightedError * 100;
  return Math.max(0, Math.min(100, score));
}

// Дополнительная функция для удобства - полная оценка похожести
export function calculateSimilarity(
  currentPose: Record<string, number>,
  referencePose: Record<string, number>
): { score: number, perJoint: Record<string, number>, weightedError: number } {
  const { perJoint, weighted } = angularError(currentPose, referencePose);
  const score = toScore(weighted);
  
  return {
    score,
    perJoint,
    weightedError: weighted
  };
}

// Функция для генерации подсказок на основе ошибок суставов
export function tipFromErrors(perJoint: Record<string, number>): string[] {
  const tips: string[] = [];
  const threshold = 0.4;
  
  // Проверяем локти
  const leftElbowError = perJoint['left_elbow'] || 0;
  const rightElbowError = perJoint['right_elbow'] || 0;
  if (leftElbowError > threshold || rightElbowError > threshold) {
    tips.push("Подними локти");
  }
  
  // Проверяем плечи
  const leftShoulderError = perJoint['left_shoulder'] || 0;
  const rightShoulderError = perJoint['right_shoulder'] || 0;
  if (leftShoulderError > threshold || rightShoulderError > threshold) {
    tips.push("Выпрями плечи/расправь корпус");
  }
  
  // Проверяем колени
  const leftKneeError = perJoint['left_knee'] || 0;
  const rightKneeError = perJoint['right_knee'] || 0;
  if (leftKneeError > threshold || rightKneeError > threshold) {
    tips.push("Сгиб коленей неверный");
  }
  
  // Сортируем подсказки по максимальной ошибке в группе
  const tipErrors = [
    { tip: "Подними локти", error: Math.max(leftElbowError, rightElbowError) },
    { tip: "Выпрями плечи/расправь корпус", error: Math.max(leftShoulderError, rightShoulderError) },
    { tip: "Сгиб коленей неверный", error: Math.max(leftKneeError, rightKneeError) }
  ];
  
  // Фильтруем только те подсказки, которые превышают порог
  const validTips = tipErrors
    .filter(item => item.error > threshold)
    .sort((a, b) => b.error - a.error) // Сортируем по убыванию ошибок
    .slice(0, 3) // Берем максимум 3 подсказки
    .map(item => item.tip);
  
  return validTips;
}
