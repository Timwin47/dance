import type { PoseKeypoint } from '../../camera-test/movenet-simple';
import type { MovementFrame, MovementRecording } from './recording';

export interface ComparisonResult {
  overallScore: number; // 0-100
  frameScore: number; // 0-100 для текущего кадра
  jointScores: Record<string, number>; // Оценка для каждого сустава
  isGoodPose: boolean; // true если поза достаточно точная
  feedback: string[]; // Советы для улучшения
  timeProgress: number; // Прогресс по времени (0-1)
  currentFrameIndex: number;
  totalFrames: number;
  // Новые поля статистики по попаданиям/ошибкам
  hitCount: number; // количество кадров-попаданий ≥ порога
  missCount: number; // количество кадров-ошибок < порога
  totalCompared: number; // всего учтённых кадров
  passThreshold: number; // текущий порог (в процентах 0-100)
}

export interface ComparisonConfig {
  threshold: number; // Минимальный score для валидной точки (0-1)
  tolerance: number; // Допустимое отклонение в пикселях
  timeWindow: number; // Окно времени для поиска ближайшего кадра (мс)
  minScoreForGoodPose: number; // Минимальный общий score для "хорошей" позы
}

export class MovementComparator {
  private referenceRecording: MovementRecording | null = null;
  private config: ComparisonConfig;
  private currentFrameIndex: number = 0;
  private startTime: number = 0;
  private isComparing: boolean = false;
  private hitCount: number = 0;
  private missCount: number = 0;
  private totalCompared: number = 0;

  constructor(config: Partial<ComparisonConfig> = {}) {
    this.config = {
      threshold: 0.3,
      tolerance: 30, // 30 пикселей
      timeWindow: 200, // 200мс
      minScoreForGoodPose: 70,
      ...config
    };
  }

  loadReferenceRecording(recording: MovementRecording): void {
    this.referenceRecording = recording;
    this.currentFrameIndex = 0;
    console.log(`📚 Загружена эталонная запись: ${recording.name} (${recording.totalFrames} кадров)`);
  }

  startComparison(): void {
    if (!this.referenceRecording) {
      throw new Error('Эталонная запись не загружена');
    }
    
    this.isComparing = true;
    this.startTime = Date.now();
    this.currentFrameIndex = 0;
    // Сбрасываем статистику
    this.hitCount = 0;
    this.missCount = 0;
    this.totalCompared = 0;
    console.log('🎯 Начато сравнение движений');
  }

  stopComparison(): void {
    this.isComparing = false;
    console.log('⏹️ Сравнение остановлено');
  }

  compareCurrentPose(currentKeypoints: PoseKeypoint[]): ComparisonResult | null {
    if (!this.isComparing || !this.referenceRecording || currentKeypoints.length === 0) {
      return null;
    }

    const currentTime = Date.now() - this.startTime;
    const referenceFrame = this.findReferenceFrame(currentTime);
    
    if (!referenceFrame) {
      return {
        overallScore: 0,
        frameScore: 0,
        jointScores: {},
        isGoodPose: false,
        feedback: ['Эталонное движение не найдено для текущего времени'],
        timeProgress: currentTime / this.referenceRecording.duration,
        currentFrameIndex: this.currentFrameIndex,
        totalFrames: this.referenceRecording.totalFrames,
        hitCount: this.hitCount,
        missCount: this.missCount,
        totalCompared: this.totalCompared,
        passThreshold: this.config.minScoreForGoodPose
      };
    }

    const comparison = this.compareKeypoints(currentKeypoints, referenceFrame.keypoints);
    // Обновляем статистику
    if (comparison.frameScore >= 0 || comparison.overallScore >= 0) {
      // Считаем кадр, если сравнение состоялось
      const frameScore = comparison.frameScore;
      const isHit = frameScore >= this.config.minScoreForGoodPose;
      this.totalCompared += 1;
      if (isHit) this.hitCount += 1; else this.missCount += 1;
    }
    
    return {
      ...comparison,
      timeProgress: currentTime / this.referenceRecording.duration,
      currentFrameIndex: this.currentFrameIndex,
      totalFrames: this.referenceRecording.totalFrames,
      hitCount: this.hitCount,
      missCount: this.missCount,
      totalCompared: this.totalCompared,
      passThreshold: this.config.minScoreForGoodPose
    };
  }

