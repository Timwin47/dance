import React, { useState, useEffect, useRef } from 'react';
import { MovementRecorder, MovementStorage, type MovementRecording } from '../lib/movement/recording';
import type { PoseKeypoint } from '../camera-test/movenet-simple';

interface MovementRecorderProps {
  currentPose: PoseKeypoint[] | null;
  isCameraActive: boolean;
  onRecordingComplete: (recording: MovementRecording) => void;
}

const MovementRecorderComponent: React.FC<MovementRecorderProps> = ({
  currentPose,
  isCameraActive,
  onRecordingComplete
}) => {
  const [recorder] = useState(() => new MovementRecorder(10)); // 10 FPS
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [savedRecordings, setSavedRecordings] = useState<MovementRecording[]>([]);
  const [showRecordings, setShowRecordings] = useState(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Загрузка сохраненных записей при монтировании
  useEffect(() => {
    const recordings = MovementStorage.getAllRecordings();
    setSavedRecordings(recordings);
  }, []);

  // Обработка записи кадров
  useEffect(() => {
    if (isRecording && currentPose && isCameraActive) {
      recorder.addFrame(currentPose);
    }
  }, [currentPose, isRecording, isCameraActive, recorder]);

  // Таймер записи
  useEffect(() => {
    if (isRecording) {
      intervalRef.current = setInterval(() => {
        setRecordingDuration(recorder.getCurrentDuration());
      }, 100);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isRecording, recorder]);

  const startRecording = () => {
    if (!isCameraActive) {
      alert('Сначала включите камеру!');
      return;
    }

    recorder.startRecording();
    setIsRecording(true);
    setRecordingDuration(0);
    console.log('🎬 Начата запись движения');
  };

  const stopRecording = () => {
    const recording = recorder.stopRecording();
    setIsRecording(false);
    setRecordingDuration(0);

    if (recording) {
      // Сохраняем запись
      MovementStorage.saveRecording(recording);
      setSavedRecordings(prev => [...prev, recording]);
      onRecordingComplete(recording);
      console.log('✅ Запись завершена и сохранена');
    }
  };

  const deleteRecording = (id: string) => {
    if (MovementStorage.deleteRecording(id)) {
      setSavedRecordings(prev => prev.filter(rec => rec.id !== id));
      console.log('🗑️ Запись удалена');
    }
  };

  const exportRecording = (recording: MovementRecording) => {
    const dataStr = MovementStorage.exportRecording(recording);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = `${recording.name.replace(/[^a-z0-9]/gi, '_')}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const formatDuration = (ms: number): string => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  return (
    <div style={{ 
      padding: '20px', 
      backgroundColor: '#f8f9fa', 
      borderRadius: '8px',
      marginBottom: '20px',
      border: '1px solid #dee2e6'
    }}>
      <h3 style={{ marginTop: 0, color: '#495057' }}>🎬 Запись движений</h3>
      
      {/* Статус записи */}
      <div style={{ 
        marginBottom: '15px',
        padding: '10px',
        backgroundColor: isRecording ? '#d4edda' : '#e2e3e5',
        borderRadius: '5px',
        border: `1px solid ${isRecording ? '#c3e6cb' : '#d6d8db'}`
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: '12px',
            height: '12px',
            borderRadius: '50%',
            backgroundColor: isRecording ? '#dc3545' : '#6c757d',
            animation: isRecording ? 'pulse 1s infinite' : 'none'
          }} />
          <span style={{ fontWeight: 'bold' }}>
            {isRecording ? 'Идет запись...' : 'Запись остановлена'}
          </span>
          {isRecording && (
            <span style={{ color: '#495057' }}>
              {formatDuration(recordingDuration)} ({recorder.getCurrentFrameCount()} кадров)
            </span>
          )}
        </div>
      </div>

      {/* Управление записью */}
      <div style={{ 
        display: 'flex', 
        gap: '10px', 
        marginBottom: '15px',
        flexWrap: 'wrap'
      }}>
        <button
          onClick={startRecording}
          disabled={isRecording || !isCameraActive}
          style={{
            padding: '10px 20px',
            backgroundColor: isRecording || !isCameraActive ? '#6c757d' : '#dc3545',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: isRecording || !isCameraActive ? 'not-allowed' : 'pointer',
            fontWeight: 'bold'
          }}
        >
          {isRecording ? '⏺️ Записывается...' : '🔴 Начать запись'}
        </button>

        <button
          onClick={stopRecording}
          disabled={!isRecording}
          style={{
            padding: '10px 20px',
            backgroundColor: !isRecording ? '#6c757d' : '#28a745',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: !isRecording ? 'not-allowed' : 'pointer',
            fontWeight: 'bold'
          }}
        >
          ⏹️ Остановить запись
        </button>

        <button
          onClick={() => setShowRecordings(!showRecordings)}
          style={{
            padding: '10px 20px',
            backgroundColor: '#007bff',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer',
            fontWeight: 'bold'
          }}
        >
          📚 {showRecordings ? 'Скрыть' : 'Показать'} записи ({savedRecordings.length})
        </button>
      </div>

      {/* Список сохраненных записей */}
      {showRecordings && (
        <div style={{ 
          marginTop: '15px',
          border: '1px solid #dee2e6',
          borderRadius: '5px',
          overflow: 'hidden'
        }}>
          <div style={{ 
            backgroundColor: '#e9ecef', 
            padding: '10px', 
            fontWeight: 'bold',
            borderBottom: '1px solid #dee2e6'
          }}>
            Сохраненные записи
          </div>
          
          {savedRecordings.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#6c757d' }}>
              Нет сохраненных записей
            </div>
          ) : (
            <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
              {savedRecordings.map((recording) => (
                <div key={recording.id} style={{
                  padding: '10px',
                  borderBottom: '1px solid #dee2e6',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}>
                  <div>
                    <div style={{ fontWeight: 'bold' }}>{recording.name}</div>
                    <div style={{ fontSize: '0.9em', color: '#6c757d' }}>
                      {formatDuration(recording.duration)} • {recording.totalFrames} кадров • 
                      {new Date(recording.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '5px' }}>
                    <button
                      onClick={() => exportRecording(recording)}
                      style={{
                        padding: '5px 10px',
                        backgroundColor: '#17a2b8',
                        color: 'white',
                        border: 'none',
                        borderRadius: '3px',
                        cursor: 'pointer',
                        fontSize: '0.8em'
                      }}
                    >
                      📥 Экспорт
                    </button>
                    <button
                      onClick={() => deleteRecording(recording.id)}
                      style={{
                        padding: '5px 10px',
                        backgroundColor: '#dc3545',
                        color: 'white',
                        border: 'none',
                        borderRadius: '3px',
                        cursor: 'pointer',
                        fontSize: '0.8em'
                      }}
                    >
                      🗑️ Удалить
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CSS для анимации пульса */}
      <style>
        {`
          @keyframes pulse {
            0% { opacity: 1; }
            50% { opacity: 0.5; }
            100% { opacity: 1; }
          }
        `}
      </style>
    </div>
  );
};

export default MovementRecorderComponent;
