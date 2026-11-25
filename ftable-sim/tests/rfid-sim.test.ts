import assert from 'node:assert/strict'
import test from 'node:test'
import {
  asciiToBytes,
  buildFrame,
  calcCrc8,
  decodeEm4100ConfigBytes,
  encodeEm4100ConfigBytes,
  hexToBytes,
  parseFrame,
  uint16ToBytes,
  uint32ToBytes,
} from '../src/core/protocol.ts'
import { compileFirmwareSource } from '../src/core/firmware.ts'
import { createDefaultUiState, hydrateWorkspace, serializeWorkspace } from '../src/core/persistence.ts'
import { FTableSimulator } from '../src/core/simulator.ts'
import { EXPERIMENTS, MODULES } from '../src/core/catalog.ts'

test('Fantai CRC8 matches official lab manual frames byte-for-byte', () => {
  const manualFrames = [
    'FE 1F 0A 0F 00 00 00 00 00 00 03 01 0C 17 01 00 4F FF', // 125K 串口测试请求
    'FE 1F 82 0F 00 00 03 01 00 00 00 00 0C 18 01 01 93 FF', // 125K 串口测试响应
    'FE 1F 0A 17 00 00 00 00 00 00 03 02 0C 17 01 00 CE FF', // 13.56M 串口测试请求
    'FE 1F 82 34 00 00 03 02 00 00 00 00 0C BC 04 69 78 4C 05 18 FF', // 14443A 防碰撞读卡响应
    'FE 1F 0A 50 00 00 00 00 00 00 03 03 0C 27 01 00 99 FF', // 900M 获取信息
    'FE 1F 0A 0C 00 00 00 00 00 00 03 06 0C 71 01 00 9A FF', // 条码读取版本
    'FE 1F 0A 52 00 00 00 00 00 00 03 05 0C 17 01 00 8C FF', // 指纹串口测试
  ]
  for (const hex of manualFrames) {
    const parsed = parseFrame(hex)
    assert.equal(parsed.ok, true, `Failed to parse official frame: ${hex}`)
  }

  // Corrupt CRC must fail
  const bad = parseFrame('FE 1F 0A 0F 00 00 00 00 00 00 03 01 0C 17 01 00 4E FF')
  assert.equal(bad.ok, false)

  // buildFrame reproduces exact official frame
  const built = buildFrame({
    random: 0x0f,
    targetId: [0x00, 0x00, 0x03, 0x01],
    cmdCategory: 0x0c,
    cmdCode: 0x17,
    payload: [0x00],
  })
  assert.equal(built.hex, 'FE 1F 0A 0F 00 00 00 00 00 00 03 01 0C 17 01 00 4F FF')
  assert.equal(calcCrc8(hexToBytes('1F 0A 0F 00 00 00 00 00 00 03 01 0C 17 01 00')!), 0x4f)
})

test('EM4100 64-bit Manchester encoder/decoder round-trips custom card numbers', () => {
  const encoded = encodeEm4100ConfigBytes(12, 87654321)
  assert.equal(encoded.length, 8)
  assert.equal(decodeEm4100ConfigBytes(encoded), '0087654321')
})

test('Hardware slot size validation and power safety interlocks work', () => {
  const sim = new FTableSimulator()
  // All RFID series modules belong to small slots SL01T-SL06T and are rejected in large slots SL07T/SL08T
  assert.equal(sim.installModule('lf125k', 'SL07T').ok, false)
  assert.equal(sim.installModule('lf125k', 'SL01T').ok, true)
  assert.equal(sim.installModule('rf24gTag', 'SL08T').ok, false)
  assert.equal(sim.installModule('rf24gTag', 'SL02T').ok, true)
  // Power ON blocks hot-swap
  sim.setPower(true)
  assert.equal(sim.detachSlot('SL01T').ok, false)
  assert.equal(sim.installModule('hf1356m', 'SL03T').ok, false)
})

