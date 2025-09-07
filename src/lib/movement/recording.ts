import type { PoseKeypoint } from '../../camera-test/movenet-simple';

export interface MovementFrame {
  timestamp: number;
  keypoints: PoseKeypoint[];
  frameNumber: number;
}

export interface MovementRecording {
  id: string;
  name: string;
  description?: string;
  duration: number; // в миллисекундах
  frameRate: number; // FPS записи
  totalFrames: number;
  frames: MovementFrame[];
  createdAt: Date;
  metadata: {
    videoWidth: number;
    videoHeight: number;
    mirrorMode: boolean;
  };
}

export class MovementRecorder {
  private frames: MovementFrame[] = [];
  private startTime: number = 0;
  private isRecording: boolean = false;
  private frameRate: number = 10; // 10 FPS по умолчанию
  private frameNumber: number = 0;

  constructor(frameRate: number = 10) {
    this.frameRate = frameRate;
  }

  startRecording(): void {
    this.frames = [];
    this.startTime = Date.now();
    this.isRecording = true;
    this.frameNumber = 0;
    console.log('🎬 Начата запись движения');
  }

  stopRecording(): MovementRecording | null {
    if (!this.isRecording || this.frames.length === 0) {
      console.log('❌ Нет данных для записи');
      return null;
    }

    this.isRecording = false;
    const duration = Date.now() - this.startTime;
    
    const recording: MovementRecording = {
      id: this.generateId(),
      name: `Движение ${new Date().toLocaleString()}`,
      duration,
      frameRate: this.frameRate,
      totalFrames: this.frames.length,
      frames: [...this.frames],
      createdAt: new Date(),
      metadata: {
        videoWidth: 640,
        videoHeight: 480,
        mirrorMode: true
      }
    };

    console.log(`✅ Запись завершена: ${recording.totalFrames} кадров за ${(duration / 1000).toFixed(1)}с`);
    return recording;
  }

  addFrame(keypoints: PoseKeypoint[]): void {
    if (!this.isRecording) return;

    const timestamp = Date.now() - this.startTime;
    const frame: MovementFrame = {
      timestamp,
      keypoints: keypoints.map(kp => ({ ...kp })), // копия
      frameNumber: this.frameNumber++
    };

    this.frames.push(frame);
  }

  isCurrentlyRecording(): boolean {
    return this.isRecording;
  }

  getCurrentFrameCount(): number {
    return this.frames.length;
  }

  getCurrentDuration(): number {
    return this.isRecording ? Date.now() - this.startTime : 0;
  }

  private generateId(): string {
    return `movement_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}

// Утилиты для сохранения и загрузки записей
export class MovementStorage {
  private static STORAGE_KEY = 'dance_movements';

  static saveRecording(recording: MovementRecording): void {
    const recordings = this.getAllRecordings();
    recordings.push(recording);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(recordings));
    console.log(`💾 Запись сохранена: ${recording.name}`);
  }

  static getAllRecordings(): MovementRecording[] {
    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      if (!data) return [];
      
      const recordings = JSON.parse(data);
      // Конвертируем строки дат обратно в объекты Date
      return recordings.map((rec: any) => ({
        ...rec,
        createdAt: new Date(rec.createdAt),
        frames: rec.frames.map((frame: any) => ({
          ...frame,
          keypoints: frame.keypoints.map((kp: any) => ({
            ...kp,
            // Убеждаемся, что все числовые поля имеют правильный тип
            x: Number(kp.x),
            y: Number(kp.y),
            score: Number(kp.score)
          }))
        }))
      }));
    } catch (error) {
      console.error('Ошибка загрузки записей:', error);
      return [];
    }
  }

  static getRecording(id: string): MovementRecording | null {
    const recordings = this.getAllRecordings();
    return recordings.find(rec => rec.id === id) || null;
  }

  static deleteRecording(id: string): boolean {
    const recordings = this.getAllRecordings();
    const filtered = recordings.filter(rec => rec.id !== id);
    
    if (filtered.length === recordings.length) {
      return false; // Запись не найдена
    }
    
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filtered));
    console.log(`🗑️ Запись удалена: ${id}`);
    return true;
  }

  static exportRecording(recording: MovementRecording): string {
    return JSON.stringify(recording, null, 2);
  }

  static importRecording(jsonString: string): MovementRecording | null {
    try {
      const recording = JSON.parse(jsonString);
      // Валидация структуры
      if (!recording.id || !recording.frames || !Array.isArray(recording.frames)) {
        throw new Error('Неверный формат записи');
      }
      
      // Конвертируем дату
      recording.createdAt = new Date(recording.createdAt);
      
      return recording;
    } catch (error) {
      console.error('Ошибка импорта записи:', error);
      return null;
    }
  }
}
