import React from 'react'
import { useDispatch, useSelector } from 'react-redux'
import type { RootState } from '../store'
import { clearResults } from '../store/resultsSlice'

const ResultsTable: React.FC = () => {
  const dispatch = useDispatch()
  const attempts = useSelector((s: RootState) => s.results.attempts)

  if (attempts.length === 0) {
    return (
      <div style={{
        padding: '12px',
        background: '#fff',
        border: '1px solid #dee2e6',
        borderRadius: 6
      }}>
        Нет результатов. Выполните попытку, чтобы увидеть статистику.
      </div>
    )
  }

  return (
    <div style={{
      padding: '12px',
      background: '#fff',
      border: '1px solid #dee2e6',
      borderRadius: 6
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div style={{ fontWeight: 'bold' }}>📋 Таблица результатов (1 балл ≥ 50%, 2 ≥ 70%, 3 ≥ 90%)</div>
        <button onClick={() => dispatch(clearResults())} style={{ padding: '6px 12px', background: '#dc3545', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer' }}>Очистить</button>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ textAlign: 'left', padding: 8, borderBottom: '1px solid #e9ecef' }}>Время</th>
              <th style={{ textAlign: 'right', padding: 8, borderBottom: '1px solid #e9ecef' }}>Точность %</th>
              <th style={{ textAlign: 'right', padding: 8, borderBottom: '1px solid #e9ecef' }}>Баллы</th>
              <th style={{ textAlign: 'right', padding: 8, borderBottom: '1px solid #e9ecef' }}>Попадания</th>
              <th style={{ textAlign: 'right', padding: 8, borderBottom: '1px solid #e9ecef' }}>Ошибки</th>
              <th style={{ textAlign: 'right', padding: 8, borderBottom: '1px solid #e9ecef' }}>Кадров</th>
              <th style={{ textAlign: 'right', padding: 8, borderBottom: '1px solid #e9ecef' }}>Порог %</th>
            </tr>
          </thead>
          <tbody>
            {attempts.map(a => (
              <tr key={a.id}>
                <td style={{ padding: 8, borderBottom: '1px solid #f1f3f5' }}>{new Date(a.timestamp).toLocaleString()}</td>
                <td style={{ padding: 8, textAlign: 'right', borderBottom: '1px solid #f1f3f5' }}>{a.overallScore.toFixed(1)}</td>
                <td style={{ padding: 8, textAlign: 'right', borderBottom: '1px solid #f1f3f5', fontWeight: 'bold' }}>{a.points}</td>
                <td style={{ padding: 8, textAlign: 'right', borderBottom: '1px solid #f1f3f5' }}>{a.hitCount}</td>
                <td style={{ padding: 8, textAlign: 'right', borderBottom: '1px solid #f1f3f5' }}>{a.missCount}</td>
                <td style={{ padding: 8, textAlign: 'right', borderBottom: '1px solid #f1f3f5' }}>{a.totalCompared}</td>
                <td style={{ padding: 8, textAlign: 'right', borderBottom: '1px solid #f1f3f5' }}>{Math.round(a.passThreshold)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default ResultsTable