test('Scheme 2 Keil compile + J-Link flash modifies live baud rate, RS485 address, and Flash erase state', () => {
  const sim = new FTableSimulator()
  sim.installModule('lf125k', 'SL01T')
  sim.setPower(true)
  sim.setSerialOpen(true)

  // Invalid baud fails compile
  const badCompile = compileFirmwareSource(
    'lf125k',
    MODULES.lf125k.defaultFirmwareCode.replace('57600', '12345'),
  )
  assert.equal(badCompile.ok, false)

  // Must attach J-Link before flashing/erasing
  assert.equal(sim.eraseModuleFlash('lf125k').ok, false)
  assert.equal(sim.attachJLink('SL01T').ok, true)

  // Erase makes chip blank & unresponsive
  assert.equal(sim.eraseModuleFlash('lf125k').ok, true)
  assert.equal(sim.sendCommand('lf125k', 0x0c, 0x17, [0x00]).ok, false)

  // Edit baud=115200 and addr=0x09, flash via J-Link
  const customCode = MODULES.lf125k.defaultFirmwareCode
    .replace('57600', '115200')
    .replace('0x01', '0x09')
  const flashRes = sim.flashModuleFirmware('lf125k', customCode)
  assert.equal(flashRes.ok, true)

  // Still at hostBaud=57600 -> fails due to baud mismatch
  assert.equal(sim.sendCommand('lf125k', 0x0c, 0x17, [0x00]).ok, false)

  // Switch host baud to 115200 -> old address 03:01 does not answer, new address 03:09 answers!
  sim.setHostBaud(115200)
  assert.equal(
    sim.sendCommand('lf125k', 0x0c, 0x17, [0x00], { overrideTargetAddr: [0, 0, 3, 1] }).ok,
    false,
  )
  const okRes = sim.sendCommand('lf125k', 0x0c, 0x17, [0x00])
  assert.equal(okRes.ok, true)
  assert.equal(okRes.rxFrame?.localId[3], 0x09)
})

test('All 6 RFID/ID modules execute full protocol workflows end-to-end', () => {
  // 1) 125K encrypted R/W + new card maker
  const sim = new FTableSimulator()
  sim.quickSetupExperiment('lf-5')
  assert.equal(sim.sendCommand('lf125k', 0x0c, 0x19, [0x01]).ok, true)
  assert.equal(sim.sendCommand('lf125k', 0x0c, 0x13, [1, 2, 3, 4]).ok, true)
  // Unencrypted write rejected while encrypted
  assert.equal(sim.sendCommand('lf125k', 0x0c, 0x0b, [0, 1, 1, 4, 0xaa, 0xbb, 0xcc, 0xdd]).ok, false)
  // Wrong password rejected
  assert.equal(sim.sendCommand('lf125k', 0x0c, 0x07, [0, 1, 1, 4, 0xaa, 0xbb, 0xcc, 0xdd, 9, 9, 9, 9]).ok, false)
  // Right password succeeds and reads back
  assert.equal(sim.sendCommand('lf125k', 0x0c, 0x07, [0, 1, 1, 4, 0xaa, 0xbb, 0xcc, 0xdd, 1, 2, 3, 4]).ok, true)
  const lfRead = sim.sendCommand('lf125k', 0x0c, 0x09, [0, 1, 1, 4, 1, 2, 3, 4])
  assert.equal(lfRead.ok, true)
  assert.equal(lfRead.data?.readHex, 'AA BB CC DD')

  // 2) 13.56M 14443A wallet + 15693 multi-tag
  sim.quickSetupExperiment('hf-7')
  assert.equal(sim.sendCommand('hf1356m', 0x0c, 0x19, [0x01]).ok, true)
  assert.equal(sim.sendCommand('hf1356m', 0x0c, 0xc9, uint32ToBytes(0)).ok, true)
  assert.equal(sim.sendCommand('hf1356m', 0x0c, 0xcb, uint32ToBytes(5000)).ok, true)
  assert.equal(sim.sendCommand('hf1356m', 0x0c, 0xd1, uint32ToBytes(400)).ok, true)
  const bal = sim.sendCommand('hf1356m', 0x0c, 0xcd, [0x00])
  assert.equal(bal.data?.balanceFen, 4600)

  // 3) 900M UHF low power failure + TID read-only protection + USER R/W
  sim.quickSetupExperiment('uhf-5')
  assert.equal(sim.sendCommand('uhf900m', 0x0c, 0x39, [5]).ok, true)
  assert.equal(sim.sendCommand('uhf900m', 0x0c, 0x01, [0]).ok, false) // < 8 dBm fails
  assert.equal(sim.sendCommand('uhf900m', 0x0c, 0x39, [20]).ok, true)
  assert.equal(sim.sendCommand('uhf900m', 0x0c, 0x01, [0]).ok, true)
  // Write TID (bank 2) must fail
  assert.equal(sim.sendCommand('uhf900m', 0x0c, 0x89, [2, 0, 1, 2, 0x11, 0x22, 0, 0, 0, 0]).ok, false)
  // Write USER (bank 3) succeeds
  assert.equal(sim.sendCommand('uhf900m', 0x0c, 0x89, [3, 0, 2, 2, 0xde, 0xad, 0xbe, 0xef, 0, 0, 0, 0]).ok, true)
  const uhfRead = sim.sendCommand('uhf900m', 0x0c, 0x8b, [3, 0, 2, 2, 0, 0, 0, 0])
  assert.equal(uhfRead.data?.readHex, 'DE AD BE EF')

  // 4) 2.4G Active search, channel mismatch, LED/Buzzer control
  sim.quickSetupExperiment('rf24g-4')
  assert.equal(sim.sendCommand('rf24gReader', 0x0c, 0x4d, [0], { forward: true }).ok, true)
  assert.equal(
    sim.sendCommand('rf24gReader', 0x06, 0x31, [0x82, 0x22, 0x23, 0x24, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0], { forward: true }).ok,
    true,
  )
  assert.equal(sim.state.rf24gTagLedOn, true)

  // 5) Barcode scan & POS payment
  sim.quickSetupExperiment('bc-4')
  assert.equal(sim.sendCommand('barcode', 0x0c, 0x71, [0]).data?.version, 'FW v2.1.37')
  assert.equal(sim.sendCommand('barcode', 0x0c, 0x81, [0]).ok, true)
  assert.equal(sim.triggerBarcodeScan('bc-pay-100').ok, true)
  const before = sim.state.barcodeBalanceFen
  assert.equal(sim.sendCommand('barcode', 0x0c, 0x83, asciiToBytes('000000')).ok, false)
  assert.equal(sim.sendCommand('barcode', 0x0c, 0x83, asciiToBytes('123456')).ok, true)
  assert.equal(sim.state.barcodeBalanceFen, before - 1000)

  // 6) Fingerprint 2-pass enroll + search + stepper motor
  sim.quickSetupExperiment('fp-1')
  sim.state.fingerPresentId = 'fp-user2'
  assert.equal(sim.sendCommand('fingerprint', 0x0c, 0x57, [0]).ok, true)
  assert.equal(sim.sendCommand('fingerprint', 0x0c, 0x59, [1]).ok, true)
  assert.equal(sim.sendCommand('fingerprint', 0x0c, 0x57, [0]).ok, true)
  assert.equal(sim.sendCommand('fingerprint', 0x0c, 0x59, [2]).ok, true)
  assert.equal(sim.sendCommand('fingerprint', 0x0c, 0x61, [0]).ok, true)
  assert.equal(sim.sendCommand('fingerprint', 0x0c, 0x63, [1, ...uint16ToBytes(5)]).ok, true)
  assert.equal(sim.sendCommand('fingerprint', 0x0c, 0x57, [0]).ok, true)
  assert.equal(sim.sendCommand('fingerprint', 0x0c, 0x59, [1]).ok, true)
  const search = sim.sendCommand('fingerprint', 0x0c, 0x5d, [1, 0, 0, 0, 20])
  assert.equal(search.ok, true)
  assert.equal(search.data?.page, 5)

  // Catalog completeness: 31 official RFID experiments
  assert.equal(EXPERIMENTS.length, 31)
})

