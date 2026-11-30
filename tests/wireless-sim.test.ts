import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  WIRELESS_CHAPTERS,
  WIRELESS_EXPERIMENTS,
  WIRELESS_MODULES,
} from '../src/ftable-wireless/core/catalog.ts'
import {
  compileWirelessFirmware,
  createDefaultWirelessFirmwareConfig,
  generateWirelessFirmwareSource,
} from '../src/ftable-wireless/core/firmware.ts'
import {
  createDefaultWirelessUiState,
  hydrateWirelessWorkspace,
  serializeWirelessWorkspace,
} from '../src/ftable-wireless/core/persistence.ts'
import { WirelessSimulator } from '../src/ftable-wireless/core/simulator.ts'
import {
  WIRELESS_ACTION_SOURCES,
  WIRELESS_EXPERIMENT_SOURCES,
  type WirelessSourceBundle,
} from '../src/ftable-wireless/core/sourceCatalog.ts'
import { WIRELESS_SOURCE_CHALLENGES } from '../src/ftable-wireless/core/sourceChallenges.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')

test('Box 2 wireless catalog covers all 6 chapters, 12 modules, and 41 official experiments', () => {
  assert.equal(WIRELESS_CHAPTERS.length, 6)
  assert.equal(Object.keys(WIRELESS_MODULES).length, 12)
  assert.equal(WIRELESS_EXPERIMENTS.length, 41)

  const counts = Object.fromEntries(
    WIRELESS_CHAPTERS.map((c) => [c.id, WIRELESS_EXPERIMENTS.filter((e) => e.chapter === c.id).length]),
  )
  assert.deepEqual(counts, { wifi: 7, ble: 8, zigbee: 8, lora: 4, nbiot: 8, lte4g: 6 })
})

test('Chassis mechanical, power, debugger-type, and baud-rate interlocks work accurately', () => {
  const sim = new WirelessSimulator()
  // Large slot rejects small wireless board
  assert.equal(sim.installModule('loraI', 'SL07T').ok, false)
  assert.equal(sim.installModule('loraI', 'SL01T').ok, true)
  assert.equal(sim.installModule('bleI', 'SL02T').ok, true)

  // Live hot-plug blocked while powered
  sim.setPower(true)
  assert.equal(sim.installModule('wifiI', 'SL03T').ok, false)
  assert.equal(sim.detachSlot('SL01T').ok, false)

  // Debugger mismatch: CC-Debugger cannot attach to STM32 LoRa; J-Link cannot attach to TI CC2541 BLE
  assert.equal(sim.attachDebugger('SL01T', 'CC-Debugger 10P').ok, false)
  assert.equal(sim.attachDebugger('SL01T', 'J-Link 20P').ok, true)
  assert.equal(sim.attachDebugger('SL02T', 'J-Link 20P').ok, false)
  assert.equal(sim.attachDebugger('SL02T', 'CC-Debugger 10P').ok, true)

  // Baud mismatch rejected on serial command
  sim.setSerialOpen(true)
  sim.setHostBaud(9600)
  assert.equal(sim.loraWriteConfig('loraI', 433000).ok, false)
  sim.setHostBaud(57600)
  assert.equal(sim.loraWriteConfig('loraI', 433000).ok, true)
})

test('WiFi (ESP8266) AT state machine, CIPMUX guard, RSSI scan, and Lab 1.7 light + D6 LED flow', () => {
  const sim = new WirelessSimulator()
  sim.quickSetupExperiment('wifi-7')

  assert.equal(sim.wifiSendAt('AT').ok, true)
  assert.equal(sim.wifiSendAt('AT+CWMODE=3').ok, true)
  assert.equal(sim.wifiSendAt('AT+CWLAP').ok, true)
  assert.ok(sim.state.wifi.scanResults.length >= 4)

  // CIPSERVER requires CIPMUX=1 first
  assert.equal(sim.wifiSendAt('AT+CIPSERVER=1,8080').ok, false)
  assert.equal(sim.wifiSendAt('AT+CIPMUX=1').ok, true)
  assert.equal(sim.wifiSendAt('AT+CIPSERVER=1,8080').ok, true)

  assert.equal(sim.wifiQuickLinkDual().ok, true)
  sim.setEnv({ lightLux: 680 })
  assert.equal(sim.wifiCollectLight().ok, true)
  assert.equal(sim.state.wifi.lastLightLux, 680)
  assert.ok(sim.state.rs485Logs.some((l) => l.frame.cmdCategory === 0x04 && l.frame.cmdCode === 0x47))

  // Wireless D6 LED control
  assert.equal(sim.wifiSendSocketMsg('wifiI', 'D6=ON').ok, true)
  assert.equal(sim.state.modules.wifiII.leds.d6, true)
  assert.equal(sim.wifiSendSocketMsg('wifiI', 'D6=OFF').ok, true)
  assert.equal(sim.state.modules.wifiII.leds.d6, false)
})

