/**
 * SeaIOT-FTable-02 · 1号传感器系列实验箱物理仿真与网关协议引擎
 * 复用 src/ftable-rfid/core/protocol.ts 生成标准泛太 RS485 CRC8 通信帧
 */

import {
  SENSOR_MODULES,
  SENSOR_SLOTS,
  getSensorExperimentById,
  type SensorCategoryId,
  type SensorModuleId,
} from './catalog.ts'
import {
  CMD_TYPE_DOWN_DIRECT,
  CMD_TYPE_UP_DIRECT,
  COMM_TYPE_RS232,
  COMM_TYPE_RS485,
  HOST_ADDR,
  annotateFrame,
  buildFrame,
  type FrameSegment,
  type ProtocolFrame,
} from '../../ftable-rfid/core/protocol.ts'

export type TargetColor = 'red' | 'green' | 'blue' | 'white' | 'black'

export interface SensorProtocolLog {
  id: number
  timestamp: string
  direction: 'TX' | 'RX'
  hex: string
  cmdName: string
  summary: string
  frame: ProtocolFrame
  segments: FrameSegment[]
}

export interface SensorBenchSnapshot {
  adapterPlugged: boolean // #9 5V3A 电源适配器
  power: boolean
  busMode: 'RS485' | 'RS232'
  comPort: string
  serialOpen: boolean
  slots: Record<string, SensorModuleId | null>

  /** 物理道具 #10 黑色遮光盖 & #11 磁铁 */
  shadeCoverOn: 'none' | 'envSensor' | 'recogSensor'
  magnet: {
    attached: boolean
    polarity: 'N' | 'S'
    distanceMm: number
  }

  /** 6 类传感与执行实时物理状态 */
  env: {
    tempC: number
    humiPct: number
    pressureHpa: number
    rawLux: number
    smokePpm: number
  }
  det: {
    pirTriggered: boolean
    irReflectCm: number
    vibrationG: number
  }
  recog: {
    targetColor: TargetColor
    darkCalibrated: boolean
    lastDetected: string
  }
  weight: {
    grossG: number
    tareOffsetG: number
    calGain: number
    overloadG: number
  }
  actuator: {
    relayOn: boolean
    buzzerOn: boolean
    servoDeg: number
    autoRuleEnabled: boolean
    smokeThresholdPpm: number
    tempThresholdC: number
  }

  lastPolledAt: string
  protocolLogs: SensorProtocolLog[]
  completedSteps: Record<string, boolean>
}

