/**
 * SeaIOT-FTable-02 2号无线通信实验箱统一仿真引擎
 * 完整实现 WiFi (ESP8266) / BLE (CC2541) / ZigBee (CC2530) / LoRa (UM402) / NB-IoT (BC95) / 4G (EC20)
 * 复用 src/ftable-rfid/core/protocol.ts 泛太 RS485 CRC8 通用协议引擎
 */

import {
  WIRELESS_MODULES,
  WIRELESS_RS485_CMD_NAMES,
  WIRELESS_SLOTS,
  getWirelessExperimentById,
  type AntennaType,
  type DebuggerType,
  type WirelessChapterId,
  type WirelessModuleId,
} from './catalog.ts'
import {
  compileWirelessFirmware,
  createDefaultWirelessFirmwareConfig,
  generateWirelessFirmwareSource,
  type WirelessCompileResult,
  type WirelessFirmwareConfig,
} from './firmware.ts'
import {
  CMD_TYPE_DOWN_DIRECT,
  CMD_TYPE_UP_DIRECT,
  COMM_TYPE_RS232,
  COMM_TYPE_RS485,
  HOST_ADDR,
  annotateFrame,
  buildFrame,
  bytesToHex,
  toHexByte,
  type FrameSegment,
  type ProtocolFrame,
} from '../../ftable-rfid/core/protocol.ts'

export interface WirelessModuleRuntime {
  id: WirelessModuleId
  flashed: boolean
  isCustomFirmware: boolean
  firmwareVersion: string
  firmwareCode: string
  firmwareConfig: WirelessFirmwareConfig
  flashCount: number
  lastTxRxAt: number
  oledLines: [string, string, string, string]
  leds: {
    d6?: boolean
    d7?: boolean
    led1?: boolean
    buzzer?: boolean
  }
}

export interface AtLogEntry {
  id: number
  timestamp: string
  channel: WirelessChapterId
  direction: 'TX' | 'RX' | 'RF' | 'CLOUD' | 'SYS'
  text: string
  detail?: string
  ok: boolean
  sourceAction?: string
}

export interface Rs485LogEntry {
  id: number
  timestamp: string
  channel: WirelessChapterId
  direction: 'TX' | 'RX'
  hex: string
  cmdName: string
  summary: string
  ok: boolean
  frame: ProtocolFrame
  segments: FrameSegment[]
}

export interface CloudMessageEntry {
  id: number
  timestamp: string
  protocol: 'CoAP' | 'TCP' | 'UDP'
  direction: 'UP' | 'DOWN'
  deviceId: string
  topic: string
  payload: string
  valueLabel: string
}

export interface WifiApScanItem {
  ecn: number
  ssid: string
  rssi: number
  mac: string
  channel: number
}

export interface ZigbeeNodeInfo {
  moduleId: WirelessModuleId
  role: 'Coordinator' | 'Router' | 'EndDevice'
  shortAddr: string
  parentAddr: string
  joined: boolean
  inGroup1: boolean
  lastHeartbeatHex: string
}

export interface WirelessBenchSnapshot {
  power: boolean
  busMode: 'RS485' | 'RS232'
  comPort: string
  hostBaud: number
  serialOpen: boolean
  debuggerTool: DebuggerType
  debuggerSlot: string | null
  slots: Record<string, WirelessModuleId | null>
  modules: Record<WirelessModuleId, WirelessModuleRuntime>

  /** 物理外设与环境参数 */
  antennas: {
    '2.4g': boolean
    '433m': boolean
    gsm: boolean
  }
  simCards: {
    nbiot: boolean
    lte4g: boolean
  }
  env: {
    tempC: number
    humiPct: number
    lightLux: number
  }
  stepperAngleDeg: number
  stepperLastDir: 'CW' | 'CCW' | 'STOP'

  /** WiFi 状态 */
  wifi: {
    mode: 1 | 2 | 3
    apSsid: string
    apPwd: string
    apChannel: number
    apCreated: boolean
    staJoined: boolean
    staIp: string
    cipMux: 0 | 1
    serverOpen: boolean
    serverPort: number
    clientConnected: boolean
    targetIp: string
    targetPort: number
    scanResults: WifiApScanItem[]
    lastLightLux: number | null
  }

  /** BLE 状态 */
  ble: {
    roleI: 'Central' | 'Peripheral'
    roleII: 'Central' | 'Peripheral'
    connected: boolean
    notifyEnabled: boolean
    osalDualRunning: boolean
    osalLedTaskPaused: boolean
    osalSumTaskPaused: boolean
    osalSumValue: number
    lastKeyPressed: string
    lastCipherHex: string
    lastPlaintext: string
    lastSubPackets: string[]
    lastTempC: number | null
    lastHumiPct: number | null
  }

  /** ZigBee 状态 */
  zigbee: {
    networkFormed: boolean
    panId: number
    channel: number
    topologyMode: 'star' | 'tree'
    boundPair: boolean
    nodes: ZigbeeNodeInfo[]
    lastTempC: number | null
    lastHumiPct: number | null
  }

  /** LoRa 状态 */
  lora: {
    hostFreqKhz: number
    slaveFreqKhz: number
    configMode: boolean
    lastConfigAckHex: string
    lastHostMsg: string
    lastTempC: number | null
    lastHumiPct: number | null
  }

  /** NB-IoT 状态 */
  nbiot: {
    cfun: 0 | 1
    scrambling: boolean
    siAvoid: boolean
    autoConnect: boolean
    registered: boolean
    ipAddr: string
    socketId: number | null
    coapObserved: boolean
    csq: number
    rsrp: number
    rsrq: number
    snr: number
    ecl: 0 | 1 | 2
    pendingDownlinkHex: string
    lastMsgId: number
  }

  /** 4G EC20 状态 */
  lte4g: {
    simReady: boolean
    cregOk: boolean
    cgregOk: boolean
    pdpActive: boolean
    ipAddr: string
    socketProto: 'NONE' | 'TCP' | 'UDP'
    socketOpen: boolean
    csq: number
  }

  /** 日志与云平台 */
  atLogs: AtLogEntry[]
  rs485Logs: Rs485LogEntry[]
  cloudLogs: CloudMessageEntry[]
  completedSteps: Record<string, boolean>
}

export interface WirelessActionResult {
  ok: boolean
  message: string
}