test('BLE (CC2541) OSAL dual tasks, AES-128 key verification, 20B sub-packet temp/humi & motor control', () => {
  const sim = new WirelessSimulator()
  sim.quickSetupExperiment('ble-7')

  assert.equal(sim.bleQueryOsalTasks().ok, true)
  assert.equal(sim.bleSetDualTasks(true).ok, true)
  sim.bleTickDualTasks()
  assert.equal(sim.state.ble.osalSumValue, 1)
  sim.pressBoardKey('bleI', 2) // pauses sum task
  sim.bleTickDualTasks()
  assert.equal(sim.state.ble.osalSumValue, 1)

  // AES-128 right vs wrong key
  const enc = sim.bleAesEncrypt('SeaIOT_BLE_2026', '0123456789ABCDEF')
  assert.equal(enc.ok, true)
  const decOk = sim.bleAesDecrypt(enc.cipherHex, '0123456789ABCDEF')
  assert.equal(decOk.matched, true)
  const decBad = sim.bleAesDecrypt(enc.cipherHex, 'FFFFFFFFFFFFFFFF')
  assert.equal(decBad.matched, false)

  // Lab 2.7: 20B sub-packet temp/humi
  assert.equal(sim.bleConnectPair().ok, true)
  sim.setEnv({ tempC: 27.5, humiPct: 62.0 })
  assert.equal(sim.bleCollectTempHumi().ok, true)
  assert.equal(sim.state.ble.lastSubPackets.length, 2)
  assert.equal(sim.state.ble.lastTempC, 27.5)

  // Lab 2.8: stepper motor
  sim.quickSetupExperiment('ble-8')
  assert.equal(sim.bleConnectPair().ok, true)
  assert.equal(sim.bleDriveStepper(90).ok, true)
  assert.equal(sim.state.stepperAngleDeg, 90)
})

test('ZigBee (CC2530 Z-Stack) antenna guard, Star/Tree topology, multicast group, Temp/Humi & alarm', () => {
  const sim = new WirelessSimulator()
  sim.quickSetupExperiment('zigbee-2')

  // Unplugging 2.4G antenna blocks network formation
  sim.setAntenna('2.4g', false)
  assert.equal(sim.zigbeeFormNetwork().ok, false)
  sim.setAntenna('2.4g', true)
  assert.equal(sim.zigbeeFormNetwork().ok, true)
  assert.equal(sim.zigbeeJoinNodes().ok, true)
  assert.ok(sim.state.zigbee.nodes[1].lastHeartbeatHex.startsWith('FF 14 3E 00 00 01'))

  // Switch to tree topology: EndDevice parent changes to Router 0x143E
  assert.equal(sim.zigbeeSetTopology('tree').ok, true)
  assert.equal(sim.state.zigbee.nodes[2].parentAddr, '0x143E')

  // Group 0x0001 multicast & APS binding
  sim.zigbeeToggleGroup('cc2530SensorII')
  assert.equal(sim.zigbeeSendMessage('multicast', 'FLASH').ok, true)
  assert.equal(sim.zigbeeSendMessage('bind', 'PING').ok, false)
  assert.equal(sim.zigbeeBindNodes().ok, true)
  assert.equal(sim.zigbeeSendMessage('bind', 'PING').ok, true)

  // Lab 3.7 & 3.8
  assert.equal(sim.zigbeeCollectTempHumi().ok, true)
  assert.equal(sim.zigbeeControlAlarm(true, true).ok, true)
  assert.equal(sim.state.modules.cc2530SensorII.leds.buzzer, true)
})