let seq = 1
function nowTime(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`
}

export function createInitialSensorBenchState(): SensorBenchSnapshot {
  const slots: Record<string, SensorModuleId | null> = {}
  for (const s of SENSOR_SLOTS) slots[s.id] = null
  return {
    adapterPlugged: true,
    power: false,
    busMode: 'RS485',
    comPort: 'COM4',
    serialOpen: false,
    slots,
    shadeCoverOn: 'none',
    magnet: { attached: false, polarity: 'S', distanceMm: 10 },
    env: { tempC: 24.6, humiPct: 54.0, pressureHpa: 1013.2, rawLux: 580, smokePpm: 160 },
    det: { pirTriggered: false, irReflectCm: 28, vibrationG: 0.1 },
    recog: { targetColor: 'green', darkCalibrated: false, lastDetected: '未采样' },
    weight: { grossG: 250.0, tareOffsetG: 0, calGain: 1.0, overloadG: 1000 },
    actuator: {
      relayOn: false,
      buzzerOn: false,
      servoDeg: 0,
      autoRuleEnabled: false,
      smokeThresholdPpm: 600,
      tempThresholdC: 35,
    },
    lastPolledAt: '—',
    protocolLogs: [],
    completedSteps: {},
  }
}

export class SensorSimulator {
  state: SensorBenchSnapshot

  constructor(state?: SensorBenchSnapshot) {
    this.state = state ?? createInitialSensorBenchState()
  }

  findModuleSlot(id: SensorModuleId): string | null {
    for (const [slotId, mod] of Object.entries(this.state.slots)) {
      if (mod === id) return slotId
    }
    return null
  }

  isPowered(id: SensorModuleId): boolean {
    return this.state.adapterPlugged && this.state.power && this.findModuleSlot(id) !== null
  }

  setAdapterPlugged(plugged: boolean): { ok: boolean; message: string } {
    this.state.adapterPlugged = plugged
    if (!plugged) {
      this.state.power = false
      this.state.actuator.relayOn = false
      this.state.actuator.buzzerOn = false
    }
    return { ok: true, message: plugged ? '5V 3A 电源适配器已接入实验台。' : '已拔掉 5V 3A 电源适配器，实验台断电。' }
  }

  setPower(on: boolean): { ok: boolean; message: string } {
    if (on && !this.state.adapterPlugged) {
      return { ok: false, message: '未接入【5V3A 电源适配器】，无法开启底座电源！' }
    }
    this.state.power = on
    if (!on) {
      this.state.actuator.relayOn = false
      this.state.actuator.buzzerOn = false
    }
    return { ok: true, message: on ? '1号箱实验台已上电（5V/3.3V 正常）。' : '实验台已断电，现在可安全更换大小模块。' }
  }

  installModule(id: SensorModuleId, slotId: string): { ok: boolean; message: string } {
    if (this.state.power) {
      return { ok: false, message: '带电禁止插拔！请先关闭实验台电源开关。' }
    }
    const slot = SENSOR_SLOTS.find((s) => s.id === slotId)
    if (!slot) return { ok: false, message: `未知槽位 ${slotId}` }
    const spec = SENSOR_MODULES[id]
    if (slot.size !== spec.slotSize) {
      return {
        ok: false,
        message:
          spec.slotSize === 'large'
            ? `【${spec.shortName}】为大尺寸板卡，请装配到右侧大槽位 SL07T / SL08T！`
            : `【${spec.shortName}】为小尺寸传感板，请装配到左侧小槽位 SL01T~SL06T！`,
      }
    }
    const prev = this.findModuleSlot(id)
    if (prev) this.state.slots[prev] = null
    this.state.slots[slotId] = id
    return { ok: true, message: `已将清单 #${spec.inventoryNo}【${spec.name}】磁吸装配到 ${slotId}。` }
  }

  detachSlot(slotId: string): { ok: boolean; message: string } {
    if (this.state.power) return { ok: false, message: '带电禁止拆卸模块！' }
    const cur = this.state.slots[slotId]
    if (!cur) return { ok: false, message: `${slotId} 为空槽位。` }
    this.state.slots[slotId] = null
    return { ok: true, message: `已从 ${slotId} 拆下【${SENSOR_MODULES[cur].shortName}】。` }
  }

  quickSetupAll(): { ok: boolean; message: string } {
    this.state.adapterPlugged = true
    this.setPower(false)
    this.state.slots.SL01T = 'envSensor'
    this.state.slots.SL02T = 'detSensor'
    this.state.slots.SL03T = 'magSensor'
    this.state.slots.SL04T = 'actuatorRel'
    this.state.slots.SL05T = 'recogSensor'
    this.state.slots.SL06T = 'weightSensor'
    this.state.slots.SL07T = 'mainGateway'
    this.state.slots.SL08T = 'gatewayExt'
    this.state.busMode = 'RS485'
    this.setPower(true)
    this.state.serialOpen = true
    return { ok: true, message: '已一键全装 1 号传感器箱 8 块板卡（左 6 传感执行 + 右 2 主控网关大板）并上电！' }
  }

  quickSetupExperiment(expId: string): { ok: boolean; message: string } {
    const exp = getSensorExperimentById(expId)
    this.state.adapterPlugged = true
    this.setPower(false)
    for (const s of SENSOR_SLOTS) this.state.slots[s.id] = null
    for (const [slotId, modId] of Object.entries(exp.preferredSlots)) {
      this.state.slots[slotId] = modId
    }
    this.state.busMode = 'RS485'
    this.setPower(true)
    this.state.serialOpen = true
    return { ok: true, message: `已装配实验 ${exp.code}《${exp.title}》所需模块与主控网关并上电。` }
  }

  resetToFactory(): void {
    Object.assign(this.state, createInitialSensorBenchState())
  }

  // ==================== 物理模型计算属性 ====================

  /** 环境光照考虑黑色遮光盖后的实际照度 */
  getEffectiveLux(): number {
    return this.state.shadeCoverOn === 'envSensor' ? Math.max(2, Math.round(this.state.env.rawLux * 0.01)) : this.state.env.rawLux
  }

  /** 磁类传感器：AH3503 线性霍尔电压 (mV)、G230 单极开关、干簧管 */
  getMagneticReadings(): { linearMv: number; g230Triggered: boolean; reedTriggered: boolean } {
    const m = this.state.magnet
    if (!m.attached) return { linearMv: 2500, g230Triggered: false, reedTriggered: false }
    const coupling = 1 / (1 + Math.pow(Math.max(1, m.distanceMm) / 10, 2))
    const sign = m.polarity === 'S' ? 1 : -1
    const linearMv = Math.round(2500 + sign * 1200 * coupling)
    const g230Triggered = m.polarity === 'S' && m.distanceMm <= 18
    const reedTriggered = m.distanceMm <= 15
    return { linearMv, g230Triggered, reedTriggered }
  }

  /** 称重传感器：去皮+标定后的净重 (g) */
  getNetWeightG(): number {
    const rawNet = (this.state.weight.grossG - this.state.weight.tareOffsetG) * this.state.weight.calGain
    return Math.round(rawNet * 10) / 10
  }

  /** TCS3200/320D 识别类传感器当前 RGB 脉冲频率 (kHz) */
  getColorFrequencies(): { r: number; g: number; b: number; shaded: boolean } {
    if (this.state.shadeCoverOn === 'recogSensor') {
      return { r: 1, g: 1, b: 1, shaded: true }
    }
    const table: Record<TargetColor, { r: number; g: number; b: number }> = {
      red: { r: 94, g: 18, b: 16 },
      green: { r: 21, g: 91, b: 24 },
      blue: { r: 15, g: 26, b: 96 },
      white: { r: 98, g: 97, b: 95 },
      black: { r: 8, g: 8, b: 9 },
    }
    return { ...table[this.state.recog.targetColor], shaded: false }
  }

  // ==================== 道具与交互动作 ====================

  setShadeCover(target: 'none' | 'envSensor' | 'recogSensor'): { ok: boolean; message: string } {
    this.state.shadeCoverOn = target
    const msg =
      target === 'none'
        ? '已取下黑色遮光盖。'
        : `已将【黑色遮光盖】盖在【${SENSOR_MODULES[target].shortName}】光学探头上（照度大幅衰减）。`
    return { ok: true, message: msg }
  }

  setMagnet(partial: Partial<SensorBenchSnapshot['magnet']>): void {
    this.state.magnet = { ...this.state.magnet, ...partial }
    if (this.state.magnet.attached) {
      if (this.state.magnet.polarity === 'S' && this.state.magnet.distanceMm <= 15) {
        this.state.completedSteps['sen-mag-pole'] = true
      }
      if (this.state.magnet.polarity === 'N' && this.state.magnet.distanceMm <= 20) {
        this.state.completedSteps['sen-mag-n'] = true
      }
    }
  }

  tareWeight(): { ok: boolean; message: string } {
    if (!this.isPowered('weightSensor')) return { ok: false, message: '称重传感器未安装或未上电。' }
    this.state.weight.tareOffsetG = this.state.weight.grossG
    this.state.completedSteps['sen-weight-tare'] = true
    return { ok: true, message: `已以当前载重 ${this.state.weight.grossG.toFixed(1)}g 为零点执行去皮 (Tare)。` }
  }

  sampleWeight(): { ok: boolean; netG: number; overload: boolean; message: string } {
    if (!this.isPowered('weightSensor')) return { ok: false, netG: 0, overload: false, message: '称重传感器未安装或未上电。' }
    const netG = this.getNetWeightG()
    const overload = Math.abs(netG) >= this.state.weight.overloadG
    this.state.completedSteps['sen-weight-read'] = true
    return {
      ok: true,
      netG,
      overload,
      message: `称重采集：净重 ${netG.toFixed(1)} g${overload ? ' ⚠ 触发超重门限！' : ''}`,
    }
  }

  calibrateDarkRecog(): { ok: boolean; message: string } {
    if (!this.isPowered('recogSensor')) return { ok: false, message: '识别类传感器未安装或未上电。' }
    if (this.state.shadeCoverOn !== 'recogSensor') {
      return { ok: false, message: '请先将道具【黑色遮光盖】盖到识别类传感器上再执行暗态校准！' }
    }
    this.state.recog.darkCalibrated = true
    this.state.recog.lastDetected = '黑基准已校准 (R:1 G:1 B:1 kHz)'
    this.state.completedSteps['sen-recog-cal'] = true
    return { ok: true, message: '识别类传感器已完成遮光暗电流零点校准！' }
  }

  sampleColorRecog(): { ok: boolean; detected: string; message: string } {
    if (!this.isPowered('recogSensor')) return { ok: false, detected: '', message: '识别类传感器未安装或未上电。' }
    const freq = this.getColorFrequencies()
    const nameMap: Record<TargetColor, string> = {
      red: '红色 (Red)',
      green: '绿色 (Green)',
      blue: '蓝色 (Blue)',
      white: '白色 (White)',
      black: '黑色 (Black)',
    }
    const label = freq.shaded ? '暗态无光照 (遮光盖未取下)' : nameMap[this.state.recog.targetColor]
    this.state.recog.lastDetected = `${label} · R:${freq.r} G:${freq.g} B:${freq.b} kHz`
    if (!freq.shaded) this.state.completedSteps['sen-recog-rgb'] = true
    return { ok: true, detected: label, message: `TCS320 采样结果：${this.state.recog.lastDetected}` }
  }

  private pushProtocolPair(
    targetId: readonly [number, number, number, number],
    cmdCat: number,
    reqCode: number,
    reqPayload: number[],
    rspCode: number,
    rspPayload: number[],
    cmdName: string,
    summary: string,
  ): void {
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
    const ts = nowTime()
    this.state.protocolLogs.unshift(
      {
        id: seq++,
        timestamp: ts,
        direction: 'RX',
        hex: rsp.hex,
        cmdName: `${cmdName} (响应)`,
        summary,
        frame: rsp,
        segments: annotateFrame(rsp),
      },
      {
        id: seq++,
        timestamp: ts,
        direction: 'TX',
        hex: req.hex,
        cmdName: `${cmdName} (请求)`,
        summary: `主控网关下发至 ${SENSOR_MODULES[this.resolveModuleByAddr(targetId)]?.shortName ?? '传感节点'}`,
        frame: req,
        segments: annotateFrame(req),
      },
    )
    if (this.state.protocolLogs.length > 80) this.state.protocolLogs.length = 80
  }

  private resolveModuleByAddr(addr: readonly number[]): SensorModuleId {
    for (const m of Object.values(SENSOR_MODULES)) {
      if (m.defaultAddr.every((v, i) => v === addr[i])) return m.id
    }
    return 'envSensor'
  }

  controlActuator(relayOn: boolean, buzzerOn = this.state.actuator.buzzerOn, isAuto = false): { ok: boolean; message: string } {
    if (!this.isPowered('actuatorRel')) {
      return { ok: false, message: '电磁执行器模块未安装或未上电。' }
    }
    this.state.actuator.relayOn = relayOn
    this.state.actuator.buzzerOn = buzzerOn
    this.pushProtocolPair(
      SENSOR_MODULES.actuatorRel.defaultAddr,
      0x06,
      0x03,
      [relayOn ? 0x01 : 0x00, buzzerOn ? 0x01 : 0x00],
      0x04,
      [relayOn ? 0x01 : 0x00, 0x00, 0x01],
      '继电器控制 0x06 0x03',
      `${isAuto ? '[自动联动] ' : ''}电磁继电器 ${relayOn ? '吸合 ON' : '释放 OFF'} · 蜂鸣指示 ${buzzerOn ? 'ON' : 'OFF'}`,
    )
    this.state.completedSteps[isAuto ? 'sen-act-auto' : 'sen-act-manual'] = true
    return {
      ok: true,
      message: `${isAuto ? '自动联动已触发：' : ''}电磁继电器已${relayOn ? '吸合 (ON)' : '释放 (OFF)'}。`,
    }
  }

  /** 主控网关巡检总线：采集已上电传感器数据并在开启联动时触发电磁执行器 */
  pollGatewayCategory(cat?: SensorCategoryId): { ok: boolean; message: string } {
    if (!this.state.adapterPlugged || !this.state.power) {
      return { ok: false, message: '请先接入 5V3A 适配器并打开实验台电源。' }
    }
    if (!this.isPowered('mainGateway')) {
      return { ok: false, message: '右侧大槽位 SL07T 尚未安装【主控网关】，无法发起总线巡检！' }
    }
    this.state.lastPolledAt = nowTime()
    const summaryParts: string[] = []

    if ((!cat || cat === 'env') && this.isPowered('envSensor')) {
      const tRaw = Math.round(this.state.env.tempC * 10)
      const hRaw = Math.round(this.state.env.humiPct * 10)
      const lux = this.getEffectiveLux()
      this.pushProtocolPair(
        SENSOR_MODULES.envSensor.defaultAddr,
        0x04,
        0x01,
        [0x00],
        0x02,
        [0x33, 0x00, (tRaw >> 8) & 0xff, tRaw & 0xff],
        '环境温湿度采集 0x04 0x01',
        `温度 ${this.state.env.tempC.toFixed(1)}℃ · 湿度 ${this.state.env.humiPct.toFixed(1)}% · 气压 ${this.state.env.pressureHpa.toFixed(1)}hPa · 烟雾 ${this.state.env.smokePpm}ppm`,
      )
      this.pushProtocolPair(
        SENSOR_MODULES.envSensor.defaultAddr,
        0x04,
        0x47,
        [0x00],
        0x48,
        [0x33, 0x00, (lux >> 8) & 0xff, lux & 0xff],
        '光照采集 0x04 0x47',
        `照度 ${lux} Lux${this.state.shadeCoverOn === 'envSensor' ? ' (黑色遮光盖已盖)' : ''}`,
      )
      this.state.completedSteps['sen-env-poll'] = true
      if (this.state.shadeCoverOn === 'envSensor') this.state.completedSteps['sen-env-shade'] = true
      summaryParts.push(`环境 ${this.state.env.tempC.toFixed(1)}℃/${lux}Lux/烟雾${this.state.env.smokePpm}ppm`)
    }

    if ((!cat || cat === 'det') && this.isPowered('detSensor')) {
      const hit = this.state.det.pirTriggered || this.state.det.irReflectCm <= 10 || this.state.det.vibrationG >= 1.5
      if (hit) this.state.completedSteps['sen-det-trig'] = true
      summaryParts.push(`探测:${hit ? '触发告警' : '正常待机'}`)
    }

    if ((!cat || cat === 'mag') && this.isPowered('magSensor')) {
      const mag = this.getMagneticReadings()
      summaryParts.push(`磁感:${mag.linearMv}mV G230=${mag.g230Triggered ? '导通' : '断开'}`)
    }

    if ((!cat || cat === 'recog') && this.isPowered('recogSensor')) {
      const res = this.sampleColorRecog()
      if (res.ok) summaryParts.push(`颜色:${res.detected}`)
    }

    if ((!cat || cat === 'weight') && this.isPowered('weightSensor')) {
      const w = this.sampleWeight()
      if (w.ok) summaryParts.push(`称重:${w.netG}g`)
    }

    // 网关自动阈值联动规则（烟雾 >= 600 ppm 或温度 >= 35°C）
    if (this.state.actuator.autoRuleEnabled && this.isPowered('actuatorRel')) {
      const trip =
        (this.isPowered('envSensor') &&
          (this.state.env.smokePpm >= this.state.actuator.smokeThresholdPpm ||
            this.state.env.tempC >= this.state.actuator.tempThresholdC)) ||
        (this.isPowered('detSensor') && this.state.det.pirTriggered)
      if (trip !== this.state.actuator.relayOn) {
        this.controlActuator(trip, trip, true)
        summaryParts.push(trip ? '联动继电器已吸合' : '联动继电器已复位')
      }
    }

    if (!summaryParts.length) {
      return { ok: false, message: '未检测到对应的已上电传感器模块，请先装配到底座左侧槽位！' }
    }
    return { ok: true, message: `主控网关巡检完成：${summaryParts.join(' ｜ ')}` }
  }
}