  private findReferenceFrame(currentTime: number): MovementFrame | null {
    if (!this.referenceRecording) return null;

    // Ищем ближайший кадр по времени
    let closestFrame = this.referenceRecording.frames[0];
    let minTimeDiff = Math.abs(currentTime - closestFrame.timestamp);

    for (const frame of this.referenceRecording.frames) {
      const timeDiff = Math.abs(currentTime - frame.timestamp);
      if (timeDiff < minTimeDiff) {
        minTimeDiff = timeDiff;
        closestFrame = frame;
      }
    }

    // Если разница во времени слишком большая, возвращаем null
    if (minTimeDiff > this.config.timeWindow) {
      return null;
    }

    this.currentFrameIndex = closestFrame.frameNumber;
    return closestFrame;
  }

  private compareKeypoints(current: PoseKeypoint[], reference: PoseKeypoint[]): Omit<ComparisonResult, 'timeProgress' | 'currentFrameIndex' | 'totalFrames'> {
    const jointScores: Record<string, number> = {};
    let totalScore = 0;
    let validJoints = 0;
    const feedback: string[] = [];

    // Сравниваем каждую точку
    for (let i = 0; i < Math.min(current.length, reference.length); i++) {
      const currentPoint = current[i];
      const referencePoint = reference[i];

      // Пропускаем точки с низким score
      if (currentPoint.score < this.config.threshold || referencePoint.score < this.config.threshold) {
        jointScores[currentPoint.name] = 0;
        continue;
      }

      // Вычисляем расстояние между точками
      const distance = Math.sqrt(
        Math.pow(currentPoint.x - referencePoint.x, 2) + 
        Math.pow(currentPoint.y - referencePoint.y, 2)
      );

      // Вычисляем score (100% если расстояние = 0, 0% если расстояние > tolerance)
      const jointScore = Math.max(0, 100 - (distance / this.config.tolerance) * 100);
      jointScores[currentPoint.name] = jointScore;

      totalScore += jointScore;
      validJoints++;

      // Добавляем обратную связь для проблемных суставов
      if (jointScore < 50) {
        feedback.push(`${currentPoint.name}: слишком далеко от эталона`);
      }
    }

    const frameScore = validJoints > 0 ? totalScore / validJoints : 0;
    const overallScore = frameScore; // В будущем можно добавить усреднение по времени

    // Общая обратная связь
    if (frameScore < 30) {
      feedback.push('Попробуйте встать в исходную позицию');
    } else if (frameScore < 60) {
      feedback.push('Хорошо! Попробуйте точнее повторить движение');
    } else if (frameScore >= 80) {
      feedback.push('Отлично! Движение выполняется очень точно');
    }

    return {
      overallScore,
      frameScore,
      jointScores,
      isGoodPose: frameScore >= this.config.minScoreForGoodPose,
      feedback
    };
  }

  isCurrentlyComparing(): boolean {
    return this.isComparing;
  }

  getReferenceRecording(): MovementRecording | null {
    return this.referenceRecording;
  }

  // Порог попадания по общему score (0-100)
  setPassThreshold(thresholdPercent: number): void {
    const clamped = Math.max(0, Math.min(100, thresholdPercent));
    this.config.minScoreForGoodPose = clamped;
  }

  getPassThreshold(): number {
    return this.config.minScoreForGoodPose;
  }
}

// Утилиты для анализа движений
export class MovementAnalyzer {
  static calculateMovementComplexity(recording: MovementRecording): number {
    if (recording.frames.length < 2) return 0;

    let totalMovement = 0;
    for (let i = 1; i < recording.frames.length; i++) {
      const prevFrame = recording.frames[i - 1];
      const currFrame = recording.frames[i];
      
      for (let j = 0; j < Math.min(prevFrame.keypoints.length, currFrame.keypoints.length); j++) {
        const prev = prevFrame.keypoints[j];
        const curr = currFrame.keypoints[j];
        
        if (prev.score > 0.3 && curr.score > 0.3) {
          const distance = Math.sqrt(
            Math.pow(curr.x - prev.x, 2) + Math.pow(curr.y - prev.y, 2)
          );
          totalMovement += distance;
        }
      }
    }

    return totalMovement / recording.frames.length;
  }

  static getMovementDuration(recording: MovementRecording): number {
    return recording.duration;
  }

  static getKeyJoints(recording: MovementRecording): string[] {
    const jointActivity: Record<string, number> = {};
    
    for (const frame of recording.frames) {
      for (const keypoint of frame.keypoints) {
        if (keypoint.score > 0.3) {
          jointActivity[keypoint.name] = (jointActivity[keypoint.name] || 0) + 1;
        }
      }
    }

    return Object.entries(jointActivity)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5)
      .map(([joint]) => joint);
  }
}