test('LoRa (UM402) frequency matching, strict no-CRLF guard, KEY1/2, temp/humi & stepper motor', () => {
  const sim = new WirelessSimulator()
  sim.quickSetupExperiment('lora-2')

  // CRLF rejected like real hardware
  assert.equal(sim.loraSendHostCommand('D6=ON', true).ok, false)
  assert.equal(sim.loraSendHostCommand('D6=ON', false).ok, true)
  assert.equal(sim.state.modules.loraII.leds.d6, true)

  // Frequency mismatch drops packet
  assert.equal(sim.loraWriteConfig('loraI', 435000).ok, true)
  assert.equal(sim.loraSendHostCommand('D7=ON', false).ok, false)
  assert.equal(sim.loraWriteConfig('loraII', 435000).ok, true)
  assert.equal(sim.loraSendHostCommand('D7=ON', false).ok, true)
  assert.equal(sim.state.modules.loraII.leds.d7, true)

  // Slave KEY1 echoed on Host
  assert.equal(sim.pressBoardKey('loraII', 1).ok, true)
  assert.equal(sim.state.modules.loraI.oledLines[3], 'KEY1 pressed!')

  // Lab 4.4 Stepper motor
  sim.quickSetupExperiment('lora-4')
  assert.equal(sim.loraSendHostCommand('-180', false).ok, true)
  assert.equal(sim.state.stepperAngleDeg, -180)
})

test('NB-IoT (BC95-B5) SIM/antenna interlocks, CFUN=0 before NCONFIG, CoAP JSON upload & cloud motor', () => {
  const sim = new WirelessSimulator()
  sim.quickSetupExperiment('nbiot-7')

  // SIM & antenna checks
  sim.setSimCard('nbiot', false)
  assert.equal(sim.nbiotSendAt('AT+CIMI').ok, false)
  sim.setSimCard('nbiot', true)
  assert.equal(sim.nbiotSendAt('AT+CIMI').ok, true)

  sim.setAntenna('gsm', false)
  assert.equal(sim.nbiotSendAt('AT+CSQ').ok, false)
  sim.setAntenna('gsm', true)
  assert.equal(sim.nbiotSendAt('AT+CSQ').ok, true)

  // NCONFIG requires CFUN=0
  assert.equal(sim.nbiotSendAt('AT+NCONFIG=CR_0354_0338_SCRAMBLING,TRUE').ok, false)
  assert.equal(sim.nbiotSendAt('AT+CFUN=0').ok, true)
  assert.equal(sim.nbiotSendAt('AT+NCONFIG=CR_0354_0338_SCRAMBLING,TRUE').ok, true)
  assert.equal(sim.nbiotSendAt('AT+NRB').ok, true)

  // CoAP Temp/Humi upload + Lab 5.8 cloud motor
  assert.equal(sim.nbiotCoapUploadTempHumi(true).ok, true)
  assert.ok(sim.state.cloudLogs.some((c) => c.protocol === 'CoAP' && c.payload.includes('"connecttype":"CoAP"')))

  sim.quickSetupExperiment('nbiot-8')
  assert.equal(sim.nbiotCoapSubscribe().ok, true)
  assert.equal(sim.nbiotCloudControlStepper(120).ok, true)
  assert.equal(sim.state.stepperAngleDeg, 120)
})

test('4G LTE (Quectel EC20) CPIN error without SIM, TCP/UDP socket, JSON upload & cloud motor', () => {
  const sim = new WirelessSimulator()
  sim.quickSetupExperiment('lte4g-5')

  sim.setSimCard('lte4g', false)
  assert.equal(sim.lte4gSendAt('AT+CPIN?').ok, false)
  sim.setSimCard('lte4g', true)
  assert.equal(sim.lte4gSendAt('AT+CPIN?').ok, true)

  assert.equal(sim.lte4gUploadTempHumi().ok, true)
  assert.ok(sim.state.cloudLogs.some((c) => c.protocol === 'TCP' && c.payload.includes('"connecttype":"TCP"')))

  sim.quickSetupExperiment('lte4g-6')
  assert.equal(sim.lte4gQuickAttach('TCP').ok, true)
  assert.equal(sim.lte4gCloudControlStepper(-90).ok, true)
  assert.equal(sim.state.stepperAngleDeg, -90)
})

