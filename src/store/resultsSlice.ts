import { createSlice } from '@reduxjs/toolkit'
import type { PayloadAction } from '@reduxjs/toolkit'

export interface AttemptResult {
  id: string
  timestamp: number
  overallScore: number
  hitCount: number
  missCount: number
  totalCompared: number
  passThreshold: number
  points: number
}

export interface ResultsState {
  attempts: AttemptResult[]
}

const initialState: ResultsState = {
  attempts: []
}

export const resultsSlice = createSlice({
  name: 'results',
  initialState,
  reducers: {
    addResult: (state, action: PayloadAction<AttemptResult>) => {
      state.attempts.unshift(action.payload)
    },
    clearResults: (state) => {
      state.attempts = []
    }
  }
})

export const { addResult, clearResults } = resultsSlice.actions
export default resultsSlice.reducer


