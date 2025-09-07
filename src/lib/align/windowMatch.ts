import { angularError } from '../pose/scoring';

export interface WindowMatchResult {
  index: number;
  error: number;
  perJoint: Record<string, number>;
}

// Функция для вычисления средних углов в окне
function computeWindowAverage(
  ref: { angles: Record<string, number> }[], 
  startIndex: number, 
  windowSize: number
): Record<string, number> {
  const averages: Record<string, number> = {};
  const jointCounts: Record<string, number> = {};
  
  // Проходим по всем кадрам в окне
  for (let i = startIndex; i < startIndex + windowSize && i < ref.length; i++) {
    const frame = ref[i];
    
    // Суммируем углы по каждому суставу
    Object.entries(frame.angles).forEach(([joint, angle]) => {
      if (averages[joint] === undefined) {
        averages[joint] = 0;
        jointCounts[joint] = 0;
      }
      averages[joint] += angle;
      jointCounts[joint]++;
    });
  }
  
  // Вычисляем средние значения
  Object.keys(averages).forEach(joint => {
    if (jointCounts[joint] > 0) {
      averages[joint] = averages[joint] / jointCounts[joint];
    }
  });
  
  return averages;
}

// Функция для поиска лучшего совпадения по скользящему окну
export function bestWindowMatch(
  ref: { angles: Record<string, number> }[],
  live: Record<string, number>,
  windowSize: number
): WindowMatchResult {
  if (ref.length === 0) {
    throw new Error('Reference data is empty');
  }
  
  if (windowSize <= 0) {
    throw new Error('Window size must be positive');
  }
  
  if (windowSize > ref.length) {
    throw new Error('Window size cannot be larger than reference data length');
  }
  
  let bestIndex = 0;
  let bestError = Infinity;
  let bestPerJoint: Record<string, number> = {};
  
  // Проходим по всем возможным позициям окна
  for (let i = 0; i <= ref.length - windowSize; i++) {
    try {
      // Вычисляем средние углы для текущего окна
      const windowAverage = computeWindowAverage(ref, i, windowSize);
      
      // Вычисляем ошибку между live позой и средними углами окна
      const { perJoint, weighted } = angularError(live, windowAverage);
      
      // Обновляем лучший результат, если нашли меньшую ошибку
      if (weighted < bestError) {
        bestError = weighted;
        bestIndex = i;
        bestPerJoint = perJoint;
      }
      
    } catch (error) {
      // Пропускаем окна с ошибками
      console.warn(`Error processing window at index ${i}:`, error);
      continue;
    }
  }
  
  // Если не нашли ни одного валидного окна
  if (bestError === Infinity) {
    throw new Error('No valid windows found for matching');
  }
  
  return {
    index: bestIndex,
    error: bestError,
    perJoint: bestPerJoint
  };
}

// Дополнительная функция для получения информации об окне
export function getWindowInfo(
  ref: { angles: Record<string, number> }[],
  index: number,
  windowSize: number
): { startFrame: number, endFrame: number, averageAngles: Record<string, number> } {
  const startFrame = index;
  const endFrame = Math.min(index + windowSize - 1, ref.length - 1);
  const averageAngles = computeWindowAverage(ref, index, windowSize);
  
  return {
    startFrame,
    endFrame,
    averageAngles
  };
}

// Функция для поиска нескольких лучших совпадений (топ-N)
export function topWindowMatches(
  ref: { angles: Record<string, number> }[],
  live: Record<string, number>,
  windowSize: number,
  topN: number = 3
): WindowMatchResult[] {
  const results: WindowMatchResult[] = [];
  
  for (let i = 0; i <= ref.length - windowSize; i++) {
    try {
      const windowAverage = computeWindowAverage(ref, i, windowSize);
      const { perJoint, weighted } = angularError(live, windowAverage);
      
      results.push({
        index: i,
        error: weighted,
        perJoint
      });
      
    } catch (error) {
      console.warn(`Error processing window at index ${i}:`, error);
      continue;
    }
  }
  
  // Сортируем по ошибке (меньше = лучше) и возвращаем топ-N
  return results
    .sort((a, b) => a.error - b.error)
    .slice(0, topN);
}