let logSeq = 1
function nowStr(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`
}

function defaultOledFor(id: WirelessModuleId, cfg: WirelessFirmwareConfig): [string, string, string, string] {
  switch (id) {
    case 'wifiI':
      return ['WiFi HOST (ESP)', `SSID:${cfg.wifiSsid.slice(0, 11)}`, `IP:${cfg.wifiIp}`, 'Mode:Standby']
    case 'wifiII':
      return ['WiFi SLAVE(ESP)', 'STA:Disconnected', 'Lux:--  D6:OFF', 'USART2:115200']
    case 'bleI':
      return ['CC2541 Central', 'OSAL Ready', 'BLE:Idle', 'KEY1/2/3 Ready']
    case 'bleII':
      return ['CC2541 Periph', 'Adv:SimpleBLE', 'Char6:Notify', 'RS485 Bridge']
    case 'zigbeeCoord':
      return ['ZigBee Coord', `PAN:0x${cfg.zigbeePanId.toString(16).toUpperCase()}`, `CH:${cfg.zigbeeChannel} 0x0000`, 'NWK:Idle']
    case 'cc2530SensorI':
      return ['CC2530 Sensor I', 'Role:Router', 'T:24.5C H:56.0%', 'RS485:00000211']
    case 'cc2530SensorII':
      return ['CC2530 SensorII', 'Role:EndDevice', 'LED:OFF BEEP:0', 'Group:0x0001']
    case 'loraI':
      return ['LoRa HOST UM402', `F:${cfg.loraFreqKhz}kHz`, 'SETA:0 SETB:0', 'Wait RF Data..']
    case 'loraII':
      return ['LoRa SLAVE UM402', `F:${cfg.loraFreqKhz}kHz`, 'D6:OFF D7:OFF', 'KEY1/KEY2 Ready']
    case 'nbiot':
      return ['NB-IoT BC95-B5', 'Band5 CoAP', 'NET:Offline', `ID:${cfg.deviceId.slice(-8)}`]
    case 'lte4g':
      return ['4G LTE EC20', 'TCP/UDP Cloud', 'NET:Offline', `ID:${cfg.deviceId.slice(-8)}`]
    default:
      return ['28BYJ-48 Motor', 'RS485:0000020B', 'Angle: 0 deg', 'State:STOP']
  }
}

export function createInitialWirelessBenchState(): WirelessBenchSnapshot {
  const slots: Record<string, WirelessModuleId | null> = {}
  for (const s of WIRELESS_SLOTS) slots[s.id] = null

  const modules = {} as Record<WirelessModuleId, WirelessModuleRuntime>
  for (const id of Object.keys(WIRELESS_MODULES) as WirelessModuleId[]) {
    const cfg = createDefaultWirelessFirmwareConfig(id)
    modules[id] = {
      id,
      flashed: true,
      isCustomFirmware: false,
      firmwareVersion: 'v2.0-Factory',
      firmwareCode: generateWirelessFirmwareSource(id, cfg),
      firmwareConfig: cfg,
      flashCount: 0,
      lastTxRxAt: 0,
      oledLines: defaultOledFor(id, cfg),
      leds: { d6: false, d7: false, led1: false, buzzer: false },
    }
  }

  return {
    power: false,
    busMode: 'RS485',
    comPort: 'COM3',
    hostBaud: 57600,
    serialOpen: false,
    debuggerTool: 'J-Link 20P',
    debuggerSlot: null,
    slots,
    modules,
    antennas: { '2.4g': true, '433m': true, gsm: true },
    simCards: { nbiot: true, lte4g: true },
    env: { tempC: 25.4, humiPct: 56.8, lightLux: 420 },
    stepperAngleDeg: 0,
    stepperLastDir: 'STOP',
    wifi: {
      mode: 3,
      apSsid: 'FT_ESP8266_AP',
      apPwd: '12345678',
      apChannel: 11,
      apCreated: false,
      staJoined: false,
      staIp: '192.168.4.2',
      cipMux: 0,
      serverOpen: false,
      serverPort: 8080,
      clientConnected: false,
      targetIp: '192.168.4.1',
      targetPort: 8080,
      scanResults: [],
      lastLightLux: null,
    },
    ble: {
      roleI: 'Central',
      roleII: 'Peripheral',
      connected: false,
      notifyEnabled: false,
      osalDualRunning: false,
      osalLedTaskPaused: false,
      osalSumTaskPaused: false,
      osalSumValue: 0,
      lastKeyPressed: '—',
      lastCipherHex: '',
      lastPlaintext: '',
      lastSubPackets: [],
      lastTempC: null,
      lastHumiPct: null,
    },
    zigbee: {
      networkFormed: false,
      panId: 0x1234,
      channel: 11,
      topologyMode: 'star',
      boundPair: false,
      nodes: [
        { moduleId: 'zigbeeCoord', role: 'Coordinator', shortAddr: '0x0000', parentAddr: '0x0000', joined: false, inGroup1: true, lastHeartbeatHex: '' },
        { moduleId: 'cc2530SensorI', role: 'Router', shortAddr: '0x143E', parentAddr: '0x0000', joined: false, inGroup1: true, lastHeartbeatHex: '' },
        { moduleId: 'cc2530SensorII', role: 'EndDevice', shortAddr: '0x796F', parentAddr: '0x0000', joined: false, inGroup1: true, lastHeartbeatHex: '' },
      ],
      lastTempC: null,
      lastHumiPct: null,
    },
    lora: {
      hostFreqKhz: 422000,
      slaveFreqKhz: 422000,
      configMode: false,
      lastConfigAckHex: '',
      lastHostMsg: '',
      lastTempC: null,
      lastHumiPct: null,
    },
    nbiot: {
      cfun: 1,
      scrambling: true,
      siAvoid: true,
      autoConnect: true,
      registered: false,
      ipAddr: '',
      socketId: null,
      coapObserved: false,
      csq: 21,
      rsrp: -86,
      rsrq: -9,
      snr: 14,
      ecl: 0,
      pendingDownlinkHex: '',
      lastMsgId: 0x1020,
    },
    lte4g: {
      simReady: false,
      cregOk: false,
      cgregOk: false,
      pdpActive: false,
      ipAddr: '',
      socketProto: 'NONE',
      socketOpen: false,
      csq: 25,
    },
    atLogs: [],
    rs485Logs: [],
    cloudLogs: [],
    completedSteps: {},
  }
}

/** 轻量确定性 16B 块加密模拟（演示 CC2541 AES-128 密钥完全一致才能正确解密的雪崩效应） */
function pseudoAes128Transform(bytes: number[], keyStr: string, encrypt: boolean): number[] {
  const key = Array.from(keyStr.padEnd(16, '0').slice(0, 16)).map((c) => c.charCodeAt(0) & 0xff)
  const padded = [...bytes]
  while (padded.length < 16) padded.push(0x20)
  const block = padded.slice(0, 16)
  // 计算全密钥摘要，保证单字符密钥错误即导致全块雪崩乱码
  let digest = 0x5a
  for (let i = 0; i < 16; i++) digest = ((digest * 33) ^ key[i]) & 0xff
  const roundKey = key.map((k, i) => (k ^ digest ^ ((i * 29 + 17) & 0xff)) & 0xff)

  if (encrypt) {
    const out = new Array<number>(16)
    for (let i = 0; i < 16; i++) {
      const shifted = block[(i + 5) % 16]
      out[i] = ((shifted ^ roundKey[i]) + ((roundKey[(i + 3) % 16] & 0x7f) + 13)) & 0xff
    }
    return out
  }
  const out = new Array<number>(16)
  for (let i = 0; i < 16; i++) {
    const unsub = (block[i] - ((roundKey[(i + 3) % 16] & 0x7f) + 13) + 256) & 0xff
    out[(i + 5) % 16] = (unsub ^ roundKey[i]) & 0xff
  }
  return out
}

export class WirelessSimulator {
  state: WirelessBenchSnapshot

  constructor(state?: WirelessBenchSnapshot) {
    this.state = state ?? createInitialWirelessBenchState()
  }

  markStep(stepId: string): void {
    this.state.completedSteps[stepId] = true
  }

  findModuleSlot(id: WirelessModuleId): string | null {
    for (const [slotId, mod] of Object.entries(this.state.slots)) {
      if (mod === id) return slotId
    }
    return null
  }

  isModulePowered(id: WirelessModuleId): boolean {
    return this.state.power && this.findModuleSlot(id) !== null
  }

  private touchModule(id: WirelessModuleId): void {
    this.state.modules[id].lastTxRxAt = Date.now()
  }

  addAtLog(
    channel: WirelessChapterId,
    direction: AtLogEntry['direction'],
    text: string,
    ok = true,
    detail?: string,
    sourceAction?: string,
  ): void {
    this.state.atLogs.unshift({
      id: logSeq++,
      timestamp: nowStr(),
      channel,
      direction,
      text,
      detail,
      ok,
      sourceAction,
    })
    if (this.state.atLogs.length > 140) this.state.atLogs.length = 140
  }

  private recordRs485Exchange(
    channel: WirelessChapterId,
    targetId: readonly [number, number, number, number],
    cmdCat: number,
    reqCode: number,
    reqPayload: number[],
    rspCode: number,
    rspPayload: number[],
    reqSummary: string,
    rspSummary: string,
  ): { req: ProtocolFrame; rsp: ProtocolFrame } {
    const commType = this.state.busMode === 'RS485' ? COMM_TYPE_RS485 : COMM_TYPE_RS232
    const req = buildFrame({
      commType,
      cmdType: CMD_TYPE_DOWN_DIRECT,
      localId: HOST_ADDR,
      targetId,
      cmdCategory: cmdCat,
      cmdCode: reqCode,
      payload: reqPayload,
    })
    const rsp = buildFrame({
      commType,
      cmdType: CMD_TYPE_UP_DIRECT,
      random: req.random,
      localId: targetId,
      targetId: HOST_ADDR,
      cmdCategory: cmdCat,
      cmdCode: rspCode,
      payload: rspPayload,
    })

    const pushFrame = (dir: 'TX' | 'RX', frame: ProtocolFrame, summary: string) => {
      const key = `${toHexByte(frame.cmdCategory)}:${toHexByte(frame.cmdCode)}`
      const cmdName = WIRELESS_RS485_CMD_NAMES[key] ?? `泛太指令 0x${key}`
      const segments = annotateFrame(frame).map((seg) =>
        seg.label === '指令码' ? { ...seg, meaning: cmdName } : seg,
      )
      this.state.rs485Logs.unshift({
        id: logSeq++,
        timestamp: nowStr(),
        channel,
        direction: dir,
        hex: frame.hex,
        cmdName,
        summary,
        ok: true,
        frame,
        segments,
      })
    }

    pushFrame('TX', req, reqSummary)
    pushFrame('RX', rsp, rspSummary)
    if (this.state.rs485Logs.length > 100) this.state.rs485Logs.length = 100
    return { req, rsp }
  }

  private addCloudLog(
    protocol: CloudMessageEntry['protocol'],
    direction: CloudMessageEntry['direction'],
    deviceId: string,
    topic: string,
    payload: string,
    valueLabel: string,
  ): void {
    this.state.cloudLogs.unshift({
      id: logSeq++,
      timestamp: nowStr(),
      protocol,
      direction,
      deviceId,
      topic,
      payload,
      valueLabel,
    })
    if (this.state.cloudLogs.length > 60) this.state.cloudLogs.length = 60
  }

  private ensureReady(channel: WirelessChapterId, modId: WirelessModuleId, requireSerial = true): WirelessActionResult | null {
    const spec = WIRELESS_MODULES[modId]
    if (!this.findModuleSlot(modId)) {
      return { ok: false, message: `未安装【${spec.name}】，请先将其装入左侧 F-Table 底座或点击【一键装配本实验】。` }
    }
    if (!this.state.power) {
      return { ok: false, message: '底座未上电，请先打开底座电源开关！' }
    }
    if (requireSerial && !this.state.serialOpen) {
      return { ok: false, message: `虚拟串口 ${this.state.comPort} 尚未打开，请先点击【打开串口】。` }
    }
    const fwBaud = this.state.modules[modId].firmwareConfig.baudRate
    if (requireSerial && fwBaud !== this.state.hostBaud) {
      this.addAtLog(channel, 'RX', `▒▒?▒[波特率失配: 上位机 ${this.state.hostBaud} vs 固件 ${fwBaud} bps]`, false)
      return {
        ok: false,
        message: `串口波特率不匹配！${spec.shortName} 当前固件为 ${fwBaud} bps，上位机为 ${this.state.hostBaud} bps，请调至一致。`,
      }
    }
    return null
  }

  // ==================== 底座与硬件管理 ====================

  setPower(on: boolean): WirelessActionResult {
    this.state.power = on
    if (!on) {
      this.state.wifi.clientConnected = false
      this.state.wifi.serverOpen = false
      this.state.ble.connected = false
      this.state.ble.osalDualRunning = false
      this.state.zigbee.networkFormed = false
      this.state.zigbee.nodes.forEach((n) => (n.joined = false))
      this.state.nbiot.registered = false
      this.state.nbiot.socketId = null
      this.state.nbiot.coapObserved = false
      this.state.lte4g.simReady = false
      this.state.lte4g.cregOk = false
      this.state.lte4g.cgregOk = false
      this.state.lte4g.pdpActive = false
      this.state.lte4g.socketOpen = false
      for (const m of Object.values(this.state.modules)) {
        m.leds = { d6: false, d7: false, led1: false, buzzer: false }
      }
    } else {
      for (const slotMod of Object.values(this.state.slots)) {
        if (slotMod) {
          const rt = this.state.modules[slotMod]
          rt.oledLines = defaultOledFor(slotMod, rt.firmwareConfig)
        }
      }
    }
    return { ok: true, message: on ? 'F-Table 底座已上电（3.3V / 5V 供电正常）。' : 'F-Table 底座已断电，现在可安全插拔无线模块。' }
  }

  setBusMode(mode: 'RS485' | 'RS232'): void {
    this.state.busMode = mode
  }

  setSerialOpen(open: boolean): void {
    this.state.serialOpen = open
  }

  setHostBaud(baud: number): void {
    this.state.hostBaud = baud
  }

  setEnv(partial: Partial<WirelessBenchSnapshot['env']>): void {
    if (typeof partial.tempC === 'number') this.state.env.tempC = Math.round(partial.tempC * 10) / 10
    if (typeof partial.humiPct === 'number') this.state.env.humiPct = Math.round(partial.humiPct * 10) / 10
    if (typeof partial.lightLux === 'number') this.state.env.lightLux = Math.round(partial.lightLux)
    this.state.modules.cc2530SensorI.oledLines[2] = `T:${this.state.env.tempC.toFixed(1)}C H:${this.state.env.humiPct.toFixed(0)}%`
  }

  setAntenna(type: Exclude<AntennaType, 'none'>, attached: boolean): WirelessActionResult {
    this.state.antennas[type] = attached
    if (type === 'gsm') {
      this.state.nbiot.csq = attached ? 21 : 99
      this.state.nbiot.rsrp = attached ? -86 : -140
      this.state.lte4g.csq = attached ? 25 : 99
    }
    const labelMap = { '2.4g': '2.4G 胶棒天线 (CC2530)', '433m': '433M 胶棒天线 (LoRa)', gsm: 'GSM 胶棒天线 (NB/4G)' }
    return { ok: true, message: `${labelMap[type]} 已${attached ? '旋紧接入' : '拆下（信号将大幅衰减）'}。` }
  }

  setSimCard(slot: 'nbiot' | 'lte4g', inserted: boolean): WirelessActionResult {
    this.state.simCards[slot] = inserted
    if (!inserted && slot === 'nbiot') {
      this.state.nbiot.registered = false
      this.state.nbiot.coapObserved = false
    }
    if (!inserted && slot === 'lte4g') {
      this.state.lte4g.simReady = false
      this.state.lte4g.pdpActive = false
      this.state.lte4g.socketOpen = false
    }
    const name = slot === 'nbiot' ? 'NB-IoT 物联网卡' : '4G USIM 卡'
    return { ok: true, message: `${name} 已${inserted ? '插入卡槽' : '拔出（查卡将报 ERROR）'}。` }
  }

  installModule(id: WirelessModuleId, slotId: string): WirelessActionResult {
    if (this.state.power) {
      return { ok: false, message: '带电禁止插拔模块！请先关闭底座电源开关。' }
    }
    const slot = WIRELESS_SLOTS.find((s) => s.id === slotId)
    if (!slot) return { ok: false, message: `未知槽位 ${slotId}` }
    const spec = WIRELESS_MODULES[id]
    if (spec.slotSize !== slot.size) {
      return { ok: false, message: `${spec.shortName} 为小尺寸无线板，只能安装至左侧小槽位 SL01T~SL06T。` }
    }
    const existing = this.findModuleSlot(id)
    if (existing && existing !== slotId) {
      this.state.slots[existing] = null
      if (this.state.debuggerSlot === existing) this.state.debuggerSlot = null
    }
    this.state.slots[slotId] = id
    return { ok: true, message: `已将【${spec.name}】磁吸装配到 ${slotId}。` }
  }

  detachSlot(slotId: string): WirelessActionResult {
    if (this.state.power) return { ok: false, message: '带电禁止拆卸模块，请先关闭底座电源。' }
    const mod = this.state.slots[slotId]
    if (!mod) return { ok: false, message: `${slotId} 当前为空槽位。` }
    this.state.slots[slotId] = null
    if (this.state.debuggerSlot === slotId) this.state.debuggerSlot = null
    return { ok: true, message: `已从 ${slotId} 拆下【${WIRELESS_MODULES[mod].shortName}】。` }
  }

  attachDebugger(slotId: string | null, tool?: DebuggerType): WirelessActionResult {
    if (tool) this.state.debuggerTool = tool
    if (!slotId) {
      this.state.debuggerSlot = null
      return { ok: true, message: '已断开仿真器连接线。' }
    }
    const modId = this.state.slots[slotId]
    if (!modId) return { ok: false, message: `${slotId} 为空槽位，无法连接仿真器。` }
    const spec = WIRELESS_MODULES[modId]
    if (spec.debuggerType !== this.state.debuggerTool) {
      return {
        ok: false,
        message: `仿真器接口不匹配！${spec.shortName} (${spec.mcu}) 需要【${spec.debuggerType}】，当前选择的是【${this.state.debuggerTool}】。`,
      }
    }
    this.state.debuggerSlot = slotId
    return { ok: true, message: `已通过 ${spec.debuggerType} 连接至 ${slotId} (${spec.shortName})。` }
  }

  flashModule(id: WirelessModuleId, sourceCode: string): { ok: boolean; message: string; compile: WirelessCompileResult } {
    const compile = compileWirelessFirmware(id, sourceCode)
    if (!compile.ok) {
      return { ok: false, message: `编译失败：${compile.errors[0]}`, compile }
    }
    const slotId = this.findModuleSlot(id)
    const spec = WIRELESS_MODULES[id]
    if (!slotId) return { ok: false, message: `烧录失败：${spec.shortName} 未安装到实验台底座。`, compile }
    if (!this.state.power) return { ok: false, message: '烧录失败：请先开启底座电源再进行仿真器烧录。', compile }
    if (this.state.debuggerSlot !== slotId || this.state.debuggerTool !== spec.debuggerType) {
      return {
        ok: false,
        message: `烧录失败：请先在底座上将【${spec.debuggerType}】连接到 ${slotId} (${spec.shortName})！`,
        compile,
      }
    }

    const rt = this.state.modules[id]
    rt.firmwareCode = sourceCode
    rt.firmwareConfig = compile.config
    rt.flashed = true
    rt.isCustomFirmware = true
    rt.flashCount += 1
    rt.firmwareVersion = `v2.${rt.flashCount}-Custom`
    rt.oledLines = defaultOledFor(id, compile.config)

    // 同步实时生效的无线关键参数
    if (id === 'loraI') this.state.lora.hostFreqKhz = compile.config.loraFreqKhz
    if (id === 'loraII') this.state.lora.slaveFreqKhz = compile.config.loraFreqKhz
    if (id === 'zigbeeCoord') {
      this.state.zigbee.panId = compile.config.zigbeePanId
      this.state.zigbee.channel = compile.config.zigbeeChannel
    }
    if (id === 'wifiI') {
      this.state.wifi.apSsid = compile.config.wifiSsid
      this.state.wifi.apPwd = compile.config.wifiPwd
      this.state.wifi.targetIp = compile.config.wifiIp
      this.state.wifi.serverPort = compile.config.wifiPort
    }

    this.touchModule(id)
    return {
      ok: true,
      message: `${spec.debuggerType} 烧录校验成功！${spec.shortName} 已更新为 ${rt.firmwareVersion} 并复位生效。`,
      compile,
    }
  }

  quickSetupExperiment(expId: string): WirelessActionResult {
    const exp = getWirelessExperimentById(expId)
    this.setPower(false)
    for (const s of WIRELESS_SLOTS) this.state.slots[s.id] = null
    for (const [slotId, modId] of Object.entries(exp.preferredSlots)) {
      this.state.slots[slotId] = modId
    }
    if (exp.needsAntenna && exp.needsAntenna !== 'none') {
      this.setAntenna(exp.needsAntenna, true)
    }
    if (exp.needsSim) {
      if (exp.chapter === 'nbiot') this.setSimCard('nbiot', true)
      if (exp.chapter === 'lte4g') this.setSimCard('lte4g', true)
    }
    const primaryMod = exp.requiredModules[0]
    this.state.debuggerTool = WIRELESS_MODULES[primaryMod].debuggerType
    this.state.debuggerSlot = this.findModuleSlot(primaryMod)
    this.state.busMode = 'RS485'
    this.state.hostBaud = this.state.modules[primaryMod].firmwareConfig.baudRate
    this.setPower(true)
    this.state.serialOpen = true
    if (exp.id === 'wifi-1') this.markStep('wifi-1-setup')
    if (exp.id === 'lora-1') this.markStep('lora-1-ant')
    if (exp.id === 'lora-3') this.markStep('lora-3-setup')
    if (exp.id === 'lora-4') this.markStep('lora-4-setup')
    return { ok: true, message: `已一键装配实验 ${exp.code}《${exp.title}》并上电打开串口。` }
  }

  resetToFactory(): void {
    const fresh = createInitialWirelessBenchState()
    Object.assign(this.state, fresh)
  }

  private driveStepperInternal(channel: WirelessChapterId, angleDeg: number, viaLabel: string): WirelessActionResult {
    if (!this.isModulePowered('stepperMotor')) {
      return { ok: false, message: '步进电机执行模块 (00 00 02 0B) 未安装或未上电，无法执行旋转！' }
    }
    const clamped = Math.max(-360, Math.min(360, Math.round(angleDeg)))
    const dirByte = clamped > 0 ? 0x01 : clamped < 0 ? 0x02 : 0x03
    const absDeg = Math.abs(clamped)
    const dirLabel: 'CW' | 'CCW' | 'STOP' = clamped > 0 ? 'CW' : clamped < 0 ? 'CCW' : 'STOP'
    const payload = [dirByte, (absDeg >> 8) & 0xff, absDeg & 0xff, 0x20, 0x26, 0x11, 0x30, 0x12, 0x00, 0x00, 0x00]
    this.recordRs485Exchange(
      channel,
      this.state.modules.stepperMotor.firmwareConfig.rs485Addr,
      0x06,
      0x59,
      payload,
      0x5a,
      [dirByte, (absDeg >> 8) & 0xff, absDeg & 0xff, 0x01],
      `${viaLabel} 下发步进电机 ${dirLabel} ${absDeg}°`,
      `28BYJ-48 步进电机执行完成 (${dirLabel} ${absDeg}°)`,
    )
    this.state.stepperAngleDeg = (this.state.stepperAngleDeg + clamped) % 360
    this.state.stepperLastDir = dirLabel
    this.state.modules.stepperMotor.oledLines = [
      '28BYJ-48 Motor',
      `Cmd:${dirLabel} ${absDeg} deg`,
      `Pos:${this.state.stepperAngleDeg} deg`,
      `Via:${viaLabel}`,
    ]
    this.touchModule('stepperMotor')
    return { ok: true, message: `步进电机已按 ${dirLabel} 方向旋转 ${absDeg}°（当前指针 ${this.state.stepperAngleDeg}°）。` }
  }

  private pollRs485TempHumi(channel: WirelessChapterId, viaLabel: string): { ok: true; tempC: number; humiPct: number; frames: [ProtocolFrame, ProtocolFrame] } | { ok: false; message: string } {
    if (!this.isModulePowered('cc2530SensorI')) {
      return { ok: false, message: 'CC2530 传感器模块 I (00 00 02 11) 未安装或未上电，RS485 采集超时！' }
    }
    const tVal = Math.round(this.state.env.tempC * 10)
    const hVal = Math.round(this.state.env.humiPct * 10)
    const addr = this.state.modules.cc2530SensorI.firmwareConfig.rs485Addr
    const tempEx = this.recordRs485Exchange(
      channel,
      addr,
      0x04,
      0x01,
      [0x00],
      0x02,
      [0x33, 0x00, (tVal >> 8) & 0xff, tVal & 0xff],
      `${viaLabel} RS485 采集温度 (0x04 0x01)`,
      `温度传感器应答 ${this.state.env.tempC.toFixed(1)} ℃ (raw 0x${tVal.toString(16).toUpperCase()})`,
    )
    const humiEx = this.recordRs485Exchange(
      channel,
      addr,
      0x04,
      0x1b,
      [0x00],
      0x1c,
      [0x33, 0x00, (hVal >> 8) & 0xff, hVal & 0xff],
      `${viaLabel} RS485 采集湿度 (0x04 0x1B)`,
      `湿度传感器应答 ${this.state.env.humiPct.toFixed(1)} %RH (raw 0x${hVal.toString(16).toUpperCase()})`,
    )
    this.touchModule('cc2530SensorI')
    return { ok: true, tempC: this.state.env.tempC, humiPct: this.state.env.humiPct, frames: [tempEx.rsp, humiEx.rsp] }
  }

  // ==================== 1. WiFi (ESP8266 · Labs 1.1~1.7) ====================

  wifiSendAt(rawCmd: string, target: 'wifiI' | 'wifiII' = 'wifiI'): WirelessActionResult {
    const modId = this.findModuleSlot(target) ? target : this.findModuleSlot('wifiI') ? 'wifiI' : 'wifiII'
    const err = this.ensureReady('wifi', modId)
    if (err) return err

    const cmd = rawCmd.trim()
    if (!cmd) return { ok: false, message: '请输入有效的 ESP8266 AT 指令。' }
    const upper = cmd.toUpperCase()
    this.touchModule(modId)
    this.addAtLog('wifi', 'TX', `${cmd}\\r\\n`, true, `${WIRELESS_MODULES[modId].shortName} -> ESP8266`, 'wifi:at')

    if (upper === 'AT') {
      this.addAtLog('wifi', 'RX', 'OK', true, 'AT 链路握手正常', 'wifi:at')
      this.markStep('wifi-1-at')
      return { ok: true, message: 'ESP8266 响应 OK。' }
    }
    if (upper === 'AT+RST' || upper === 'AT+RESTORE') {
      this.state.wifi.clientConnected = false
      this.state.wifi.serverOpen = false
      this.addAtLog('wifi', 'RX', 'OK\nready', true, upper === 'AT+RESTORE' ? '已恢复出厂配置并重启' : 'ESP8266 软复位完成', 'wifi:at')
      this.state.modules[modId].oledLines[3] = 'ESP8266 ready'
      this.markStep('wifi-1-rst')
      return { ok: true, message: `${upper} 执行成功，模块已重启 ready。` }
    }
    const modeMatch = upper.match(/^AT\+CWMODE=([123])$/)
    if (modeMatch) {
      const m = Number(modeMatch[1]) as 1 | 2 | 3
      this.state.wifi.mode = m
      const label = m === 1 ? 'STA' : m === 2 ? 'AP' : 'STA+AP'
      this.addAtLog('wifi', 'RX', 'OK', true, `WiFi 模式已切换为 ${label}`, 'wifi:mode')
      this.state.modules[modId].oledLines[3] = `Mode:${label}`
      if (m === 3) this.markStep('wifi-2-mode')
      if (m === 1 || m === 3) this.markStep('wifi-3-mode')
      return { ok: true, message: `已设置工作模式为 CWMODE=${m} (${label})。` }
    }
    const sapMatch = cmd.match(/^AT\+CWSAP="([^"]+)","([^"]*)",(\d+),(\d+)$/i)
    if (sapMatch) {
      if (this.state.wifi.mode === 1) {
        this.addAtLog('wifi', 'RX', 'ERROR', false, '当前为纯 STA 模式 (CWMODE=1)，无法创建 AP 热点', 'wifi:sap')
        return { ok: false, message: 'ERROR：请先设置 AT+CWMODE=2 或 3 再执行 AT+CWSAP！' }
      }
      if (Number(sapMatch[4]) !== 0 && sapMatch[2].length < 8) {
        this.addAtLog('wifi', 'RX', 'ERROR', false, 'WPA/WPA2 热点密码长度不能少于 8 位', 'wifi:sap')
        return { ok: false, message: 'ERROR：加密模式下热点密码至少 8 位。' }
      }
      this.state.wifi.apSsid = sapMatch[1]
      this.state.wifi.apPwd = sapMatch[2]
      this.state.wifi.apChannel = Number(sapMatch[3])
      this.state.wifi.apCreated = true
      this.state.modules[modId].oledLines[1] = `AP:${sapMatch[1].slice(0, 13)}`
      this.state.modules[modId].oledLines[2] = 'IP:192.168.4.1'
      this.addAtLog('wifi', 'RX', 'OK', true, `热点 "${sapMatch[1]}" (Ch ${sapMatch[3]}) 创建成功`, 'wifi:sap')
      this.markStep('wifi-2-ap')
      this.markStep('wifi-5-ap')
      return { ok: true, message: `AP 热点 "${sapMatch[1]}" 创建成功 (192.168.4.1)。` }
    }
    const japMatch = cmd.match(/^AT\+CWJAP="([^"]+)","([^"]*)"$/i)
    if (japMatch) {
      if (this.state.wifi.mode === 2) {
        this.addAtLog('wifi', 'RX', 'ERROR', false, '当前为纯 AP 模式 (CWMODE=2)，不支持 STA 入网', 'wifi:jap')
        return { ok: false, message: 'ERROR：请先设置 AT+CWMODE=1 或 3。' }
      }
      this.state.wifi.staJoined = true
      this.state.modules[modId].oledLines[1] = `STA:${japMatch[1].slice(0, 12)}`
      this.state.modules[modId].oledLines[2] = `IP:${this.state.wifi.staIp}`
      this.addAtLog('wifi', 'RX', `WIFI CONNECTED\nWIFI GOT IP (${this.state.wifi.staIp})\nOK`, true, `成功接入热点 ${japMatch[1]}`, 'wifi:jap')
      this.markStep('wifi-2-sta')
      this.markStep('wifi-4-join')
      this.markStep('wifi-5-ap')
      return { ok: true, message: `STA 已接入 "${japMatch[1]}"，获得 IP ${this.state.wifi.staIp}。` }
    }
    if (upper === 'AT+CWLAP') {
      if (this.state.wifi.mode === 2) {
        this.addAtLog('wifi', 'RX', 'ERROR', false, '纯 AP 模式不可执行扫描，请先切至 CWMODE=1 或 3', 'wifi:mode')
        return { ok: false, message: 'ERROR：需先切至 STA 或 STA+AP 模式再扫描热点。' }
      }
      const list: WifiApScanItem[] = [
        { ecn: 3, ssid: this.state.wifi.apSsid, rssi: -38, mac: '5c:cf:7f:12:4a:01', channel: this.state.wifi.apChannel },
        { ecn: 3, ssid: 'NCIST_IoT_Lab307', rssi: -54, mac: 'a4:2b:8c:33:19:f0', channel: 6 },
        { ecn: 4, ssid: 'Fantai_Gateway_2.4G', rssi: -67, mac: 'ec:fa:bc:09:88:12', channel: 1 },
        { ecn: 0, ssid: 'Campus_Guest', rssi: -81, mac: 'd8:50:e6:41:7b:c4', channel: 11 },
      ]
      this.state.wifi.scanResults = list
      const lines = list.map((a) => `+CWLAP:(${a.ecn},"${a.ssid}",${a.rssi},"${a.mac}",${a.channel})`).join('\n')
      this.addAtLog('wifi', 'RX', `${lines}\nOK`, true, `扫描到 ${list.length} 个周边 2.4GHz 热点`, 'wifi:mode')
      this.markStep('wifi-3-scan')
      return { ok: true, message: `AT+CWLAP 扫描完成，共发现 ${list.length} 个热点。` }
    }
    const muxMatch = upper.match(/^AT\+CIPMUX=([01])$/)
    if (muxMatch) {
      this.state.wifi.cipMux = Number(muxMatch[1]) as 0 | 1
      this.addAtLog('wifi', 'RX', 'OK', true, this.state.wifi.cipMux === 1 ? '已开启多连接模式' : '已切换为单连接模式', 'wifi:socket')
      return { ok: true, message: `AT+CIPMUX=${muxMatch[1]} 设置成功。` }
    }
    const srvMatch = upper.match(/^AT\+CIPSERVER=([01]),(\d+)$/)
    if (srvMatch) {
      if (srvMatch[1] === '1' && this.state.wifi.cipMux !== 1) {
        this.addAtLog('wifi', 'RX', 'ERROR', false, '开启 TCP Server 前必须先发送 AT+CIPMUX=1！', 'wifi:socket')
        return { ok: false, message: 'ERROR：ESP8266 要求先执行 AT+CIPMUX=1 才能开启 AT+CIPSERVER！' }
      }
      this.state.wifi.serverOpen = srvMatch[1] === '1'
      this.state.wifi.serverPort = Number(srvMatch[2])
      this.state.modules[modId].oledLines[3] = this.state.wifi.serverOpen ? `SRV:${srvMatch[2]} ON` : 'SRV:CLOSED'
      this.addAtLog('wifi', 'RX', 'OK', true, `TCP Server 端口 ${srvMatch[2]} ${this.state.wifi.serverOpen ? '已开启监听' : '已关闭'}`, 'wifi:socket')
      if (this.state.wifi.serverOpen) this.markStep('wifi-5-srv')
      return { ok: true, message: `TCP 服务端端口 ${srvMatch[2]} 已启动监听。` }
    }
    const startMatch = cmd.match(/^AT\+CIPSTART="(TCP|UDP)","([^"]+)",(\d+)$/i)
    if (startMatch) {
      this.state.wifi.targetIp = startMatch[2]
      this.state.wifi.targetPort = Number(startMatch[3])
      this.state.wifi.clientConnected = true
      this.state.modules[modId].oledLines[3] = `${startMatch[1].toUpperCase()}:CONNECTED`
      this.addAtLog('wifi', 'RX', 'CONNECT\nOK', true, `已建立 ${startMatch[1].toUpperCase()} 链路 -> ${startMatch[2]}:${startMatch[3]}`, 'wifi:socket')
      this.markStep('wifi-4-tcp')
      return { ok: true, message: `已连接至 ${startMatch[2]}:${startMatch[3]} (${startMatch[1].toUpperCase()})。` }
    }
    if (upper === 'AT+CIPSTATUS') {
      const st = this.state.wifi.clientConnected || this.state.wifi.serverOpen ? 3 : 2
      this.addAtLog('wifi', 'RX', `STATUS:${st}\nOK`, true, st === 3 ? '已存在活动 Socket 连接' : '已获取 IP，无活动 Socket', 'wifi:socket')
      return { ok: true, message: `当前连接状态 STATUS:${st}。` }
    }

    this.addAtLog('wifi', 'RX', 'ERROR', false, `未识别或格式有误的 AT 指令：${cmd}`, 'wifi:at')
    return { ok: false, message: `ESP8266 返回 ERROR，请检查 AT 指令语法。` }
  }

  wifiQuickLinkDual(): WirelessActionResult {
    const err1 = this.ensureReady('wifi', 'wifiI')
    if (err1) return err1
    const err2 = this.ensureReady('wifi', 'wifiII')
    if (err2) return err2
    this.state.wifi.mode = 3
    this.state.wifi.apCreated = true
    this.state.wifi.staJoined = true
    this.state.wifi.cipMux = 1
    this.state.wifi.serverOpen = true
    this.state.wifi.clientConnected = true
    this.state.modules.wifiI.oledLines = ['WiFi HOST(SRV)', `AP:${this.state.wifi.apSsid.slice(0, 12)}`, `192.168.4.1:${this.state.wifi.serverPort}`, 'Client 0 Online']
    this.state.modules.wifiII.oledLines = ['WiFi SLAVE(CLI)', `STA:${this.state.wifi.apSsid.slice(0, 11)}`, `IP:${this.state.wifi.staIp}`, 'TCP:CONNECTED']
    this.touchModule('wifiI')
    this.touchModule('wifiII')
    this.addAtLog('wifi', 'RF', `HOST(192.168.4.1:${this.state.wifi.serverPort}) ⇄ SLAVE(${this.state.wifi.staIp}) TCP 双向 Socket 建立成功`, true, '已完成 CWMODE/CWSAP/CWJAP/CIPMUX/CIPSERVER/CIPSTART 全序列', 'wifi:socket')
    this.markStep('wifi-6-link')
    this.markStep('wifi-7-link')
    return { ok: true, message: 'WiFi 模块 I (TCP Server) 与模块 II (TCP Client) 无线链路已建立！' }
  }

  wifiSendSocketMsg(from: 'wifiI' | 'wifiII', text: string): WirelessActionResult {
    const err = this.ensureReady('wifi', from)
    if (err) return err
    if (!this.state.wifi.clientConnected && !this.state.wifi.serverOpen) {
      return { ok: false, message: '尚未建立 TCP/Socket 连接，请先启动服务端或建立连接！' }
    }
    const payload = text.trim()
    if (!payload) return { ok: false, message: '发送内容不能为空。' }
    const to: 'wifiI' | 'wifiII' = from === 'wifiI' ? 'wifiII' : 'wifiI'
    this.touchModule(from)
    this.addAtLog('wifi', 'TX', `AT+CIPSEND=${from === 'wifiI' ? '0,' : ''}${payload.length} -> "${payload}"`, true, `${WIRELESS_MODULES[from].shortName} 发送 ${payload.length} 字节`, 'wifi:socket')
    this.addAtLog('wifi', 'RX', `+IPD,${payload.length}:${payload}`, true, `${this.isModulePowered(to) ? WIRELESS_MODULES[to].shortName : '对端 Socket'} 收到无线数据`, 'wifi:socket')
    if (this.isModulePowered(to)) {
      this.touchModule(to)
      this.state.modules[to].oledLines[3] = `RX:${payload.slice(0, 13)}`
      // 实验 1.7：SLAVE 解析 D6=ON / D6=OFF 控灯
      if (to === 'wifiII' && (payload === 'D6=ON' || payload === 'D6=OFF')) {
        const ledOn = payload === 'D6=ON'
        this.state.modules.wifiII.leds.d6 = ledOn
        this.state.modules.wifiII.oledLines[2] = `Lux:${this.state.wifi.lastLightLux ?? '--'} D6:${ledOn ? 'ON' : 'OFF'}`
        this.markStep('wifi-7-d6')
      }
    }
    if (from === 'wifiII') {
      this.markStep('wifi-4-send')
      this.markStep('wifi-6-s2h')
    } else {
      this.markStep('wifi-5-push')
      this.markStep('wifi-6-h2s')
    }
    return { ok: true, message: `已经 WiFi Socket 发送 "${payload}"。` }
  }

  wifiCollectLight(): WirelessActionResult {
    const err1 = this.ensureReady('wifi', 'wifiI')
    if (err1) return err1
    const err2 = this.ensureReady('wifi', 'wifiII')
    if (err2) return err2
    if (!this.state.wifi.clientConnected) return { ok: false, message: '请先建立 WiFi I ↔ WiFi II 双板无线 Socket 链路！' }
    if (!this.isModulePowered('cc2530SensorI')) return { ok: false, message: '未装配传感节点 I，SLAVE 无法经 RS485 读取光照强度！' }

    const lux = this.state.env.lightLux
    this.recordRs485Exchange(
      'wifi',
      this.state.modules.cc2530SensorI.firmwareConfig.rs485Addr,
      0x04,
      0x47,
      [0x00],
      0x48,
      [0x33, 0x00, (lux >> 8) & 0xff, lux & 0xff],
      'SLAVE GetGuangQiangPro() 请求光照强度 (0x04 0x47)',
      `光照传感器应答 ${lux} Lux (0x${lux.toString(16).toUpperCase().padStart(4, '0')})`,
    )
    this.state.wifi.lastLightLux = lux
    this.state.modules.wifiII.oledLines[2] = `Lux:${lux} D6:${this.state.modules.wifiII.leds.d6 ? 'ON' : 'OFF'}`
    this.state.modules.wifiI.oledLines[2] = `Light: ${lux} Lux`
    this.state.modules.wifiI.oledLines[3] = 'RSSI:-38dBm OK'
    this.touchModule('wifiI')
    this.touchModule('wifiII')
    this.touchModule('cc2530SensorI')
    this.addAtLog('wifi', 'RF', `SLAVE -> HOST [+IPD] 光照强度: ${lux} Lux`, true, '实验 1.7 RS485 采集 + ESP8266 无线回传成功', 'wifi:light')
    this.markStep('wifi-7-lux')
    return { ok: true, message: `光照强度采集并无线传回主机成功：${lux} Lux。` }
  }

  // ==================== 2. BLE (CC2541 OSAL · Labs 2.1~2.8) ====================

  bleQueryOsalTasks(): WirelessActionResult {
    const err = this.ensureReady('ble', 'bleI')
    if (err) return err
    this.touchModule('bleI')
    const tasks = 'tasksArr[]: 0:LL -> 1:HAL -> 2:HCI -> 3:L2CAP -> 4:GAP -> 5:GATT -> 6:SimpleBLECentral'
    this.state.modules.bleI.oledLines = ['CC2541 OSAL v1.4', 'tasksCnt = 7', 'Active:Central', 'Loop:osal_run()']
    this.addAtLog('ble', 'SYS', tasks, true, 'OSAL 轮询任务表初始化完毕 (osalInitTasks)', 'ble:osal')
    this.markStep('ble-1-init')
    return { ok: true, message: 'OSAL 协议栈任务表自检完成（7 个任务就绪）。' }
  }

  bleUpdateOled(lines: [string, string, string, string]): WirelessActionResult {
    const err = this.ensureReady('ble', 'bleI')
    if (err) return err
    this.state.modules.bleI.oledLines = [
      lines[0].slice(0, 16) || ' ',
      lines[1].slice(0, 16) || ' ',
      lines[2].slice(0, 16) || ' ',
      lines[3].slice(0, 16) || ' ',
    ]
    this.touchModule('bleI')
    this.addAtLog('ble', 'SYS', `HalLcdWriteString("${lines[0]}", LINE_1..4)`, true, 'I2C (SCL=P1_2, SDA=P2_0) 刷新 0.96" OLED', 'ble:osal')
    this.markStep('ble-2-oled')
    return { ok: true, message: '已调用 HalLcdWriteString 刷新 BLE 模块 I 板载 OLED。' }
  }

  pressBoardKey(modId: WirelessModuleId, keyNum: 1 | 2 | 3): WirelessActionResult {
    if (!this.isModulePowered(modId)) {
      return { ok: false, message: `${WIRELESS_MODULES[modId].shortName} 未安装或未上电。` }
    }
    this.touchModule(modId)
    if (modId === 'bleI' || modId === 'bleII') {
      const keyName = `KEY${keyNum}`
      this.state.ble.lastKeyPressed = `${WIRELESS_MODULES[modId].shortName} ${keyName}`
      if (this.state.ble.osalDualRunning) {
        if (keyNum === 1) this.state.ble.osalLedTaskPaused = !this.state.ble.osalLedTaskPaused
        if (keyNum === 2) this.state.ble.osalSumTaskPaused = !this.state.ble.osalSumTaskPaused
        this.markStep('ble-4-ctrl')
      }
      this.state.modules[modId].oledLines[3] = `EVT:${keyName} sum=${this.state.ble.osalSumValue}`
      this.addAtLog('ble', 'SYS', `OSAL KEY_CHANGE -> ${keyName} pressed (${WIRELESS_MODULES[modId].shortName})`, true, 'HAL 按键中断投递至 HandleKeys()', 'ble:osal')
      this.markStep('ble-3-key')
      return { ok: true, message: `${WIRELESS_MODULES[modId].shortName} 触发 ${keyName} 按键事件！` }
    }
    if (modId === 'loraII') {
      const keyLabel = keyNum === 1 ? 'KEY1 pressed!' : 'KEY2 pressed!'
      this.state.modules.loraII.oledLines[3] = keyLabel
      if (this.isModulePowered('loraI')) {
        if (this.state.lora.hostFreqKhz !== this.state.lora.slaveFreqKhz) {
          this.addAtLog('lora', 'RF', `[频点失配丢包] SLAVE(${this.state.lora.slaveFreqKhz}kHz) -> HOST(${this.state.lora.hostFreqKhz}kHz) "${keyLabel}" 未收到`, false, '两板 UM402 频点不一致', 'lora:cfg')
          return { ok: false, message: `频点不匹配！LoRa I(${this.state.lora.hostFreqKhz}kHz) 与 LoRa II(${this.state.lora.slaveFreqKhz}kHz) 无法互通。` }
        }
        this.touchModule('loraI')
        this.state.modules.loraI.oledLines[3] = keyLabel
        this.addAtLog('lora', 'RX', keyLabel, true, 'LoRa II 无线按键事件已上报主机串口', 'lora:data')
        this.markStep('lora-2-key')
      }
      return { ok: true, message: `LoRa 从机按下 KEY${keyNum}，主机收到 "${keyLabel}"。` }
    }
    return { ok: true, message: `${WIRELESS_MODULES[modId].shortName} KEY${keyNum} 已触发。` }
  }

  bleSetDualTasks(running: boolean): WirelessActionResult {
    const err = this.ensureReady('ble', 'bleI', false)
    if (err) return err
    this.state.ble.osalDualRunning = running
    if (running) {
      this.state.ble.osalLedTaskPaused = false
      this.state.ble.osalSumTaskPaused = false
      this.markStep('ble-4-start')
      this.addAtLog('ble', 'SYS', 'osal_start_timerEx(LED1_EVT, 1000ms) + osal_start_timerEx(SUM_EVT, 1000ms)', true, 'OSAL 协作式双任务已启动', 'ble:osal')
    } else {
      this.state.modules.bleI.leds.led1 = false
      this.addAtLog('ble', 'SYS', 'OSAL 双任务定时调度已停止', true, undefined, 'ble:osal')
    }
    return { ok: true, message: running ? 'OSAL 双任务（LED1 1s 闪烁 + sum 累加）已启动！' : 'OSAL 双任务已停止。' }
  }

  bleTickDualTasks(): void {
    if (!this.state.ble.osalDualRunning || !this.isModulePowered('bleI')) return
    if (!this.state.ble.osalLedTaskPaused) {
      this.state.modules.bleI.leds.led1 = !this.state.modules.bleI.leds.led1
    }
    if (!this.state.ble.osalSumTaskPaused) {
      this.state.ble.osalSumValue += 1
    }
    this.state.modules.bleI.oledLines[1] = `LED1:${this.state.modules.bleI.leds.led1 ? 'ON ' : 'OFF'} (${this.state.ble.osalLedTaskPaused ? 'PAUSE' : 'RUN'})`
    this.state.modules.bleI.oledLines[2] = `sum = ${this.state.ble.osalSumValue} (${this.state.ble.osalSumTaskPaused ? 'PAUSE' : 'RUN'})`
  }

  bleAesEncrypt(plaintext: string, key: string): { ok: boolean; cipherHex: string; message: string } {
    const err = this.ensureReady('ble', 'bleI')
    if (err) return { ok: false, cipherHex: '', message: err.message }
    const plainBytes = Array.from(plaintext).map((c) => c.charCodeAt(0) & 0xff)
    const cipher = pseudoAes128Transform(plainBytes, key, true)
    const cipherHex = bytesToHex(cipher)
    this.state.ble.lastCipherHex = cipherHex
    this.state.ble.lastPlaintext = plaintext
    this.state.modules.bleI.oledLines = ['CC2541 AES-128', `In:${plaintext.slice(0, 12)}`, `Enc:${cipherHex.slice(0, 11)}`, 'HW Coproc OK']
    this.touchModule('bleI')
    this.addAtLog('ble', 'SYS', `AES-128 Encrypt("${plaintext}") => ${cipherHex}`, true, `Key="${key.padEnd(16, '0').slice(0, 16)}"`, 'ble:osal')
    this.markStep('ble-5-enc')
    return { ok: true, cipherHex, message: `AES-128 加密完成：${cipherHex}` }
  }

  bleAesDecrypt(cipherHex: string, key: string): { ok: boolean; output: string; matched: boolean; message: string } {
    const err = this.ensureReady('ble', 'bleI')
    if (err) return { ok: false, output: '', matched: false, message: err.message }
    const cleaned = cipherHex.replace(/[^0-9a-fA-F]/g, '')
    if (cleaned.length < 32) return { ok: false, output: '', matched: false, message: '请先执行加密或输入 16 字节十六进制密文。' }
    const bytes: number[] = []
    for (let i = 0; i < 32; i += 2) bytes.push(Number.parseInt(cleaned.slice(i, i + 2), 16))
    const plain = pseudoAes128Transform(bytes, key, false)
    const output = plain.map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '?')).join('').trimEnd()
    const matched = output === this.state.ble.lastPlaintext.slice(0, 16)
    this.state.modules.bleI.oledLines[2] = `Dec:${output.slice(0, 12)}`
    this.state.modules.bleI.oledLines[3] = matched ? 'Key Match OK!' : 'Key Error!'
    this.touchModule('bleI')
    this.addAtLog('ble', 'SYS', `AES-128 Decrypt(Key="${key.slice(0, 16)}") => "${output}"`, matched, matched ? '密钥一致，原文无损还原' : '密钥偏差触发雪崩效应，解密为乱码', 'ble:osal')
    this.markStep('ble-5-dec')
    return { ok: true, output, matched, message: matched ? `解密还原成功："${output}"` : `密钥错误，解出乱码："${output}"` }
  }

  bleConnectPair(): WirelessActionResult {
    const err1 = this.ensureReady('ble', 'bleI')
    if (err1) return err1
    const err2 = this.ensureReady('ble', 'bleII')
    if (err2) return err2
    this.state.ble.connected = true
    this.state.ble.notifyEnabled = true
    this.state.modules.bleI.oledLines = ['CC2541 Central', 'Conn:0x0000 OK', 'Char6 Notify:ON', 'WorkMode:Bridge']
    this.state.modules.bleII.oledLines = ['CC2541 Periph', 'Connected OK', 'MTU:20B Ready', 'RS485 Bridge']
    this.touchModule('bleI')
    this.touchModule('bleII')
    this.addAtLog('ble', 'RF', 'BLE Central(I) ⇄ Peripheral(II) 连接成功，GATT Char6 CCCD=0x0001 Notify 已开启', true, 'GAPCentralRole_EstablishLink OK', 'ble:conn')
    this.markStep('ble-6-conn')
    this.markStep('ble-7-conn')
    this.markStep('ble-8-conn')
    return { ok: true, message: 'BLE 主机与从机配对建链成功，已开启 Char6 透传通道。' }
  }

  blePassthrough(from: 'bleI' | 'bleII', text: string): WirelessActionResult {
    const err = this.ensureReady('ble', from)
    if (err) return err
    if (!this.state.ble.connected) return { ok: false, message: 'BLE 尚未建链，请先扫描并建立连接！' }
    const to: 'bleI' | 'bleII' = from === 'bleI' ? 'bleII' : 'bleI'
    this.touchModule(from)
    this.touchModule(to)
    this.state.modules[to].oledLines[3] = `RX:${text.slice(0, 13)}`
    this.addAtLog('ble', 'RF', `${WIRELESS_MODULES[from].shortName} -> ${WIRELESS_MODULES[to].shortName} [Char6]: "${text}"`, true, 'BLE 串口透传双向到达', 'ble:conn')
    this.markStep('ble-6-tx')
    return { ok: true, message: `BLE 串口透传发送成功："${text}"。` }
  }

  bleCollectTempHumi(): WirelessActionResult {
    const err1 = this.ensureReady('ble', 'bleI')
    if (err1) return err1
    const err2 = this.ensureReady('ble', 'bleII')
    if (err2) return err2
    if (!this.state.ble.connected) return { ok: false, message: '请先建立 BLE 主从连接！' }
    const poll = this.pollRs485TempHumi('ble', 'BLE从机')
    if (!poll.ok) return { ok: false, message: poll.message }

    // 真实复现 20B BLE 分包：21B 泛太温度应答帧拆成 2 包 [(2<<4)|1, rand, 18B] + [(2<<4)|2, rand, 3B]
    const rawArr = Array.from(poll.frames[0].raw)
    const rand = poll.frames[0].random
    const pkt1 = [0x21, rand, ...rawArr.slice(0, 18)]
    const pkt2 = [0x22, rand, ...rawArr.slice(18)]
    this.state.ble.lastSubPackets = [`Pkt 1/2 (20B): ${bytesToHex(pkt1)}`, `Pkt 2/2 (${pkt2.length}B): ${bytesToHex(pkt2)}`]
    this.state.ble.lastTempC = poll.tempC
    this.state.ble.lastHumiPct = poll.humiPct
    this.state.modules.bleI.oledLines = ['BLE Host Recv', `Temp: ${poll.tempC.toFixed(1)} C`, `Humi: ${poll.humiPct.toFixed(1)} %RH`, '20B Reasm CRC OK']
    this.touchModule('bleI')
    this.touchModule('bleII')
    this.addAtLog('ble', 'RF', `BLE 20B 分包重组成功 -> Temp=${poll.tempC.toFixed(1)}℃, Humi=${poll.humiPct.toFixed(1)}%RH`, true, this.state.ble.lastSubPackets.join(' | '), 'ble:subpkt')
    this.markStep('ble-7-th')
    return { ok: true, message: `BLE 分包采集成功：温度 ${poll.tempC.toFixed(1)} ℃，湿度 ${poll.humiPct.toFixed(1)} %RH。` }
  }

  bleDriveStepper(angleDeg: number): WirelessActionResult {
    const err1 = this.ensureReady('ble', 'bleI')
    if (err1) return err1
    const err2 = this.ensureReady('ble', 'bleII')
    if (err2) return err2
    if (!this.state.ble.connected) return { ok: false, message: '请先建立 BLE 主从连接！' }
    const res = this.driveStepperInternal('ble', angleDeg, 'BLE蓝牙')
    if (!res.ok) return res
    this.state.modules.bleI.oledLines[3] = `Motor:${angleDeg} deg`
    this.addAtLog('ble', 'RF', `BLE Central -> Peripheral 转发电机角度 ${angleDeg}° (0x06 0x59)`, true, res.message, 'ble:conn')
    this.markStep('ble-8-motor')
    return res
  }

  // ==================== 3. ZigBee (CC2530 Z-Stack · Labs 3.1~3.8) ====================

  zigbeeFormNetwork(): WirelessActionResult {
    const err = this.ensureReady('zigbee', 'zigbeeCoord')
    if (err) return err
    if (!this.state.antennas['2.4g']) {
      this.addAtLog('zigbee', 'SYS', '警告：未旋接 2.4G 胶棒天线，射频覆盖范围严重受限！', false, undefined, 'zigbee:cfg')
      return { ok: false, message: '请先在硬件道具区为 CC2530 旋紧【2.4G 胶棒天线】再建网！' }
    }
    const cfg = this.state.modules.zigbeeCoord.firmwareConfig
    this.state.zigbee.networkFormed = true
    this.state.zigbee.panId = cfg.zigbeePanId
    this.state.zigbee.channel = cfg.zigbeeChannel
    this.state.zigbee.nodes[0].joined = true
    this.state.modules.zigbeeCoord.oledLines = [
      'ZigBee Coord ON',
      `PAN:0x${cfg.zigbeePanId.toString(16).toUpperCase()}`,
      `CH:${cfg.zigbeeChannel} 0x0000`,
      'PermitJoin:OPEN',
    ]
    this.touchModule('zigbeeCoord')
    this.addAtLog('zigbee', 'SYS', `ZDO_STATE_CHANGE -> DEV_ZB_COORD (ShortAddr=0x0000, PAN=0x${cfg.zigbeePanId.toString(16).toUpperCase()}, CH=${cfg.zigbeeChannel})`, true, '协调器建网成功', 'zigbee:net')
    this.markStep('zigbee-1-boot')
    this.markStep('zigbee-2-form')
    this.markStep('zigbee-7-net')
    this.markStep('zigbee-8-net')
    return { ok: true, message: `ZigBee 协调器建网成功（PAN 0x${cfg.zigbeePanId.toString(16).toUpperCase()} · 信道 ${cfg.zigbeeChannel}）。` }
  }

  zigbeeJoinNodes(): WirelessActionResult {
    if (!this.state.zigbee.networkFormed) return { ok: false, message: '协调器尚未建网，请先启动协调器！' }
    if (!this.state.antennas['2.4g']) return { ok: false, message: '缺少 2.4G 胶棒天线，节点无法搜网入网！' }

    const joinedNames: string[] = []
    for (const node of this.state.zigbee.nodes.slice(1)) {
      if (!this.isModulePowered(node.moduleId)) {
        node.joined = false
        continue
      }
      const cfg = this.state.modules[node.moduleId].firmwareConfig
      if (cfg.zigbeePanId !== this.state.zigbee.panId || cfg.zigbeeChannel !== this.state.zigbee.channel) {
        node.joined = false
        this.addAtLog(
          'zigbee',
          'RF',
          `${WIRELESS_MODULES[node.moduleId].shortName} 入网失败：PAN/信道 (0x${cfg.zigbeePanId.toString(16).toUpperCase()}/Ch${cfg.zigbeeChannel}) 与协调器不一致！`,
          false,
          '请修改固件宏使其与协调器一致后重烧',
          'zigbee:cfg',
        )
        continue
      }
      node.joined = true
      node.parentAddr = node.moduleId === 'cc2530SensorII' && this.state.zigbee.topologyMode === 'tree' ? '0x143E' : '0x0000'
      const loc = Number.parseInt(node.shortAddr, 16)
      const par = Number.parseInt(node.parentAddr, 16)
      const devId = node.moduleId === 'cc2530SensorI' ? 0x01 : 0x02
      const hb = [0xff, (loc >> 8) & 0xff, loc & 0xff, (par >> 8) & 0xff, par & 0xff, devId]
      node.lastHeartbeatHex = bytesToHex(hb)
      this.touchModule(node.moduleId)
      this.state.modules[node.moduleId].oledLines[3] = `NWK OK ${node.shortAddr}`
      this.addAtLog('zigbee', 'RX', `Network ok | 6B心跳: ${node.lastHeartbeatHex}`, true, `${node.role} (${node.shortAddr}) 父节点 ${node.parentAddr}`, 'zigbee:net')
      joinedNames.push(`${WIRELESS_MODULES[node.moduleId].shortName}(${node.shortAddr})`)
    }
    if (!joinedNames.length) {
      return { ok: false, message: '当前底座未检测到可入网的 CC2530 传感器节点（或 PAN/信道不匹配）。' }
    }
    this.markStep('zigbee-2-join')
    this.markStep('zigbee-4-star')
    return { ok: true, message: `已入网并上报 6B 拓扑心跳：${joinedNames.join('、')}。` }
  }

  zigbeeSetTopology(mode: 'star' | 'tree'): WirelessActionResult {
    this.state.zigbee.topologyMode = mode
    const n2 = this.state.zigbee.nodes.find((n) => n.moduleId === 'cc2530SensorII')
    if (n2) {
      n2.parentAddr = mode === 'tree' && this.state.zigbee.nodes[1].joined ? '0x143E' : '0x0000'
      const loc = Number.parseInt(n2.shortAddr, 16)
      const par = Number.parseInt(n2.parentAddr, 16)
      n2.lastHeartbeatHex = bytesToHex([0xff, (loc >> 8) & 0xff, loc & 0xff, (par >> 8) & 0xff, par & 0xff, 0x02])
    }
    this.addAtLog('zigbee', 'SYS', `网络拓扑切换为【${mode === 'star' ? '星状拓扑 (直连协调器 0x0000)' : '树状拓扑 (EndDevice -> Router 0x143E -> Coord 0x0000)'}】`, true, undefined, 'zigbee:net')
    this.markStep(mode === 'star' ? 'zigbee-4-star' : 'zigbee-4-tree')
    return { ok: true, message: `已切换为${mode === 'star' ? '星状' : '树状多跳'}网络拓扑。` }
  }

  zigbeeToggleGroup(modId: WirelessModuleId): void {
    const n = this.state.zigbee.nodes.find((x) => x.moduleId === modId)
    if (!n) return
    n.inGroup1 = !n.inGroup1
    this.state.modules[modId].oledLines[3] = n.inGroup1 ? 'Group 0x0001:IN' : 'Group 0x0001:OUT'
    this.addAtLog('zigbee', 'SYS', `${WIRELESS_MODULES[modId].shortName} ${n.inGroup1 ? 'aps_AddGroup(0x0001) 加入组播组' : 'aps_RemoveGroup(0x0001) 退出组播组'}`, true, undefined, 'zigbee:net')
  }

  zigbeeSendMessage(mode: 'broadcast' | 'multicast' | 'bind' | 'uart', payload: string): WirelessActionResult {
    const err = this.ensureReady('zigbee', 'zigbeeCoord')
    if (err) return err
    if (!this.state.zigbee.networkFormed) return { ok: false, message: '请先启动 ZigBee 协调器建网并使节点入网！' }
    const joined = this.state.zigbee.nodes.slice(1).filter((n) => n.joined)
    if (!joined.length) return { ok: false, message: '当前没有已入网的子节点，请先点击【节点入网】！' }

    if (mode === 'bind' && !this.state.zigbee.boundPair) {
      return { ok: false, message: '尚未建立 APS 绑定表！请先点击【建立 APS 绑定】。' }
    }
    const recipients =
      mode === 'multicast'
        ? joined.filter((n) => n.inGroup1)
        : mode === 'bind'
          ? joined.filter((n) => n.moduleId === 'cc2530SensorII')
          : joined
    for (const r of recipients) {
      this.touchModule(r.moduleId)
      this.state.modules[r.moduleId].oledLines[3] = `RX:${payload.slice(0, 12)}`
    }
    this.touchModule('zigbeeCoord')
    const modeTitle =
      mode === 'broadcast'
        ? '广播 0xFFFF'
        : mode === 'multicast'
          ? '组播 Group 0x0001'
          : mode === 'bind'
            ? 'APS 绑定传输 (AddrNotPresent)'
            : '串口无线透传 (57600)'
    const recStr = recipients.length ? recipients.map((r) => `${r.role}(${r.shortAddr})`).join(', ') : '无组内成员接收'
    this.addAtLog('zigbee', 'RF', `[${modeTitle}] "${payload}" -> 送达: ${recStr}`, true, `AF_DataRequest() 完成`, 'zigbee:net')
    if (mode === 'broadcast') this.markStep('zigbee-3-bc')
    if (mode === 'multicast') this.markStep('zigbee-3-mc')
    if (mode === 'bind') this.markStep('zigbee-5-send')
    if (mode === 'uart') this.markStep('zigbee-6-uart')
    return { ok: true, message: `${modeTitle} 完成，接收节点：${recStr}。` }
  }

  zigbeeBindNodes(): WirelessActionResult {
    if (!this.state.zigbee.networkFormed) return { ok: false, message: '请先完成协调器建网与节点入网！' }
    this.state.zigbee.boundPair = true
    this.addAtLog('zigbee', 'SYS', 'ZDP Match_Desc_Req 成功 -> APS 绑定表已建立 (Sensor I 0x143E -> Sensor II 0x796F)', true, '后续可直接使用 AddrNotPresent 自动寻址', 'zigbee:net')
    this.markStep('zigbee-5-bind')
    return { ok: true, message: 'APS 绑定表已建立（传感节点 I → 传感节点 II）。' }
  }

  zigbeeCollectTempHumi(): WirelessActionResult {
    const err = this.ensureReady('zigbee', 'zigbeeCoord')
    if (err) return err
    if (!this.state.zigbee.networkFormed || !this.state.zigbee.nodes[1].joined) {
      return { ok: false, message: '请先建网并让 CC2530 传感器节点 I 入网！' }
    }
    const poll = this.pollRs485TempHumi('zigbee', 'ZigBee传感I')
    if (!poll.ok) return { ok: false, message: poll.message }
    this.state.zigbee.lastTempC = poll.tempC
    this.state.zigbee.lastHumiPct = poll.humiPct
    this.state.modules.zigbeeCoord.oledLines = [
      'ZigBee Recv OK',
      `Temp: ${poll.tempC.toFixed(1)} C`,
      `Humi: ${poll.humiPct.toFixed(1)} %RH`,
      `Src:0x143E`,
    ]
    this.touchModule('zigbeeCoord')
    this.addAtLog('zigbee', 'RX', `气温:${poll.tempC.toFixed(1)} ℃, 湿度:${poll.humiPct.toFixed(1)}% RH`, true, 'SampleApp_SendTempData/SendHumiData -> 协调器串口打印', 'zigbee:sensor')
    this.markStep('zigbee-7-th')
    return { ok: true, message: `ZigBee 无线温湿度采集成功：${poll.tempC.toFixed(1)} ℃ / ${poll.humiPct.toFixed(1)} %RH。` }
  }

  zigbeeControlAlarm(ledOn: boolean, buzzerOn: boolean): WirelessActionResult {
    const err = this.ensureReady('zigbee', 'zigbeeCoord')
    if (err) return err
    if (!this.state.zigbee.networkFormed || !this.state.zigbee.nodes[2].joined) {
      return { ok: false, message: '请先建网并让 CC2530 传感器节点 II (声光节点) 入网！' }
    }
    this.state.modules.cc2530SensorII.leds.led1 = ledOn
    this.state.modules.cc2530SensorII.leds.buzzer = buzzerOn
    this.state.modules.cc2530SensorII.oledLines[2] = `LED:${ledOn ? 'ON ' : 'OFF'} BEEP:${buzzerOn ? '1' : '0'}`
    const addr = this.state.modules.cc2530SensorII.firmwareConfig.rs485Addr
    this.recordRs485Exchange('zigbee', addr, 0x06, 0x31, [0x01, ledOn ? 0x01 : 0x02], 0x32, [0x01], `ZigBee 远程控灯 ${ledOn ? 'ON' : 'OFF'}`, 'LED 状态已更新')
    this.recordRs485Exchange('zigbee', addr, 0x06, 0x2d, [buzzerOn ? 0x01 : 0x02], 0x2e, [0x01], `ZigBee 远程蜂鸣器 ${buzzerOn ? 'ON' : 'OFF'}`, '蜂鸣器状态已更新')
    this.touchModule('zigbeeCoord')
    this.touchModule('cc2530SensorII')
    this.addAtLog('zigbee', 'RF', `Coord -> 0x796F 声光控制: LED=${ledOn ? 'ON' : 'OFF'}, Buzzer=${buzzerOn ? 'ON' : 'OFF'}`, true, 'Lab8 SampleApp_MessageMSGCB -> 0x06 控制帧', 'zigbee:ctrl')
    this.markStep('zigbee-8-ctrl')
    return { ok: true, message: `ZigBee 声光控制生效：LED ${ledOn ? '点亮' : '熄灭'}，蜂鸣器 ${buzzerOn ? '鸣响' : '静音'}。` }
  }

  // ==================== 4. LoRa (UM402 433MHz · Labs 4.1~4.4) ====================

  loraWriteConfig(target: 'loraI' | 'loraII', freqKhz: number): WirelessActionResult {
    const err = this.ensureReady('lora', target)
    if (err) return err
    if (freqKhz < 420000 || freqKhz > 500000) {
      return { ok: false, message: `频率 ${freqKhz} kHz 超出门思 UM402 合法范围 (420000 ~ 500000 kHz)！` }
    }
    const f = Math.round(freqKhz)
    const fBytes = [(f >> 16) & 0xff, (f >> 8) & 0xff, f & 0xff]
    const tabSet = [0xff, 0x56, 0xae, 0x35, 0xa9, 0x55, 0x90, 0x02, 0x00, ...fBytes, 0x04, 0x02, 0x00, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]
    const ackBytes = [0x24, 0x24, 0x24, 0x02, ...fBytes, 0x04, 0x02, 0x00, 0x07, 0x00, 0x00, 0x00, 0x0d]
    const ackHex = bytesToHex(ackBytes)
    if (target === 'loraI') this.state.lora.hostFreqKhz = f
    else this.state.lora.slaveFreqKhz = f
    this.state.modules[target].firmwareConfig.loraFreqKhz = f
    this.state.lora.lastConfigAckHex = ackHex
    this.state.modules[target].oledLines[1] = `F:${f}kHz`
    this.state.modules[target].oledLines[2] = 'SETA:0 SETB:0 OK'
    this.touchModule(target)
    this.addAtLog('lora', 'TX', `SETA=1,SETB=1 | Tab_LORA_SET(23B): ${bytesToHex(tabSet)}`, true, `${WIRELESS_MODULES[target].shortName} 写入频点 ${f} kHz`, 'lora:cfg')
    this.addAtLog('lora', 'RX', `UM402 ACK (15B): ${ackHex} | SETA=0,SETB=0 切回透传`, true, '参数写入成功并恢复无线收发模式', 'lora:cfg')
    this.markStep('lora-1-cfg')
    if (this.state.lora.hostFreqKhz === this.state.lora.slaveFreqKhz) this.markStep('lora-2-freq')
    return { ok: true, message: `${WIRELESS_MODULES[target].shortName} 频率已配置为 ${f} kHz，收到 0x24 确认回码！` }
  }

  loraSendHostCommand(rawCmd: string, appendCrlf: boolean): WirelessActionResult {
    const err1 = this.ensureReady('lora', 'loraI')
    if (err1) return err1
    if (!this.state.antennas['433m']) {
      return { ok: false, message: '未安装 433M 胶棒天线！LoRa 射频发射受阻，请先在道具区接入 433M 天线。' }
    }
    const cmd = rawCmd.trim()
    this.touchModule('loraI')
    this.addAtLog('lora', 'TX', appendCrlf ? `${cmd}\\r\\n` : cmd, true, `PC -> LoRa HOST (${appendCrlf ? '附带换行' : '无换行'})`, 'lora:data')

    // 真实复现实板常见易错坑点：LoRa 主机严格按字节长度匹配，不接受 \r\n！
    if (appendCrlf) {
      this.addAtLog('lora', 'RX', 'Command format error! (请勿勾选“发送新行 / \\r\\n”)', false, '实板实验 4.2/4.4 必踩坑点：取消发送新行后重发', 'lora:data')
      return { ok: false, message: '指令格式报错！实板 LoRa 实验 4.2/4.4 禁止附带 \\r\\n，请取消【附加 \\r\\n】勾选！' }
    }

    const isLed = /^(D6|D7)=(ON|OFF)$/.test(cmd)
    const isAngle = /^-?\d+$/.test(cmd) && Number(cmd) >= -360 && Number(cmd) <= 360
    if (!isLed && !isAngle) {
      this.addAtLog('lora', 'RX', 'Command format error.', false, '仅支持 D6=ON/OFF、D7=ON/OFF 或 -360~360 整数角度', 'lora:data')
      return { ok: false, message: '格式错误：请输入 D6=ON / D6=OFF / D7=ON / D7=OFF 或 -360~360 角度值。' }
    }
    this.addAtLog('lora', 'RX', 'Command format OK.', true, 'HOST 校验通过并通过 UM402 433MHz 无线发出', isAngle ? 'lora:motor' : 'lora:data')

    if (!this.isModulePowered('loraII')) {
      return { ok: false, message: 'HOST 已发送，但未检测到 LoRa 从机 II 上电。' }
    }
    if (this.state.lora.hostFreqKhz !== this.state.lora.slaveFreqKhz) {
      this.addAtLog('lora', 'RF', `[空口失配丢包] HOST(${this.state.lora.hostFreqKhz}kHz) ≠ SLAVE(${this.state.lora.slaveFreqKhz}kHz)`, false, '两板 UM402 频点不一致，从机收不到信号！', 'lora:cfg')
      return { ok: false, message: `通信失败！LoRa I (${this.state.lora.hostFreqKhz} kHz) 与 LoRa II (${this.state.lora.slaveFreqKhz} kHz) 频点不一致。` }
    }

    this.touchModule('loraII')
    this.state.lora.lastHostMsg = cmd
    if (isLed) {
      const [led, val] = cmd.split('=')
      const on = val === 'ON'
      if (led === 'D6') this.state.modules.loraII.leds.d6 = on
      if (led === 'D7') this.state.modules.loraII.leds.d7 = on
      this.state.modules.loraII.oledLines[2] = `D6:${this.state.modules.loraII.leds.d6 ? 'ON ' : 'OFF'} D7:${this.state.modules.loraII.leds.d7 ? 'ON' : 'OFF'}`
      this.state.modules.loraI.oledLines[3] = `Sent:${cmd}`
      this.addAtLog('lora', 'RF', `433MHz 无线到达 SLAVE -> ${led} 已${on ? '点亮' : '熄灭'}`, true, undefined, 'lora:data')
      this.markStep('lora-2-freq')
      this.markStep('lora-2-led')
      return { ok: true, message: `Command format OK. 从机 ${led} 指示灯已${on ? '点亮' : '熄灭'}！` }
    }

    const deg = Number(cmd)
    this.state.modules.loraI.oledLines[3] = `Motor:${deg} deg`
    const res = this.driveStepperInternal('lora', deg, 'LoRa 433MHz')
    if (res.ok) this.markStep('lora-4-motor')
    return res
  }

  loraCollectTempHumi(): WirelessActionResult {
    const err1 = this.ensureReady('lora', 'loraI')
    if (err1) return err1
    const err2 = this.ensureReady('lora', 'loraII')
    if (err2) return err2
    if (!this.state.antennas['433m']) return { ok: false, message: '缺少 433M 胶棒天线，请先旋紧接入！' }
    if (this.state.lora.hostFreqKhz !== this.state.lora.slaveFreqKhz) {
      return { ok: false, message: `LoRa 频点失配：主机 ${this.state.lora.hostFreqKhz} kHz ≠ 从机 ${this.state.lora.slaveFreqKhz} kHz！` }
    }
    const poll = this.pollRs485TempHumi('lora', 'LoRa从机')
    if (!poll.ok) return { ok: false, message: poll.message }
    this.state.lora.lastTempC = poll.tempC
    this.state.lora.lastHumiPct = poll.humiPct
    this.state.modules.loraI.oledLines = ['LoRa HOST UM402', `F:${this.state.lora.hostFreqKhz}kHz`, `Temp:${poll.tempC.toFixed(1)} C`, `Humi:${poll.humiPct.toFixed(1)}%RH`]
    this.touchModule('loraI')
    this.touchModule('loraII')
    this.addAtLog('lora', 'RF', `433MHz (${this.state.lora.hostFreqKhz}kHz) 无线回传 -> Temp:${poll.tempC.toFixed(1)} C, Humi:${poll.humiPct.toFixed(1)}%RH`, true, '主机校验 CRC8 通过并刷新 OLED', 'lora:data')
    this.markStep('lora-3-th')
    return { ok: true, message: `LoRa 温湿度采集成功：${poll.tempC.toFixed(1)} ℃ / ${poll.humiPct.toFixed(1)} %RH。` }
  }

  // ==================== 5. NB-IoT (Quectel BC95-B5 · Labs 5.1~5.8) ====================

  nbiotSendAt(rawCmd: string): WirelessActionResult {
    const err = this.ensureReady('nbiot', 'nbiot')
    if (err) return err
    const cmd = rawCmd.trim()
    const upper = cmd.toUpperCase()
    const cfg = this.state.modules.nbiot.firmwareConfig
    this.touchModule('nbiot')
    this.addAtLog('nbiot', 'TX', `${cmd}\\r\\n`, true, 'STM32 USART2(9600) -> BC95-B5', 'nbiot:at')

    if (upper === 'AT') {
      this.addAtLog('nbiot', 'RX', 'OK', true, 'BC95-B5 AT 通信正常', 'nbiot:at')
      this.markStep('nbiot-1-at')
      return { ok: true, message: 'BC95-B5 响应 OK。' }
    }
    if (upper === 'AT+CGMR') {
      this.addAtLog('nbiot', 'RX', 'SECURITY_A,V150R100C20B300SP5\nOK', true, '移远 BC95-B5 固件版本', 'nbiot:at')
      return { ok: true, message: '已查询 BC95-B5 固件版本。' }
    }
    if (upper === 'AT+CGSN=1') {
      this.addAtLog('nbiot', 'RX', `+CGSN:${cfg.deviceId}\nOK`, true, '模组 15 位 IMEI', 'nbiot:at')
      this.markStep('nbiot-1-imei')
      return { ok: true, message: `查询到 IMEI: ${cfg.deviceId}。` }
    }
    if (upper === 'AT+CIMI') {
      if (!this.state.simCards.nbiot) {
        this.addAtLog('nbiot', 'RX', 'ERROR (SIM NOT INSERTED)', false, '未检测到 NB-IoT 物联网卡！', 'nbiot:at')
        return { ok: false, message: 'ERROR：未插入 NB-IoT 物联网卡，请先在道具区插卡！' }
      }
      this.addAtLog('nbiot', 'RX', '460111174520981\nOK', true, '中国电信 NB-IoT IMSI (46011)', 'nbiot:at')
      this.markStep('nbiot-1-imei')
      return { ok: true, message: '读卡成功，电信 NB-IoT IMSI: 460111174520981。' }
    }
    if (upper === 'AT+CSQ') {
      const csq = this.state.antennas.gsm ? this.state.nbiot.csq : 99
      this.state.nbiot.csq = csq
      this.addAtLog('nbiot', 'RX', `+CSQ:${csq},99\nOK`, csq !== 99, csq === 99 ? '99 表示无信号（请检查 GSM 天线！）' : `信号质量优良 (${csq}/31)`, 'nbiot:at')
      this.markStep('nbiot-2-csq')
      return { ok: csq !== 99, message: csq === 99 ? '+CSQ:99,99（无信号！请接入 GSM 胶棒天线）' : `+CSQ:${csq},99 信号正常。` }
    }
    if (upper === 'AT+NUESTATS') {
      const rsrp = this.state.antennas.gsm ? this.state.nbiot.rsrp : -140
      const stats = `Signal power:${rsrp * 10}\nTotal power:${(rsrp + 12) * 10}\nSNR:${this.state.nbiot.snr * 10}\nECL:${this.state.nbiot.ecl}\nPCI:238\nRSRQ:${this.state.nbiot.rsrq * 10}\nOK`
      this.addAtLog('nbiot', 'RX', stats, this.state.antennas.gsm, `RSRP=${rsrp}dBm, SNR=${this.state.nbiot.snr}dB, ECL=${this.state.nbiot.ecl}`, 'nbiot:at')
      this.markStep('nbiot-2-stat')
      return { ok: true, message: `NUESTATS: RSRP=${rsrp} dBm, ECL=${this.state.nbiot.ecl}。` }
    }
    if (upper === 'AT+CFUN=0' || upper === 'AT+CFUN=1') {
      this.state.nbiot.cfun = upper.endsWith('0') ? 0 : 1
      if (this.state.nbiot.cfun === 0) {
        this.state.nbiot.registered = false
        this.markStep('nbiot-3-cfun0')
      } else if (this.state.simCards.nbiot && this.state.antennas.gsm) {
        this.state.nbiot.registered = true
        this.state.nbiot.ipAddr = '10.172.48.92'
        this.state.modules.nbiot.oledLines[2] = 'NET:Online B5'
        this.markStep('nbiot-4-attach')
      }
      this.addAtLog('nbiot', 'RX', 'OK', true, this.state.nbiot.cfun === 0 ? '射频协议栈已关闭（允许写 NCONFIG）' : '全功能射频已开启', 'nbiot:at')
      return { ok: true, message: `${upper} 执行成功。` }
    }
    const ncfgMatch = upper.match(/^AT\+NCONFIG=(CR_0354_0338_SCRAMBLING|CR_0859_SI_AVOID|AUTOCONNECT),(TRUE|FALSE)$/)
    if (ncfgMatch) {
      if (this.state.nbiot.cfun !== 0) {
        this.addAtLog('nbiot', 'RX', 'ERROR', false, '修改 NCONFIG 前必须先执行 AT+CFUN=0 关闭射频！', 'nbiot:at')
        return { ok: false, message: 'ERROR：修改扰码/自动入网参数前必须先发送 AT+CFUN=0！' }
      }
      const val = ncfgMatch[2] === 'TRUE'
      if (ncfgMatch[1] === 'CR_0354_0338_SCRAMBLING') this.state.nbiot.scrambling = val
      if (ncfgMatch[1] === 'CR_0859_SI_AVOID') this.state.nbiot.siAvoid = val
      if (ncfgMatch[1] === 'AUTOCONNECT') this.state.nbiot.autoConnect = val
      this.addAtLog('nbiot', 'RX', 'OK', true, `NV 参数 ${ncfgMatch[1]}=${ncfgMatch[2]} 已写入（需 AT+NRB 重启生效）`, 'nbiot:at')
      return { ok: true, message: `${ncfgMatch[1]}=${ncfgMatch[2]} 写入成功，请执行 AT+NRB 重启生效。` }
    }
    if (upper === 'AT+NRB') {
      this.state.nbiot.cfun = 1
      if (this.state.simCards.nbiot && this.state.antennas.gsm && this.state.nbiot.autoConnect) {
        this.state.nbiot.registered = true
        this.state.nbiot.ipAddr = '10.172.48.92'
        this.state.modules.nbiot.oledLines[2] = 'NET:Online B5'
      }
      this.addAtLog('nbiot', 'RX', 'REBOOTING\nNeul\nOK', true, 'BC95 软复位完成，NCONFIG 参数已生效', 'nbiot:at')
      this.markStep('nbiot-3-scram')
      return { ok: true, message: 'BC95-B5 已软重启并使配置生效。' }
    }
    if (upper === 'AT+CEREG?') {
      const reg = this.state.nbiot.registered && this.state.simCards.nbiot && this.state.antennas.gsm
      this.addAtLog('nbiot', 'RX', `+CEREG:0,${reg ? 1 : 2}\nOK`, reg, reg ? '已注册至电信 NB-IoT 核心网' : '正在搜网（未附着）', 'nbiot:at')
      if (reg) this.markStep('nbiot-4-cereg')
      return { ok: reg, message: reg ? '+CEREG:0,1 入网成功！' : '+CEREG:0,2 尚未入网，请检查 SIM 卡/天线并执行入网。' }
    }
    if (upper === 'AT+CGPADDR') {
      if (!this.state.nbiot.registered) {
        this.addAtLog('nbiot', 'RX', '+CGPADDR:0\nOK', false, '尚未分配核心网 IP', 'nbiot:at')
        return { ok: false, message: '尚未附着入网，暂无 IP。' }
      }
      this.addAtLog('nbiot', 'RX', `+CGPADDR:0,${this.state.nbiot.ipAddr}\nOK`, true, '核心网分配 IP 地址', 'nbiot:at')
      this.markStep('nbiot-4-cereg')
      return { ok: true, message: `核心网 IP: ${this.state.nbiot.ipAddr}` }
    }
    const nsocr = upper.match(/^AT\+NSOCR=DGRAM,17,(\d+),1$/)
    if (nsocr) {
      if (!this.state.nbiot.registered) {
        this.addAtLog('nbiot', 'RX', 'ERROR', false, '请先完成 NB-IoT 开机入网 (CEREG=0,1)', 'nbiot:at')
        return { ok: false, message: 'ERROR：尚未入网，无法创建 UDP Socket。' }
      }
      this.state.nbiot.socketId = 0
      this.addAtLog('nbiot', 'RX', '0\nOK', true, `UDP Socket 0 创建成功 (本地端口 ${nsocr[1]})`, 'nbiot:at')
      this.markStep('nbiot-5-sock')
      return { ok: true, message: `已创建 UDP Socket 0（本地端口 ${nsocr[1]}）。` }
    }
    const nsost = cmd.match(/^AT\+NSOST=(\d+),([^,]+),(\d+),(\d+),([0-9a-fA-F]+)$/i)
    if (nsost) {
      if (this.state.nbiot.socketId === null) {
        this.addAtLog('nbiot', 'RX', 'ERROR', false, '未创建 UDP Socket，请先发 AT+NSOCR', 'nbiot:at')
        return { ok: false, message: 'ERROR：请先通过 AT+NSOCR 创建 UDP Socket！' }
      }
      const declaredLen = Number(nsost[4])
      const hexStr = nsost[5].toUpperCase()
      if (hexStr.length !== declaredLen * 2) {
        this.addAtLog('nbiot', 'RX', 'ERROR', false, `HEX 字节长度不匹配：声明 ${declaredLen}B，实际 ${hexStr.length / 2}B`, 'nbiot:at')
        return { ok: false, message: `ERROR：AT+NSOST 长度字段 (${declaredLen}) 与 HEX 串长度不符！` }
      }
      this.addAtLog('nbiot', 'RX', `${nsost[1]},${declaredLen}\nOK\n+NSONMI:${nsost[1]},4`, true, `已向 ${nsost[2]}:${nsost[3]} 发送 ${declaredLen}B UDP 报文`, 'nbiot:coap')
      this.addCloudLog('UDP', 'UP', cfg.deviceId, `${nsost[2]}:${nsost[3]}`, hexStr, `${declaredLen}B HEX`)
      this.markStep('nbiot-5-send')
      return { ok: true, message: `AT+NSOST 发送 ${declaredLen} 字节 UDP 成功！` }
    }

    this.addAtLog('nbiot', 'RX', 'ERROR', false, `BC95 未识别命令：${cmd}`, 'nbiot:at')
    return { ok: false, message: 'BC95-B5 返回 ERROR，请检查 AT 格式。' }
  }

  nbiotQuickAttach(): WirelessActionResult {
    const err = this.ensureReady('nbiot', 'nbiot')
    if (err) return err
    if (!this.state.simCards.nbiot) return { ok: false, message: '请先在硬件道具区插入【NB-IoT 物联网卡】！' }
    if (!this.state.antennas.gsm) return { ok: false, message: '请先旋紧【GSM 胶棒天线】再入网！' }
    this.nbiotSendAt('AT+CFUN=0')
    this.nbiotSendAt('AT+NCONFIG=AUTOCONNECT,TRUE')
    this.nbiotSendAt('AT+NRB')
    this.nbiotSendAt('AT+CEREG?')
    this.nbiotSendAt('AT+NSOCR=DGRAM,17,5683,1')
    this.markStep('nbiot-4-attach')
    this.markStep('nbiot-4-cereg')
    this.markStep('nbiot-7-net')
    return { ok: true, message: `NB-IoT 已附着电信 Band5 核心网 (${this.state.nbiot.ipAddr}) 并建立 UDP Socket 0！` }
  }

  nbiotCoapSubscribe(): WirelessActionResult {
    const err = this.ensureReady('nbiot', 'nbiot')
    if (err) return err
    if (this.state.nbiot.socketId === null) {
      const att = this.nbiotQuickAttach()
      if (!att.ok) return att
    }
    const cfg = this.state.modules.nbiot.firmwareConfig
    this.state.nbiot.coapObserved = true
    this.state.modules.nbiot.oledLines[3] = 'CoAP:Observe OK'
    this.addAtLog('nbiot', 'CLOUD', `CoAP GET Observe /downstream/${cfg.deviceId} -> ${cfg.cloudIp}:${cfg.cloudPort} (2.05 Content)`, true, 'CoapOptionObserve() 订阅云端下行通道成功', 'nbiot:coap')
    this.addCloudLog('CoAP', 'UP', cfg.deviceId, `/downstream/${cfg.deviceId}`, '{"action":"observe","status":"online"}', 'Observe 订阅成功')
    this.markStep('nbiot-6-obs')
    this.markStep('nbiot-7-net')
    this.markStep('nbiot-8-obs')
    return { ok: true, message: `CoAP 已订阅泛太云 /downstream/${cfg.deviceId} 下行通道！` }
  }

  nbiotCoapUploadTempHumi(useSensor = true): WirelessActionResult {
    const err = this.ensureReady('nbiot', 'nbiot')
    if (err) return err
    if (!this.state.nbiot.coapObserved) {
      const sub = this.nbiotCoapSubscribe()
      if (!sub.ok) return sub
    }
    const cfg = this.state.modules.nbiot.firmwareConfig
    let tempC = this.state.env.tempC
    let humiPct = this.state.env.humiPct
    if (useSensor) {
      const poll = this.pollRs485TempHumi('nbiot', 'NB-IoT模组')
      if (!poll.ok) return { ok: false, message: poll.message }
      tempC = poll.tempC
      humiPct = poll.humiPct
    }
    const tempJson = JSON.stringify({
      deviceId: cfg.deviceId,
      sensorId: `870000010402${cfg.deviceId}`,
      key: cfg.ftKey,
      data: { value: tempC.toFixed(1) },
      code: '87000001',
      connecttype: 'CoAP',
      trantype: 'modbus',
    })
    const humiJson = JSON.stringify({
      deviceId: cfg.deviceId,
      sensorId: `87000001041C${cfg.deviceId}`,
      key: cfg.ftKey,
      data: { value: humiPct.toFixed(1) },
      code: '87000001',
      connecttype: 'CoAP',
      trantype: 'modbus',
    })
    this.state.modules.nbiot.oledLines = ['NB-IoT CoAP UP', `T:${tempC.toFixed(1)}C H:${humiPct.toFixed(1)}%`, `IP:${this.state.nbiot.ipAddr}`, '2.04 Changed OK']
    this.touchModule('nbiot')
    this.addAtLog('nbiot', 'CLOUD', `CoAP POST /upstream/${cfg.deviceId} -> T=${tempC.toFixed(1)}℃, H=${humiPct.toFixed(1)}%RH`, true, tempJson, 'nbiot:coap')
    this.addCloudLog('CoAP', 'UP', cfg.deviceId, `/upstream/${cfg.deviceId}`, tempJson, `温度 ${tempC.toFixed(1)} ℃`)
    this.addCloudLog('CoAP', 'UP', cfg.deviceId, `/upstream/${cfg.deviceId}`, humiJson, `湿度 ${humiPct.toFixed(1)} %RH`)
    this.markStep('nbiot-6-post')
    if (useSensor) this.markStep('nbiot-7-upload')
    return { ok: true, message: `已通过 CoAP POST 上报温湿度至泛太云平台（${tempC.toFixed(1)} ℃ / ${humiPct.toFixed(1)} %RH）。` }
  }

  nbiotCloudControlStepper(angleDeg: number): WirelessActionResult {
    const err = this.ensureReady('nbiot', 'nbiot')
    if (err) return err
    if (!this.state.nbiot.coapObserved) return { ok: false, message: '请先入网并订阅 CoAP /downstream 下行通道！' }
    const cfg = this.state.modules.nbiot.firmwareConfig
    this.state.nbiot.lastMsgId = (this.state.nbiot.lastMsgId + 1) & 0xffff
    const msgIdHex = this.state.nbiot.lastMsgId.toString(16).toUpperCase().padStart(4, '0')
    const downJson = JSON.stringify({ deviceId: cfg.deviceId, cmd: 'stepper', angle: angleDeg, connecttype: 'CoAP' })
    this.addCloudLog('CoAP', 'DOWN', cfg.deviceId, `/downstream/${cfg.deviceId}`, downJson, `云端下发 ${angleDeg}°`)
    this.addAtLog('nbiot', 'RX', `+NSONMI:0,${downJson.length} -> AT+NSORF=0,${downJson.length}`, true, 'BC95 收到云端 CoAP CON 下行控制帧', 'nbiot:coap')
    this.addAtLog('nbiot', 'TX', `AT+NSOST=0,${cfg.cloudIp},${cfg.cloudPort},4,6000${msgIdHex}`, true, `回复 CoAP ACK (6000${msgIdHex}) 防止云端重传`, 'nbiot:coap')
    const res = this.driveStepperInternal('nbiot', angleDeg, 'NB-IoT CoAP云端')
    if (res.ok) this.markStep('nbiot-8-cmd')
    return res
  }

  // ==================== 6. 4G LTE (Quectel EC20 · Labs 6.1~6.6) ====================

  lte4gSendAt(rawCmd: string): WirelessActionResult {
    const err = this.ensureReady('lte4g', 'lte4g')
    if (err) return err
    const cmd = rawCmd.trim()
    const upper = cmd.toUpperCase()
    const cfg = this.state.modules.lte4g.firmwareConfig
    this.touchModule('lte4g')
    this.addAtLog('lte4g', 'TX', `${cmd}\\r\\n`, true, 'STM32 USART2(115200) -> EC20', 'lte4g:at')

    if (upper === 'AT') {
      this.addAtLog('lte4g', 'RX', 'OK', true, 'EC20 AT 通信正常', 'lte4g:at')
      this.markStep('lte4g-1-at')
      return { ok: true, message: 'Quectel EC20 响应 OK。' }
    }
    if (upper === 'ATI') {
      this.addAtLog('lte4g', 'RX', 'Quectel\nEC20\nRevision: EC20CEFAGR06A08M4G\nOK', true, '模组型号识别正常', 'lte4g:at')
      this.markStep('lte4g-1-at')
      return { ok: true, message: '识别到移远 Quectel EC20 R2.1 4G 模组。' }
    }
    if (upper === 'AT+CPIN?') {
      if (!this.state.simCards.lte4g) {
        this.state.lte4g.simReady = false
        this.addAtLog('lte4g', 'RX', '+CME ERROR: 10 (SIM not inserted)', false, '未检测到 USIM 卡！', 'lte4g:at')
        return { ok: false, message: '+CME ERROR: 10 — 请先在硬件道具区插入 4G USIM 卡！' }
      }
      this.state.lte4g.simReady = true
      this.addAtLog('lte4g', 'RX', '+CPIN: READY\nOK', true, 'USIM 卡就绪', 'lte4g:at')
      this.markStep('lte4g-1-cpin')
      return { ok: true, message: '+CPIN: READY，SIM 卡识别正常。' }
    }
    if (upper === 'AT+CSQ') {
      const csq = this.state.antennas.gsm ? this.state.lte4g.csq : 99
      this.addAtLog('lte4g', 'RX', `+CSQ: ${csq},99\nOK`, csq !== 99, csq === 99 ? '无 LTE 信号，请检查 GSM 天线' : '4G LTE 场强优良', 'lte4g:at')
      return { ok: csq !== 99, message: csq === 99 ? '+CSQ: 99,99 无信号！' : `+CSQ: ${csq},99 信号正常。` }
    }
    if (upper === 'AT+QISDE=0' || upper === 'AT+QICSGP=1' || upper === 'AT+QIDEACT=1') {
      this.addAtLog('lte4g', 'RX', 'OK', true, `${upper} 配置完成`, 'lte4g:at')
      return { ok: true, message: `${upper} 执行成功。` }
    }
    if (upper === 'AT+CREG?' || upper === 'AT+CGREG?') {
      const ok = this.state.simCards.lte4g && this.state.antennas.gsm
      if (upper === 'AT+CREG?') this.state.lte4g.cregOk = ok
      if (upper === 'AT+CGREG?') this.state.lte4g.cgregOk = ok
      this.addAtLog('lte4g', 'RX', `+${upper.slice(3, -1)}: 0,${ok ? 1 : 2}\nOK`, ok, ok ? 'LTE 网络已注册' : '搜网未注册（查 SIM/天线）', 'lte4g:at')
      return { ok, message: ok ? 'LTE 网络注册成功 (0,1)。' : '未注册至基站，请检查 SIM 卡与 GSM 天线。' }
    }
    if (upper === 'AT+QIACT=1') {
      if (!this.state.simCards.lte4g || !this.state.antennas.gsm) {
        this.addAtLog('lte4g', 'RX', 'ERROR', false, '缺少 SIM 卡或天线，PDP 激活失败', 'lte4g:at')
        return { ok: false, message: 'ERROR：请确保 USIM 卡与 GSM 天线均已就绪。' }
      }
      this.state.lte4g.simReady = true
      this.state.lte4g.cregOk = true
      this.state.lte4g.cgregOk = true
      this.state.lte4g.pdpActive = true
      this.state.lte4g.ipAddr = '10.89.142.67'
      this.state.modules.lte4g.oledLines[2] = `IP:${this.state.lte4g.ipAddr}`
      this.addAtLog('lte4g', 'RX', `OK\n+QIACT: 1,1,1,"${this.state.lte4g.ipAddr}"`, true, 'PDP 数据场景激活成功', 'lte4g:at')
      this.markStep('lte4g-2-reg')
      return { ok: true, message: `4G PDP 激活成功，获得公网映射 IP ${this.state.lte4g.ipAddr}。` }
    }
    const qiopen = cmd.match(/^AT\+QIOPEN=1,0,"(TCP|UDP)","([^"]+)",(\d+),0,1$/i)
    if (qiopen) {
      if (!this.state.lte4g.pdpActive) {
        this.addAtLog('lte4g', 'RX', 'ERROR', false, '请先执行 AT+QIACT=1 激活 4G 入网！', 'lte4g:at')
        return { ok: false, message: 'ERROR：请先完成 4G 开机入网 (AT+QIACT=1)！' }
      }
      const proto = qiopen[1].toUpperCase() as 'TCP' | 'UDP'
      this.state.lte4g.socketProto = proto
      this.state.lte4g.socketOpen = true
      this.state.modules.lte4g.oledLines[3] = `${proto}:OPEN OK`
      this.addAtLog('lte4g', 'RX', `OK\n+QIOPEN: 0,0`, true, `已建立 ${proto} 连接 -> ${qiopen[2]}:${qiopen[3]}`, 'lte4g:at')
      if (proto === 'TCP') {
        this.markStep('lte4g-3-open')
        this.markStep('lte4g-5-conn')
        this.markStep('lte4g-6-conn')
      } else {
        this.markStep('lte4g-4-open')
      }
      return { ok: true, message: `4G ${proto} 通道已连接至 ${qiopen[2]}:${qiopen[3]}。` }
    }
    if (upper === 'AT+QICLOSE=0') {
      this.state.lte4g.socketOpen = false
      this.state.lte4g.socketProto = 'NONE'
      this.state.modules.lte4g.oledLines[3] = 'Socket:CLOSED'
      this.addAtLog('lte4g', 'RX', 'OK', true, 'Socket 0 已关闭', 'lte4g:at')
      return { ok: true, message: '4G Socket 连接已关闭。' }
    }
    if (upper.startsWith('AT+QISEND=')) {
      if (!this.state.lte4g.socketOpen) {
        this.addAtLog('lte4g', 'RX', 'ERROR', false, '尚未打开 TCP/UDP Socket', 'lte4g:at')
        return { ok: false, message: 'ERROR：请先通过 AT+QIOPEN 建立连接！' }
      }
      const proto = this.state.lte4g.socketProto === 'UDP' ? 'UDP' : 'TCP'
      this.addAtLog('lte4g', 'RX', `>\nSEND OK\n+QIURC: "recv",0,8\nCLOUD_OK`, true, `4G ${proto} 发送成功并收到云端回执`, 'lte4g:at')
      this.addCloudLog(proto, 'UP', cfg.deviceId, `${cfg.cloudIp}:${cfg.cloudPort}`, cmd, `${proto} 发送成功`)
      if (proto === 'TCP') this.markStep('lte4g-3-send')
      else this.markStep('lte4g-4-send')
      return { ok: true, message: `4G ${proto} 报文发送成功 (SEND OK)。` }
    }

    this.addAtLog('lte4g', 'RX', 'ERROR', false, `EC20 未识别命令：${cmd}`, 'lte4g:at')
    return { ok: false, message: 'EC20 返回 ERROR，请检查 AT 指令。' }
  }

  lte4gQuickAttach(proto: 'TCP' | 'UDP' = 'TCP'): WirelessActionResult {
    const err = this.ensureReady('lte4g', 'lte4g')
    if (err) return err
    if (!this.state.simCards.lte4g) return { ok: false, message: '请先插入 4G USIM 卡！' }
    if (!this.state.antennas.gsm) return { ok: false, message: '请先旋紧 GSM 胶棒天线！' }
    const cfg = this.state.modules.lte4g.firmwareConfig
    this.lte4gSendAt('AT+CPIN?')
    this.lte4gSendAt('AT+CREG?')
    this.lte4gSendAt('AT+CGREG?')
    this.lte4gSendAt('AT+QIACT=1')
    this.lte4gSendAt(`AT+QIOPEN=1,0,"${proto}","${cfg.cloudIp}",${cfg.cloudPort},0,1`)
    return { ok: true, message: `4G 入网并建立 ${proto} 云平台通道成功 (${this.state.lte4g.ipAddr})！` }
  }

  lte4gSendText(text: string): WirelessActionResult {
    const err = this.ensureReady('lte4g', 'lte4g')
    if (err) return err
    if (!this.state.lte4g.socketOpen) return { ok: false, message: '请先通过 AT+QIOPEN 建立 TCP 或 UDP 连接！' }
    const cfg = this.state.modules.lte4g.firmwareConfig
    const proto = this.state.lte4g.socketProto === 'UDP' ? 'UDP' : 'TCP'
    this.touchModule('lte4g')
    this.addAtLog('lte4g', 'TX', `AT+QISEND=0,${text.length} -> "${text}"`, true, `4G ${proto} 发送 ${text.length} 字节`, 'lte4g:at')
    this.addAtLog('lte4g', 'RX', `SEND OK\n+QIURC: "recv",0,${text.length + 4}\nACK:${text}`, true, '收到服务器回显', 'lte4g:at')
    this.addCloudLog(proto, 'UP', cfg.deviceId, `${cfg.cloudIp}:${cfg.cloudPort}`, text, `${proto} ${text.length}B`)
    if (proto === 'TCP') this.markStep('lte4g-3-send')
    else this.markStep('lte4g-4-send')
    return { ok: true, message: `4G ${proto} 发送 "${text}" 成功！` }
  }

  lte4gUploadTempHumi(): WirelessActionResult {
    const err = this.ensureReady('lte4g', 'lte4g')
    if (err) return err
    if (!this.state.lte4g.socketOpen) {
      const att = this.lte4gQuickAttach('TCP')
      if (!att.ok) return att
    }
    const poll = this.pollRs485TempHumi('lte4g', '4G EC20')
    if (!poll.ok) return { ok: false, message: poll.message }
    const cfg = this.state.modules.lte4g.firmwareConfig
    const tempJson = JSON.stringify({
      deviceId: cfg.deviceId,
      sensorId: `870000010402${cfg.deviceId}`,
      key: cfg.ftKey,
      data: { value: poll.tempC.toFixed(1) },
      code: '87000001',
      connecttype: 'TCP',
      trantype: 'modbus',
    })
    const humiJson = JSON.stringify({
      deviceId: cfg.deviceId,
      sensorId: `87000001041C${cfg.deviceId}`,
      key: cfg.ftKey,
      data: { value: poll.humiPct.toFixed(1) },
      code: '87000001',
      connecttype: 'TCP',
      trantype: 'modbus',
    })
    this.state.modules.lte4g.oledLines = ['4G LTE Cloud UP', `T:${poll.tempC.toFixed(1)}C H:${poll.humiPct.toFixed(1)}%`, `IP:${this.state.lte4g.ipAddr}`, 'TCP JSON OK']
    this.touchModule('lte4g')
    this.addAtLog('lte4g', 'CLOUD', `AT+QISEND -> TEMsensor_up / HUMsensor_up JSON 上云成功`, true, tempJson, 'lte4g:json')
    this.addCloudLog('TCP', 'UP', cfg.deviceId, '/api/v1/telemetry', tempJson, `温度 ${poll.tempC.toFixed(1)} ℃`)
    this.addCloudLog('TCP', 'UP', cfg.deviceId, '/api/v1/telemetry', humiJson, `湿度 ${poll.humiPct.toFixed(1)} %RH`)
    this.markStep('lte4g-5-upload')
    return { ok: true, message: `4G TCP JSON 上云成功：温度 ${poll.tempC.toFixed(1)} ℃ / 湿度 ${poll.humiPct.toFixed(1)} %RH。` }
  }

  lte4gCloudControlStepper(angleDeg: number): WirelessActionResult {
    const err = this.ensureReady('lte4g', 'lte4g')
    if (err) return err
    if (!this.state.lte4g.socketOpen) return { ok: false, message: '请先建立 4G TCP 云平台连接！' }
    const cfg = this.state.modules.lte4g.firmwareConfig
    const downJson = JSON.stringify({ deviceId: cfg.deviceId, key: cfg.ftKey, actuator: 'stepper', angle: angleDeg })
    this.addCloudLog('TCP', 'DOWN', cfg.deviceId, '/api/v1/command', downJson, `云端下发 ${angleDeg}°`)
    this.addAtLog('lte4g', 'RX', `+QIURC: "recv",0,${downJson.length} -> Json_Sys() 解析成功`, true, downJson, 'lte4g:json')
    const res = this.driveStepperInternal('lte4g', angleDeg, '4G TCP云端')
    if (res.ok) this.markStep('lte4g-6-motor')
    return res
  }
}
