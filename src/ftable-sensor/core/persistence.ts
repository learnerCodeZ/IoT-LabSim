/**
 * 1号传感器系列实验箱本地持久化（localStorage，独立存储键不与 2/3 号箱冲突）
 */

import {
  SENSOR_CATEGORIES,
  SENSOR_EXPERIMENTS,
  SENSOR_MODULES,
  SENSOR_SLOTS,
  type SensorCategoryId,
  type SensorModuleId,
} from './catalog.ts'
import { createInitialSensorBenchState, type SensorBenchSnapshot } from './simulator.ts'

export const SENSOR_STORAGE_KEY = 'seaiot-ftable-sensor-sim-v1'

export interface SensorPersistedUiState {
  activeCategory: SensorCategoryId
  activeExpId: string
  rightTab: 'console' | 'protocol' | 'source'
}

export function createDefaultSensorUiState(): SensorPersistedUiState {
  return {
    activeCategory: 'env',
    activeExpId: 'sen-env',
    rightTab: 'console',
  }
}

export function serializeSensorWorkspace(bench: SensorBenchSnapshot, ui: SensorPersistedUiState): string {
  return JSON.stringify({
    version: 1,
    savedAt: Date.now(),
    ui,
    bench: {
      ...bench,
      protocolLogs: [],
    },
  })
}

export function hydrateSensorWorkspace(
  rawJson: string,
): { bench: SensorBenchSnapshot; ui: SensorPersistedUiState } | null {
  try {
    const parsed = JSON.parse(rawJson) as {
      version?: number
      ui?: Partial<SensorPersistedUiState>
      bench?: Partial<SensorBenchSnapshot>
    }
    if (!parsed || parsed.version !== 1 || !parsed.bench || typeof parsed.bench !== 'object') {
      return null
    }
    const fresh = createInitialSensorBenchState()
    const saved = parsed.bench

    if (typeof saved.adapterPlugged === 'boolean') fresh.adapterPlugged = saved.adapterPlugged
    if (typeof saved.power === 'boolean') fresh.power = fresh.adapterPlugged ? saved.power : false
    if (saved.busMode === 'RS485' || saved.busMode === 'RS232') fresh.busMode = saved.busMode
    if (typeof saved.comPort === 'string') fresh.comPort = saved.comPort
    if (typeof saved.serialOpen === 'boolean') fresh.serialOpen = saved.serialOpen

    if (saved.slots && typeof saved.slots === 'object') {
      for (const s of SENSOR_SLOTS) {
        const cand = (saved.slots as Record<string, unknown>)[s.id]
        if (typeof cand === 'string' && cand in SENSOR_MODULES) {
          const id = cand as SensorModuleId
          if (SENSOR_MODULES[id].slotSize === s.size) fresh.slots[s.id] = id
        }
      }
    }

    if (saved.shadeCoverOn === 'none' || saved.shadeCoverOn === 'envSensor' || saved.shadeCoverOn === 'recogSensor') {
      fresh.shadeCoverOn = saved.shadeCoverOn
    }
    if (saved.magnet && typeof saved.magnet === 'object') fresh.magnet = { ...fresh.magnet, ...saved.magnet }
    if (saved.env && typeof saved.env === 'object') fresh.env = { ...fresh.env, ...saved.env }
    if (saved.det && typeof saved.det === 'object') fresh.det = { ...fresh.det, ...saved.det }
    if (saved.recog && typeof saved.recog === 'object') fresh.recog = { ...fresh.recog, ...saved.recog }
    if (saved.weight && typeof saved.weight === 'object') fresh.weight = { ...fresh.weight, ...saved.weight }
    if (saved.actuator && typeof saved.actuator === 'object') fresh.actuator = { ...fresh.actuator, ...saved.actuator }
    if (saved.completedSteps && typeof saved.completedSteps === 'object') {
      fresh.completedSteps = { ...saved.completedSteps }
    }

    const defUi = createDefaultSensorUiState()
    const ui: SensorPersistedUiState = {
      activeCategory:
        parsed.ui?.activeCategory && SENSOR_CATEGORIES.some((c) => c.id === parsed.ui?.activeCategory)
          ? parsed.ui.activeCategory
          : defUi.activeCategory,
      activeExpId:
        parsed.ui?.activeExpId && SENSOR_EXPERIMENTS.some((e) => e.id === parsed.ui?.activeExpId)
          ? parsed.ui.activeExpId
          : defUi.activeExpId,
      rightTab:
        parsed.ui?.rightTab && ['console', 'protocol', 'source'].includes(parsed.ui.rightTab)
          ? parsed.ui.rightTab
          : defUi.rightTab,
    }
    return { bench: fresh, ui }
  } catch {
    return null
  }
}

export function loadSavedSensorWorkspace(): { bench: SensorBenchSnapshot; ui: SensorPersistedUiState } | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(SENSOR_STORAGE_KEY)
    return raw ? hydrateSensorWorkspace(raw) : null
  } catch {
    return null
  }
}

export function saveSensorWorkspace(bench: SensorBenchSnapshot, ui: SensorPersistedUiState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false
    window.localStorage.setItem(SENSOR_STORAGE_KEY, serializeSensorWorkspace(bench, ui))
    return true
  } catch {
    return false
  }
}

export function clearSavedSensorWorkspace(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(SENSOR_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}
