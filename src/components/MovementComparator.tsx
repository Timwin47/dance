import React, { useState, useEffect, useRef } from 'react';
import { MovementComparator, type ComparisonResult } from '../lib/movement/comparison';
import { MovementStorage, type MovementRecording } from '../lib/movement/recording';
import type { PoseKeypoint } from '../camera-test/movenet-simple';

interface MovementComparatorProps {
  currentPose: PoseKeypoint[] | null;
  isCameraActive: boolean;
  selectedRecording: MovementRecording | null;
  onComparisonResult: (result: ComparisonResult | null) => void;
  onRecordingSelect: (recording: MovementRecording | null) => void;
  autoStart?: boolean;
  startKey?: number;
  stopKey?: number;
  mode?: 'full' | 'select-only';
  // необязательный начальный порог (0-100)
  initialPassThreshold?: number;
}

const MovementComparatorComponent: React.FC<MovementComparatorProps> = ({
  currentPose,
  isCameraActive,
  selectedRecording,
  onComparisonResult,
  onRecordingSelect,
  autoStart,
  startKey,
  stopKey,
  mode = 'full',
  initialPassThreshold
}) => {
  const [comparator] = useState(() => new MovementComparator());
  const [isComparing, setIsComparing] = useState(false);
  const [comparisonResult, setComparisonResult] = useState<ComparisonResult | null>(null);
  const [savedRecordings, setSavedRecordings] = useState<MovementRecording[]>([]);
  const [showRecordings, setShowRecordings] = useState(false);
  const lastStartKeyRef = useRef<number | null>(startKey ?? null);
  const lastStopKeyRef = useRef<number | null>(stopKey ?? null);
  const [passThreshold, setPassThreshold] = useState<number>(() => comparator.getPassThreshold());

  // Загрузка сохраненных записей
  useEffect(() => {
    const recordings = MovementStorage.getAllRecordings();
    setSavedRecordings(recordings);
  }, []);

  // Загрузка выбранной записи в компаратор
  useEffect(() => {
    if (selectedRecording) {
      comparator.loadReferenceRecording(selectedRecording);
    }
  }, [selectedRecording, comparator]);

  // Инициализация порога из пропса
  useEffect(() => {
    if (initialPassThreshold != null) {
      comparator.setPassThreshold(initialPassThreshold);
      setPassThreshold(initialPassThreshold);
    }
  }, [initialPassThreshold, comparator]);

  useEffect(() => {
    if (!autoStart) return;
    if (!selectedRecording || !isCameraActive) return;
    if (startKey == null) return;
    if (lastStartKeyRef.current === startKey) return;
    lastStartKeyRef.current = startKey;
    if (isComparing) return;
    try {
      comparator.startComparison();
      setIsComparing(true);
    } catch {}
  }, [autoStart, startKey, isCameraActive, selectedRecording, comparator, isComparing]);

  // Автостоп по внешнему сигналу
  useEffect(() => {
    if (stopKey == null) return;
    if (lastStopKeyRef.current === stopKey) return;
    lastStopKeyRef.current = stopKey;
    if (!isComparing) return;
    comparator.stopComparison();
    setIsComparing(false);
    setComparisonResult(null);
    onComparisonResult(null);
  }, [stopKey, isComparing, comparator, onComparisonResult]);

  // Обработка сравнения
  useEffect(() => {
    if (!isComparing || !isCameraActive || !currentPose) return;
    const result = comparator.compareCurrentPose(currentPose);
    setComparisonResult(result);
    // Не ставим onComparisonResult в зависимости, чтоб избежать лишних перерендеров
    onComparisonResult(result);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPose, isComparing, isCameraActive, comparator]);

  const handleThresholdChange = (value: number) => {
    comparator.setPassThreshold(value);
    setPassThreshold(value);
  };

  const startComparison = () => {
    if (!selectedRecording) {
      alert('Выберите эталонную запись для сравнения!');
      return;
    }

    if (!isCameraActive) {
      alert('Сначала включите камеру!');
      return;
    }

    comparator.startComparison();
    setIsComparing(true);
    console.log('🎯 Начато сравнение движений');
  };

  const stopComparison = () => {
    comparator.stopComparison();
    setIsComparing(false);
    setComparisonResult(null);
    onComparisonResult(null);
    console.log('⏹️ Сравнение остановлено');
  };

  const getScoreColor = (score: number): string => {
    if (score >= 80) return '#28a745'; // Зеленый
    if (score >= 60) return '#ffc107'; // Желтый
    if (score >= 40) return '#fd7e14'; // Оранжевый
    return '#dc3545'; // Красный
  };

  const getScoreText = (score: number): string => {
    if (score >= 80) return 'Отлично!';
    if (score >= 60) return 'Хорошо';
    if (score >= 40) return 'Удовлетворительно';
    return 'Нужно улучшить';
  };

  return (
    <div style={{ 
      padding: '20px', 
      backgroundColor: '#f8f9fa', 
      borderRadius: '8px',
      marginBottom: '20px',
      border: '1px solid #dee2e6'
    }}>
      <h3 style={{ marginTop: 0, color: '#495057' }}>🎯 Сравнение движений</h3>
      
      {/* Выбор эталонной записи */}
      <div style={{ marginBottom: '15px' }}>
        <label style={{ display: 'block', marginBottom: '5px', fontWeight: 'bold' }}>
          Эталонная запись:
        </label>
        {selectedRecording ? (
          <div style={{
            padding: '10px',
            backgroundColor: '#d4edda',
            borderRadius: '5px',
            border: '1px solid #c3e6cb',
            position: 'relative'
          }}>
            <div style={{ fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>✅</span>
              <span>{selectedRecording.name}</span>
            </div>
            <div style={{ fontSize: '0.9em', color: '#495057', marginTop: '5px' }}>
              {Math.floor(selectedRecording.duration / 1000)}с • {selectedRecording.totalFrames} кадров • 
              {new Date(selectedRecording.createdAt).toLocaleString()}
            </div>
          </div>
        ) : (
          <div style={{
            padding: '10px',
            backgroundColor: '#f8d7da',
            borderRadius: '5px',
            border: '1px solid #f5c6cb',
            color: '#721c24'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>❌</span>
              <span>Эталонная запись не выбрана</span>
            </div>
          </div>
        )}
        
        <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
          <button
            onClick={() => setShowRecordings(!showRecordings)}
            style={{
              padding: '8px 16px',
              backgroundColor: '#007bff',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: 'pointer'
            }}
          >
            {showRecordings ? 'Скрыть' : 'Выбрать'} запись
          </button>
          
          {selectedRecording && (
            <button
              onClick={() => onRecordingSelect(null)}
              style={{
                padding: '8px 16px',
                backgroundColor: '#dc3545',
                color: 'white',
                border: 'none',
                borderRadius: '5px',
                cursor: 'pointer'
              }}
            >
              Очистить выбор
            </button>
          )}
        </div>
      </div>

      {/* Список записей для выбора */}
      {showRecordings && (
        <div style={{ 
          marginBottom: '15px',
          border: '1px solid #dee2e6',
          borderRadius: '5px',
          maxHeight: '200px',
          overflowY: 'auto'
        }}>
          {savedRecordings.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#6c757d' }}>
              Нет доступных записей
            </div>
          ) : (
            savedRecordings.map((recording) => (
              <div
                key={recording.id}
                onClick={() => {
                  setShowRecordings(false);
                  onRecordingSelect(recording);
                }}
                style={{
                  padding: '10px',
                  borderBottom: '1px solid #dee2e6',
                  cursor: 'pointer',
                  backgroundColor: selectedRecording?.id === recording.id ? '#e3f2fd' : 'transparent'
                }}
              >
                <div style={{ fontWeight: 'bold' }}>{recording.name}</div>
                <div style={{ fontSize: '0.9em', color: '#6c757d' }}>
                  {Math.floor(recording.duration / 1000)}с • {recording.totalFrames} кадров
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Управление сравнением */}
      {mode === 'full' && (
        <div style={{ 
          display: 'flex', 
          gap: '10px', 
          marginBottom: '15px',
          flexWrap: 'wrap'
        }}>
          <button
            onClick={startComparison}
            disabled={isComparing || !selectedRecording || !isCameraActive}
            style={{
              padding: '10px 20px',
              backgroundColor: isComparing || !selectedRecording || !isCameraActive ? '#6c757d' : '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: isComparing || !selectedRecording || !isCameraActive ? 'not-allowed' : 'pointer',
              fontWeight: 'bold'
            }}
          >
            {isComparing ? '🎯 Сравнивается...' : '▶️ Начать сравнение'}
          </button>

          <button
            onClick={stopComparison}
            disabled={!isComparing}
            style={{
              padding: '10px 20px',
              backgroundColor: !isComparing ? '#6c757d' : '#dc3545',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              cursor: !isComparing ? 'not-allowed' : 'pointer',
              fontWeight: 'bold'
            }}
          >
            ⏹️ Остановить
          </button>

          {/* Порог прохождения */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 220 }}>
            <label style={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>Порог попадания:</label>
            <input
              type="range"
              min={0}
              max={100}
              value={passThreshold}
              onChange={(e) => handleThresholdChange(Number(e.target.value))}
              style={{ flex: 1 }}
            />
            <span style={{ width: 40, textAlign: 'right' }}>{Math.round(passThreshold)}%</span>
          </div>
        </div>
      )}

      {/* Результаты сравнения */}
      {mode === 'full' && comparisonResult && (
        <div style={{
          padding: '15px',
          backgroundColor: '#ffffff',
          borderRadius: '5px',
          border: '1px solid #dee2e6'
        }}>
          <h4 style={{ marginTop: 0, marginBottom: '10px' }}>Результаты сравнения</h4>
          
          {/* Общая оценка */}
          <div style={{ marginBottom: '15px' }}>
            <div style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center',
              marginBottom: '5px'
            }}>
              <span style={{ fontWeight: 'bold' }}>Общая точность:</span>
              <span style={{ 
                fontSize: '1.2em',
                fontWeight: 'bold',
                color: getScoreColor(comparisonResult.overallScore)
              }}>
                {comparisonResult.overallScore.toFixed(1)}%
              </span>
            </div>
            <div style={{ 
              width: '100%', 
              height: '20px', 
              backgroundColor: '#e9ecef', 
              borderRadius: '10px',
              overflow: 'hidden'
            }}>
              <div style={{
                width: `${comparisonResult.overallScore}%`,
                height: '100%',
                backgroundColor: getScoreColor(comparisonResult.overallScore),
                transition: 'width 0.3s ease'
              }} />
            </div>
            <div style={{ 
              textAlign: 'center', 
              marginTop: '5px',
              color: getScoreColor(comparisonResult.overallScore),
              fontWeight: 'bold'
            }}>
              {getScoreText(comparisonResult.overallScore)}
            </div>
          </div>

          {/* Счётчики попаданий/ошибок */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '10px',
            marginBottom: '10px'
          }}>
            <div style={{ padding: '10px', background: '#f1f8e9', borderRadius: 6, border: '1px solid #c5e1a5' }}>
              <div style={{ fontSize: 12, color: '#558b2f' }}>Попадания ≥ {Math.round(comparisonResult.passThreshold)}%</div>
              <div style={{ fontSize: 20, fontWeight: 'bold', color: '#33691e' }}>{comparisonResult.hitCount}</div>
            </div>
            <div style={{ padding: '10px', background: '#ffebee', borderRadius: 6, border: '1px solid #ef9a9a' }}>
              <div style={{ fontSize: 12, color: '#c62828' }}>Ошибки &lt; {Math.round(comparisonResult.passThreshold)}%</div>
              <div style={{ fontSize: 20, fontWeight: 'bold', color: '#b71c1c' }}>{comparisonResult.missCount}</div>
            </div>
            <div style={{ padding: '10px', background: '#e3f2fd', borderRadius: 6, border: '1px solid #90caf9' }}>
              <div style={{ fontSize: 12, color: '#1565c0' }}>Всего кадров</div>
              <div style={{ fontSize: 20, fontWeight: 'bold', color: '#0d47a1' }}>{comparisonResult.totalCompared}</div>
            </div>
          </div>

          {/* Прогресс по времени */}
          <div style={{ marginBottom: '15px' }}>
            <div style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              marginBottom: '5px'
            }}>
              <span>Прогресс:</span>
              <span>{Math.round(comparisonResult.timeProgress * 100)}%</span>
            </div>
            <div style={{ 
              width: '100%', 
              height: '15px', 
              backgroundColor: '#e9ecef', 
              borderRadius: '7px',
              overflow: 'hidden'
            }}>
              <div style={{
                width: `${comparisonResult.timeProgress * 100}%`,
                height: '100%',
                backgroundColor: '#007bff',
                transition: 'width 0.3s ease'
              }} />
            </div>
          </div>

          {/* Обратная связь */}
          {comparisonResult.feedback.length > 0 && (
            <div>
              <div style={{ fontWeight: 'bold', marginBottom: '5px' }}>Советы:</div>
              <ul style={{ margin: 0, paddingLeft: '20px' }}>
                {comparisonResult.feedback.map((tip, index) => (
                  <li key={index} style={{ color: '#495057' }}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MovementComparatorComponent;
