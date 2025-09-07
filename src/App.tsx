import { useState } from 'react'
import CameraTestPage from './camera-test/CameraTestPage'
import VideoTestPage from './camera-test/VideoTestPage'
import './App.css'

function App() {
  const [currentPage, setCurrentPage] = useState<'camera' | 'video'>('camera')

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">🎭 Танцевальный тренер</h1>
        <p className="app-subtitle">ИИ-помощник для изучения танцев с анализом поз в реальном времени</p>
        
        {/* Навигация */}
        <nav style={{ marginTop: '20px' }}>
          <button
            onClick={() => setCurrentPage('camera')}
            style={{
              padding: '10px 20px',
              margin: '0 5px',
              backgroundColor: currentPage === 'camera' ? '#2196F3' : '#f0f0f0',
              color: currentPage === 'camera' ? 'white' : '#333',
              border: 'none',
              borderRadius: '5px',
              cursor: 'pointer',
              fontSize: '16px'
            }}
          >
            🎥 Тест камеры
          </button>
          <button
            onClick={() => setCurrentPage('video')}
            style={{
              padding: '10px 20px',
              margin: '0 5px',
              backgroundColor: currentPage === 'video' ? '#2196F3' : '#f0f0f0',
              color: currentPage === 'video' ? 'white' : '#333',
              border: 'none',
              borderRadius: '5px',
              cursor: 'pointer',
              fontSize: '16px'
            }}
          >
            📹 Работа с видео
          </button>
        </nav>
      </header>

      <main className="app-main">
        {currentPage === 'camera' ? (
          <CameraTestPage />
        ) : (
          <VideoTestPage />
        )}
      </main>

      <footer className="app-footer">
        <p>💡 Совет: Для лучшей работы используйте хорошее освещение и держитесь в кадре</p>
        <p>📹 Поддерживаемые форматы: MP4, WebM, MOV, AVI | 📱 Оптимизировано для мобильных устройств</p>
      </footer>
    </div>
  )
}

export default App
