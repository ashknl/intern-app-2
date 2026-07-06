import { create } from 'zustand'

interface SimpleExcelStore {
  filePath: string | null
  headers: string[]
  rows: Record<string, string>[]

  setFilePath: (path: string | null) => void
  setExcelData: (headers: string[], rows: Record<string, string>[]) => void
  reset: () => void
}

export const useSimpleExcelStore = create<SimpleExcelStore>((set) => ({
  filePath: null,
  headers: [],
  rows: [],

  setFilePath: (filePath) => set({ filePath }),
  setExcelData: (headers, rows) => set({ headers, rows }),
  reset: () => set({ filePath: null, headers: [], rows: [] }),
}))
