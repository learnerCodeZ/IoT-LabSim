/**
 * 2号无线通信实验箱本地持久化（localStorage 自动存档，与 3 号识别箱存储键完全隔离）
 */

import {
  WIRELESS_CHAPTERS,
  WIRELESS_EXPERIMENTS,
  WIRELESS_MODULES,
  WIRELESS_SLOTS,
  type WirelessChapterId,
  type WirelessModuleId,
} from './catalog.ts'
import { createDefaultWirelessFirmwareConfig } from './firmware.ts'
import { createInitialWirelessBenchState, type WirelessBenchSnapshot } from './simulator.ts'

export const WIRELESS_STORAGE_KEY = 'seaiot-ftable-wireless-sim-v1'

export interface WirelessPersistedUiState {
  activeChapter: WirelessChapterId
  activeExpId: string
  rightTab: 'host' | 'protocol' | 'flasher' | 'guide'
  flasherModule: WirelessModuleId
}

export function createDefaultWirelessUiState(): WirelessPersistedUiState {
  return {
    activeChapter: 'lora',
    activeExpId: 'lora-1',
    rightTab: 'host',
    flasherModule: 'loraI',
  }
}

export function serializeWirelessWorkspace(bench: WirelessBenchSnapshot, ui: WirelessPersistedUiState): string {
  return JSON.stringify({
    version: 1,
    savedAt: Date.now(),
    ui,
    bench: {
      ...bench,
      atLogs: bench.atLogs.slice(0, 40),
      cloudLogs: bench.cloudLogs.slice(0, 30),
      // 过滤含 Uint8Array 的 rs485Logs，保持纯 JSON 轻量存档
      rs485Logs: [],
    },
  })
}

