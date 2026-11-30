import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseFrame } from '../src/ftable-rfid/core/protocol.ts'
import { SENSOR_CATEGORIES, SENSOR_EXPERIMENTS, SENSOR_MODULES, SENSOR_SLOTS } from '../src/ftable-sensor/core/catalog.ts'
import {
  createDefaultSensorUiState,
  hydrateSensorWorkspace,
  serializeSensorWorkspace,
} from '../src/ftable-sensor/core/persistence.ts'
import { SensorSimulator } from '../src/ftable-sensor/core/simulator.ts'

test('Box 1 sensor catalog aligns with 8 PCB boards, 6 categories, and 8 physical slots', () => {
  assert.equal(Object.keys(SENSOR_MODULES).length, 8)
  assert.equal(SENSOR_SLOTS.filter((s) => s.size === 'small').length, 6)
  assert.equal(SENSOR_SLOTS.filter((s) => s.size === 'large').length, 2)
  assert.equal(SENSOR_CATEGORIES.length, 6)
  assert.equal(SENSOR_EXPERIMENTS.length, 6)
  const invNums = Object.values(SENSOR_MODULES)
    .map((m) => m.inventoryNo)
    .sort((a, b) => a - b)
  assert.deepEqual(invNums, [1, 2, 3, 4, 5, 6, 7, 8])
})

test('Slot size interlock and #9 5V3A adapter power interlock work properly', () => {
  const sim = new SensorSimulator()
  // 大板主控网关不能插入小槽位 SL01T
  const wrongSmall = sim.installModule('mainGateway', 'SL01T')
  assert.equal(wrongSmall.ok, false)

  // 小板环境传感器不能插入大槽位 SL07T
  const wrongLarge = sim.installModule('envSensor', 'SL07T')
  assert.equal(wrongLarge.ok, false)

  // 正确装配大板与小板
  assert.equal(sim.installModule('mainGateway', 'SL07T').ok, true)
  assert.equal(sim.installModule('envSensor', 'SL01T').ok, true)

  // 未接 5V3A 适配器时禁止上电
  sim.setAdapterPlugged(false)
  assert.equal(sim.setPower(true).ok, false)
  assert.equal(sim.isPowered('mainGateway'), false)

  // 接通 #9 5V3A 后允许上电
  assert.equal(sim.setAdapterPlugged(true).ok, true)
  assert.equal(sim.setPower(true).ok, true)
  assert.equal(sim.isPowered('mainGateway'), true)
})

test('#10 shade cover attenuates lux & enables TCS320 dark calibration', () => {
  const sim = new SensorSimulator()
  sim.quickSetupAll()
  const brightLux = sim.getEffectiveLux()
  assert.ok(brightLux >= 100)

  // 环境传感遮光对比
  sim.setShadeCover('envSensor')
  assert.ok(sim.getEffectiveLux() < brightLux * 0.1)
  assert.equal(sim.pollGatewayCategory('env').ok, true)
  assert.equal(sim.state.completedSteps['sen-env-poll'], true)
  assert.equal(sim.state.completedSteps['sen-env-shade'], true)

  // 未盖黑盖不允许识别传感器暗校准
  assert.equal(sim.calibrateDarkRecog().ok, false)
  sim.setShadeCover('recogSensor')
  assert.equal(sim.calibrateDarkRecog().ok, true)
  assert.equal(sim.state.recog.darkCalibrated, true)

  // 取下遮光盖后正常采样 RGB
  sim.setShadeCover('none')
  sim.state.recog.targetColor = 'blue'
  const rgbRes = sim.sampleColorRecog()
  assert.equal(rgbRes.ok, true)
  assert.ok(rgbRes.detected.includes('蓝'))
})

test('#11 magnet polarity & distance physics govern AH3503 linear and G230 switch Hall sensors', () => {
  const sim = new SensorSimulator()
  sim.quickSetupExperiment('sen-mag')
  assert.equal(sim.getMagneticReadings().linearMv, 2500)

  sim.setMagnet({ attached: true, polarity: 'S', distanceMm: 8 })
  const sReading = sim.getMagneticReadings()
  assert.ok(sReading.linearMv > 2500)
  assert.equal(sReading.g230Triggered, true)
  assert.equal(sReading.reedTriggered, true)

  sim.setMagnet({ attached: true, polarity: 'N', distanceMm: 8 })
  const nReading = sim.getMagneticReadings()
  assert.ok(nReading.linearMv < 2500)
  assert.equal(nReading.g230Triggered, false)
  assert.equal(sim.state.completedSteps['sen-mag-pole'], true)
  assert.equal(sim.state.completedSteps['sen-mag-n'], true)
})

test('Weight Tare & overload check and RS485 gateway 0x06 0x03 auto-linkage generate CRC8 frames', () => {
  const sim = new SensorSimulator()
  sim.quickSetupAll()

  // 称重去皮与加载砝码
  sim.state.weight.grossG = 120
  assert.equal(sim.tareWeight().ok, true)
  assert.equal(sim.getNetWeightG(), 0)
  sim.state.weight.grossG = 620
  const sample = sim.sampleWeight()
  assert.equal(sample.netG, 500)
  assert.equal(sample.overload, false)

  // 手动与自动联动继电器，验证 CRC8 合法帧
  assert.equal(sim.controlActuator(false, false).ok, true)
  sim.state.env.smokePpm = 800
  sim.state.actuator.autoRuleEnabled = true
  const poll = sim.pollGatewayCategory()
  assert.equal(poll.ok, true)
  assert.equal(sim.state.actuator.relayOn, true)
  assert.ok(sim.state.protocolLogs.length >= 4)
  assert.ok(sim.state.protocolLogs.every((log) => parseFrame(log.hex).ok))
})

test('Box 1 workspace persistence round-trip validates slots and UI state', () => {
  const sim = new SensorSimulator()
  sim.quickSetupExperiment('sen-act')
  const ui = createDefaultSensorUiState()
  ui.activeCategory = 'act'
  ui.activeExpId = 'sen-act'
  ui.rightTab = 'protocol'

  const serialized = serializeSensorWorkspace(sim.state, ui)
  const restored = hydrateSensorWorkspace(serialized)
  assert.ok(restored)
  assert.equal(restored.ui.activeCategory, 'act')
  assert.equal(restored.ui.rightTab, 'protocol')
  assert.equal(restored.bench.slots.SL04T, 'actuatorRel')
  assert.equal(restored.bench.slots.SL07T, 'mainGateway')
  assert.equal(restored.bench.slots.SL08T, 'gatewayExt')
})
