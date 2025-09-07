export interface VideoRecorderConfig {
  width: number;
  height: number;
  frameRate: number;
  quality: number; // 0-1
  mimeType?: string;
}

export interface VideoRecorderState {
  isRecording: boolean;
  isPaused: boolean;
  duration: number;
  frameCount: number;
}

export class VideoRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private video: HTMLVideoElement | null = null;
  private config: VideoRecorderConfig;
  private state: VideoRecorderState = {
    isRecording: false,
    isPaused: false,
    duration: 0,
    frameCount: 0
  };
  private startTime: number = 0;
  private animationFrameId: number | null = null;
  private onStateChange?: (state: VideoRecorderState) => void;

  constructor(config: VideoRecorderConfig) {
    this.config = config;
  }

  async initialize(video: HTMLVideoElement, canvas: HTMLCanvasElement): Promise<void> {
    this.video = video;
    this.canvas = canvas;

    try {
      // Создаем MediaStream из canvas
      // Захват с канваса даёт нам уже объединённую картинку (видео + оверлей)
      // Если частота кадров не поддерживается, браузер подберёт ближайшую
      this.stream = canvas.captureStream(this.config.frameRate);
      
      // Настраиваем MediaRecorder
      const options: MediaRecorderOptions = {
        mimeType: this.config.mimeType || this.getSupportedMimeType(),
        videoBitsPerSecond: this.config.quality * 2500000 // 2.5Mbps max
      };

      this.mediaRecorder = new MediaRecorder(this.stream, options);
      // Явно запускаем дорожки, если вдруг они в паузе
      this.stream.getTracks().forEach(t => { if ((t as any).enabled === false) (t as any).enabled = true; });
      
      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.recordedChunks.push(event.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        this.createVideoBlob();
      };

      console.log('✅ VideoRecorder инициализирован');
    } catch (error) {
      console.error('❌ Ошибка инициализации VideoRecorder:', error);
      throw error;
    }
  }

  async startRecording(): Promise<void> {
    if (!this.mediaRecorder || !this.canvas) {
      throw new Error('VideoRecorder не инициализирован');
    }

    if (this.state.isRecording) {
      throw new Error('Запись уже идет');
    }

    this.recordedChunks = [];
    this.startTime = Date.now();
    this.state.isRecording = true;
    this.state.isPaused = false;
    this.state.duration = 0;
    this.state.frameCount = 0;

    // Запускаем запись
    this.mediaRecorder.start(100); // Создаем chunk каждые 100ms

    // Запускаем обновление состояния
    this.updateState();

    console.log('🎬 Начата запись видео');
  }

  stopRecording(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || !this.state.isRecording) {
        reject(new Error('Запись не активна'));
        return;
      }

      this.mediaRecorder.onstop = () => {
        const blob = this.createVideoBlob();
        this.state.isRecording = false;
        this.state.isPaused = false;
        this.updateState();
        resolve(blob);
      };

      this.mediaRecorder.stop();
      console.log('⏹️ Запись видео остановлена');
    });
  }

  pauseRecording(): void {
    if (this.mediaRecorder && this.state.isRecording && !this.state.isPaused) {
      this.mediaRecorder.pause();
      this.state.isPaused = true;
      this.updateState();
      console.log('⏸️ Запись приостановлена');
    }
  }

  resumeRecording(): void {
    if (this.mediaRecorder && this.state.isRecording && this.state.isPaused) {
      this.mediaRecorder.resume();
      this.state.isPaused = false;
      this.updateState();
      console.log('▶️ Запись возобновлена');
    }
  }

  getState(): VideoRecorderState {
    return { ...this.state };
  }

  onStateChangeCallback(callback: (state: VideoRecorderState) => void): void {
    this.onStateChange = callback;
  }

  private updateState(): void {
    if (this.state.isRecording && !this.state.isPaused) {
      this.state.duration = Date.now() - this.startTime;
      this.state.frameCount++;
    }

    if (this.onStateChange) {
      this.onStateChange(this.state);
    }

    if (this.state.isRecording) {
      this.animationFrameId = requestAnimationFrame(() => this.updateState());
    }
  }

  private createVideoBlob(): Blob {
    const mimeType = this.mediaRecorder?.mimeType || 'video/webm';
    const blob = new Blob(this.recordedChunks, { type: mimeType });
    console.log(`📹 Создан видео файл: ${(blob.size / 1024 / 1024).toFixed(2)}MB`);
    return blob;
  }

  private getSupportedMimeType(): string {
    const types = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4;codecs=h264',
      'video/mp4'
    ];

    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }

    return 'video/webm'; // Fallback
  }

  downloadVideo(blob: Blob, filename: string = 'dance_recording.webm'): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    console.log(`💾 Видео скачано: ${filename}`);
  }

  cleanup(): void {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
    }

    if (this.mediaRecorder && this.state.isRecording) {
      this.mediaRecorder.stop();
    }

    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
    }

    this.mediaRecorder = null;
    this.stream = null;
    this.recordedChunks = [];
    this.state = {
      isRecording: false,
      isPaused: false,
      duration: 0,
      frameCount: 0
    };

    console.log('🧹 VideoRecorder очищен');
  }
}