export function hydrateWirelessWorkspace(
  rawJson: string,
): { bench: WirelessBenchSnapshot; ui: WirelessPersistedUiState } | null {
  try {
    const parsed = JSON.parse(rawJson) as {
      version?: number
      ui?: Partial<WirelessPersistedUiState>
      bench?: Partial<WirelessBenchSnapshot>
    }
    if (!parsed || parsed.version !== 1 || !parsed.bench || typeof parsed.bench !== 'object') {
      return null
    }
    const fresh = createInitialWirelessBenchState()
    const saved = parsed.bench

    if (typeof saved.power === 'boolean') fresh.power = saved.power
    if (saved.busMode === 'RS485' || saved.busMode === 'RS232') fresh.busMode = saved.busMode
    if (typeof saved.comPort === 'string') fresh.comPort = saved.comPort
    if (typeof saved.hostBaud === 'number') fresh.hostBaud = saved.hostBaud
    if (typeof saved.serialOpen === 'boolean') fresh.serialOpen = saved.serialOpen
    if (saved.debuggerTool === 'J-Link 20P' || saved.debuggerTool === 'CC-Debugger 10P') {
      fresh.debuggerTool = saved.debuggerTool
    }
    if (typeof saved.debuggerSlot === 'string' || saved.debuggerSlot === null) {
      fresh.debuggerSlot = saved.debuggerSlot
    }

    if (saved.slots && typeof saved.slots === 'object') {
      for (const slot of WIRELESS_SLOTS) {
        const cand = (saved.slots as Record<string, unknown>)[slot.id]
        if (typeof cand === 'string' && cand in WIRELESS_MODULES) {
          const id = cand as WirelessModuleId
          if (WIRELESS_MODULES[id].slotSize === slot.size) {
            fresh.slots[slot.id] = id
          }
        }
      }
      if (fresh.debuggerSlot && !fresh.slots[fresh.debuggerSlot]) fresh.debuggerSlot = null
    }

    if (saved.modules && typeof saved.modules === 'object') {
      for (const id of Object.keys(WIRELESS_MODULES) as WirelessModuleId[]) {
        const sm = (saved.modules as Record<string, Partial<WirelessBenchSnapshot['modules'][WirelessModuleId]>>)[id]
        if (!sm) continue
        const target = fresh.modules[id]
        if (typeof sm.flashed === 'boolean') target.flashed = sm.flashed
        if (typeof sm.isCustomFirmware === 'boolean') target.isCustomFirmware = sm.isCustomFirmware
        if (typeof sm.firmwareVersion === 'string') target.firmwareVersion = sm.firmwareVersion
        if (typeof sm.firmwareCode === 'string') target.firmwareCode = sm.firmwareCode
        if (typeof sm.flashCount === 'number') target.flashCount = sm.flashCount
        if (Array.isArray(sm.oledLines) && sm.oledLines.length === 4) {
          target.oledLines = sm.oledLines.map(String) as [string, string, string, string]
        }
        if (sm.firmwareConfig && typeof sm.firmwareConfig === 'object') {
          target.firmwareConfig = { ...createDefaultWirelessFirmwareConfig(id), ...sm.firmwareConfig }
        }
      }
    }

    if (saved.antennas && typeof saved.antennas === 'object') {
      fresh.antennas = { ...fresh.antennas, ...saved.antennas }
    }
    if (saved.simCards && typeof saved.simCards === 'object') {
      fresh.simCards = { ...fresh.simCards, ...saved.simCards }
    }
    if (saved.env && typeof saved.env === 'object') {
      fresh.env = { ...fresh.env, ...saved.env }
    }
    if (typeof saved.stepperAngleDeg === 'number') fresh.stepperAngleDeg = saved.stepperAngleDeg
    if (saved.wifi && typeof saved.wifi === 'object') fresh.wifi = { ...fresh.wifi, ...saved.wifi }
    if (saved.ble && typeof saved.ble === 'object') {
      fresh.ble = { ...fresh.ble, ...saved.ble, osalDualRunning: false }
    }
    if (saved.zigbee && typeof saved.zigbee === 'object') fresh.zigbee = { ...fresh.zigbee, ...saved.zigbee }
    if (saved.lora && typeof saved.lora === 'object') fresh.lora = { ...fresh.lora, ...saved.lora }
    if (saved.nbiot && typeof saved.nbiot === 'object') fresh.nbiot = { ...fresh.nbiot, ...saved.nbiot }
    if (saved.lte4g && typeof saved.lte4g === 'object') fresh.lte4g = { ...fresh.lte4g, ...saved.lte4g }
    if (Array.isArray(saved.atLogs)) fresh.atLogs = saved.atLogs.slice(0, 40)
    if (Array.isArray(saved.cloudLogs)) fresh.cloudLogs = saved.cloudLogs.slice(0, 30)
    if (saved.completedSteps && typeof saved.completedSteps === 'object') {
      fresh.completedSteps = { ...saved.completedSteps }
    }

    const defUi = createDefaultWirelessUiState()
    const ui: WirelessPersistedUiState = {
      activeChapter:
        parsed.ui?.activeChapter && WIRELESS_CHAPTERS.some((c) => c.id === parsed.ui?.activeChapter)
          ? parsed.ui.activeChapter
          : defUi.activeChapter,
      activeExpId:
        parsed.ui?.activeExpId && WIRELESS_EXPERIMENTS.some((e) => e.id === parsed.ui?.activeExpId)
          ? parsed.ui.activeExpId
          : defUi.activeExpId,
      rightTab:
        parsed.ui?.rightTab && ['host', 'protocol', 'flasher', 'guide'].includes(parsed.ui.rightTab)
          ? parsed.ui.rightTab
          : defUi.rightTab,
      flasherModule:
        parsed.ui?.flasherModule && parsed.ui.flasherModule in WIRELESS_MODULES
          ? parsed.ui.flasherModule
          : defUi.flasherModule,
    }
    return { bench: fresh, ui }
  } catch {
    return null
  }
}

export function loadSavedWirelessWorkspace(): { bench: WirelessBenchSnapshot; ui: WirelessPersistedUiState } | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(WIRELESS_STORAGE_KEY)
    return raw ? hydrateWirelessWorkspace(raw) : null
  } catch {
    return null
  }
}

export function saveWirelessWorkspace(bench: WirelessBenchSnapshot, ui: WirelessPersistedUiState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false
    window.localStorage.setItem(WIRELESS_STORAGE_KEY, serializeWirelessWorkspace(bench, ui))
    return true
  } catch {
    return false
  }
}

export function clearSavedWirelessWorkspace(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(WIRELESS_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}