test('Workspace persistence round-trips custom firmware/cards and resetToFactory restores clean defaults', () => {
  const sim = new FTableSimulator()
  sim.quickSetupExperiment('lf-5')
  sim.attachJLink('SL01T')

  // Customize firmware & encrypt card & spend barcode balance
  const customCode = MODULES.lf125k.defaultFirmwareCode.replace('57600', '115200')
  assert.equal(sim.flashModuleFirmware('lf125k', customCode).ok, true)
  sim.state.barcodeBalanceFen = 4200
  sim.state.fpDatabase[9] = { owner: '测试员', sig: 'FP-SIG-TEST' }

  const ui = createDefaultUiState()
  ui.activeChapter = 'fingerprint'
  ui.activeExpId = 'fp-3'
  ui.rightTab = 'flasher'

  const json = serializeWorkspace(sim.state, ui)
  const restored = hydrateWorkspace(json)
  assert.ok(restored)
  assert.equal(restored.ui.activeChapter, 'fingerprint')
  assert.equal(restored.ui.activeExpId, 'fp-3')
  assert.equal(restored.bench.slots.SL01T, 'lf125k')
  assert.equal(restored.bench.modules.lf125k.firmwareConfig.baudRate, 115200)
  assert.equal(restored.bench.modules.lf125k.isCustomFirmware, true)
  assert.equal(restored.bench.barcodeBalanceFen, 4200)
  assert.equal(restored.bench.fpDatabase[9]?.owner, '测试员')
  assert.ok(restored.bench.protocolLogs.every((l) => !l.hex || Boolean(l.segments)))

  // Tampered/corrupted JSON safely returns null instead of throwing
  assert.equal(hydrateWorkspace('{not-json'), null)

  // Global factory reset restores all modules, slots, balances, and databases
  sim.resetToFactory()
  assert.equal(sim.state.power, false)
  assert.equal(sim.state.slots.SL01T, null)
  assert.equal(sim.state.modules.lf125k.firmwareConfig.baudRate, 57600)
  assert.equal(sim.state.modules.lf125k.isCustomFirmware, false)
  assert.equal(sim.state.barcodeBalanceFen, 12900)
  assert.equal(sim.state.fpDatabase[9], undefined)
})