test('Firmware compiler validates macros and virtual flashing updates live board config', () => {
  const badLora = generateWirelessFirmwareSource('loraI', {
    ...createDefaultWirelessFirmwareConfig('loraI'),
    loraFreqKhz: 600000,
  })
  assert.equal(compileWirelessFirmware('loraI', badLora).ok, false)

  const sim = new WirelessSimulator()
  sim.quickSetupExperiment('lora-1')
  const goodLora = generateWirelessFirmwareSource('loraI', {
    ...createDefaultWirelessFirmwareConfig('loraI'),
    loraFreqKhz: 433000,
  })
  const flash = sim.flashModule('loraI', goodLora)
  assert.equal(flash.ok, true)
  assert.equal(sim.state.lora.hostFreqKhz, 433000)
})

test('Persistence round-trip preserves Box 2 workspace state safely', () => {
  const sim = new WirelessSimulator()
  sim.quickSetupExperiment('nbiot-7')
  sim.setEnv({ tempC: 31.2, humiPct: 48.5 })
  const ui = { ...createDefaultWirelessUiState(), activeChapter: 'nbiot' as const, activeExpId: 'nbiot-7' }
  const json = serializeWirelessWorkspace(sim.state, ui)
  const restored = hydrateWirelessWorkspace(json)
  assert.ok(restored)
  assert.equal(restored.ui.activeChapter, 'nbiot')
  assert.equal(restored.bench.slots.SL01T, 'nbiot')
  assert.equal(restored.bench.env.tempC, 31.2)
})

test('Real wireless source JSON bundles exist, are clean UTF-8, and match all source anchors & challenges', () => {
  const bundles = new Map<string, WirelessSourceBundle>()
  for (const ch of WIRELESS_CHAPTERS) {
    const p = path.join(ROOT_DIR, 'public', 'wireless-sources', `${ch.id}.json`)
    assert.ok(fs.existsSync(p), `Missing bundle ${p}`)
    const raw = fs.readFileSync(p, 'utf8')
    assert.ok(!raw.includes('\uFFFD'), `Garbled char in ${ch.id}.json`)
    const b = JSON.parse(raw) as WirelessSourceBundle
    assert.ok(b.files.length >= 4)
    bundles.set(ch.id, b)
  }

  for (const [key, req] of Object.entries(WIRELESS_ACTION_SOURCES)) {
    const b = bundles.get(req.bundleId)!
    const f = b.files.find((x) => x.id === req.file)
    assert.ok(f, `Action ${key} missing file ${req.file}`)
    if (req.funcName) {
      assert.ok(
        f.symbols.some((s) => s.name === req.funcName),
        `Action ${key} missing symbol ${req.funcName} in ${req.file}`,
      )
    }
  }

  for (const [expId, anchors] of Object.entries(WIRELESS_EXPERIMENT_SOURCES)) {
    for (const a of anchors) {
      const b = bundles.get(a.bundleId)!
      const f = b.files.find((x) => x.id === a.file)
      assert.ok(f, `Exp ${expId} missing file ${a.file}`)
      if (a.funcName) {
        assert.ok(
          f.symbols.some((s) => s.name === a.funcName),
          `Exp ${expId} missing symbol ${a.funcName} in ${a.file}`,
        )
      }
    }
  }

  assert.equal(WIRELESS_SOURCE_CHALLENGES.length, 8)
  for (const q of WIRELESS_SOURCE_CHALLENGES) {
    const b = bundles.get(q.sourceAnchor.bundleId)!
    const f = b.files.find((x) => x.id === q.sourceAnchor.file)
    assert.ok(f, `Challenge ${q.id} missing file ${q.sourceAnchor.file}`)
    if (q.sourceAnchor.funcName) {
      assert.ok(
        f.symbols.some((s) => s.name === q.sourceAnchor.funcName),
        `Challenge ${q.id} missing symbol ${q.sourceAnchor.funcName}`,
      )
    }
  }
})
