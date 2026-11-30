import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { getTecExperimentById } from '../src/tec-xp/core/experiments.ts'
import { CAPSTONE_PRESETS, compileMicrocodeAbel, generateMicrocodeAbel } from '../src/tec-xp/core/microcode.ts'
import { Pcec16Terminal } from '../src/tec-xp/core/pcec16.ts'
import { createInitialTecState, TecXpSimulator } from '../src/tec-xp/core/tecSimulator.ts'

function createFresh() {
  const state = createInitialTecState()
  const sim = new TecXpSimulator(state)
  const term = new Pcec16Terminal(sim)
  return { state, sim, term }
}

describe('TEC-XP-II 四值逻辑网络与安全保护测试', () => {
  it('VCC 与 GND 短接应立即触发短路保护', () => {
    const { sim } = createFresh()
    sim.addSingleWire('SYS_VCC', 'SYS_GND')
    assert.equal(sim.state.shortCircuit, true)
    assert.ok(sim.state.conflicts.some((c) => c.kind === 'short_circuit'))
  })

  it('74LS244 三态使能 /G5 悬空为高阻，接地后驱动彩虹排线点亮 H3', () => {
    const { sim } = createFresh()
    sim.state.sw1Mach = false
    sim.state.sw2Am2910 = false
    sim.state.sw3Alu = false
    sim.addRibbonCable('DP*P5', 'DP*H3')
    sim.setDataSwitchGroup(5, 0xa5)
    assert.equal(sim.state.ledH[3], 0x00)
    sim.addSingleWire('G5', 'SYS_GND')
    assert.equal(sim.state.ledH[3], 0xa5)
  })

  it('ZIF 座 IC1 插装 74LS138 自由连线后正确译码，拔掉 VCC 后停止输出', () => {
    const { sim } = createFresh()
    getTecExperimentById('free').autoSetup(sim)
    sim.setDataSwitchGroup(0, 3)
    assert.equal(sim.state.ledH[0], 0xf7)
    sim.setDataSwitchGroup(0, 5)
    assert.equal(sim.state.ledH[0], 0xdf)
    const vccWire = sim.state.wires.find((w) => w.kind === 'single' && w.toPin === 'IC1_P16')
    assert.ok(vccWire)
    sim.removeWire(vccWire.id)
    assert.equal(sim.state.ledH[0], 0x00)
  })
})

describe('TEC-XP-II 实验 1：脱机 4×AM2901 16位运算器与总线冲突检测', () => {
  it('能完成 D1→R0、D2→R1、R0+R1、R0-R1 并检测 DB 三态冲突', () => {
    const { sim } = createFresh()
    getTecExperimentById('exp1').autoSetup(sim)
    assert.equal(sim.state.conflicts.length, 0)
    sim.clockStep()
    assert.equal(sim.alu.regs[0], 0x0305)

    sim.setDataSwitchGroup(5, 0x01)
    sim.setDataSwitchGroup(1, 0x03)
    sim.setDataSwitchGroup(0, 0x00)
    sim.clockStep()
    assert.equal(sim.alu.regs[1], 0x0300)

    // Deliberately trigger DB bus contention (G=0 & OE=0)
    sim.setDataSwitchGroup(5, 0x10)
    sim.setDataSwitchGroup(4, 0b01100000)
    sim.setDataSwitchGroup(3, 0b10000000)
    assert.ok(sim.state.conflicts.some((c) => c.kind === 'bus_contention'))

    // Release /G1 & /G0 -> conflict clears and DB shows R0+R1 = 0605H BEFORE START
    sim.state.wires
      .filter((w) => w.kind === 'single' && (w.fromPin === 'G1' || w.fromPin === 'G0'))
      .forEach((w) => sim.removeWire(w.id))
    assert.equal(sim.state.conflicts.length, 0)
    assert.equal(sim.state.db, 0x0605)
    sim.clockStep()
    assert.equal(sim.alu.regs[0], 0x0605)

    // R0 - R1 -> R0 (0605H - 0300H = 0305H)
    sim.setDataSwitchGroup(4, 0b01100100)
    sim.setDataSwitchGroup(3, 0b10001000)
    assert.equal(sim.state.db, 0x0305)
    sim.clockStep()
    assert.equal(sim.alu.regs[0], 0x0305)
  })
})

describe('TEC-XP-II 实验 2：WinPc-Ec16 监控终端与完整微程序执行', () => {
  it('未接 SEL_signal↔DP*IRL 时搜索串口失败，接好后可运行累加和与大小写转换子程序', () => {
    const { sim, term } = createFresh()
    assert.equal(term.autoSearchPort().ok, false)

    const exp2 = getTecExperimentById('exp2')
    exp2.autoSetup(sim)
    assert.equal(term.autoSearchPort().ok, true)

    const ex4 = exp2.examples!.find((e) => e.id === 'ex2_4')!
    assert.equal(term.loadExampleProgram({ name: ex4.title, sections: ex4.sections, runHint: ex4.runHint }).ok, true)
    sim.prepareProgramRun(0x2060)
    let returned = false
    for (let i = 0; i < 200; i++) {
      if (sim.stepMachineInstruction(false).returnedToMonitor) {
        returned = true
        break
      }
    }
    assert.equal(returned, true)
    assert.equal(sim.alu.regs[1], 55)

    const ex5 = exp2.examples!.find((e) => e.id === 'ex2_5')!
    assert.equal(term.loadExampleProgram({ name: ex5.title, sections: ex5.sections, runHint: ex5.runHint }).ok, true)
    sim.usart.txHistory = []
    sim.prepareProgramRun(0x2080)
    returned = false
    for (let i = 0; i < 500; i++) {
      if (sim.stepMachineInstruction(false).returnedToMonitor) {
        returned = true
        break
      }
    }
    assert.equal(returned, true)
    assert.equal(String.fromCharCode(...sim.usart.txHistory), 'ABCDEF')
    assert.equal(sim.readMemWord(0x20f0), 0x0061)
    assert.equal(sim.readMemWord(0x20f5), 0x0066)
  })
})

describe('TEC-XP-II 实验 3：HM6116 易失性 RAM vs HN58C65 扩展 EEPROM 与写延时', () => {
  it('EEPROM 断电保持且验证 00FF 延时丢写 vs 02FF 延时全成功', () => {
    const { sim, term } = createFresh()
    const exp3 = getTecExperimentById('exp3')
    assert.equal(sim.writeMemWord(0x4000, 0x2424).ok, false)

    exp3.autoSetup(sim)
    assert.equal(sim.isExtEepromWired().ready, true)
    assert.equal(sim.writeMemWord(0x2020, 0x2222).ok, true)
    assert.equal(sim.writeMemWord(0x4000, 0x2424).ok, true)

    sim.setMainPower(false)
    sim.setMainPower(true)
    assert.equal(sim.readMemWord(0x4000), 0x2424)
    assert.notEqual(sim.readMemWord(0x2020), 0x2222)

    // Fast CI check using 3-word write loop with authentic 00FF vs 02FF delay subroutine
    const shortEx = exp3.examples!.find((e) => e.id === 'ex3_short_delay')!
    term.loadExampleProgram({ name: shortEx.title, sections: shortEx.sections, runHint: shortEx.runHint })
    sim.writeMemWord(0x2003, 0x0003, { bypassWiringCheck: true }) // 3 words for fast CI
    sim.extEeprom.fill(0xffff)
    sim.state.eepromWriteErrors = 0
    sim.state.eepromWriteSuccesses = 0
    sim.state.eepromWriteBusyUntilTick = -1
    sim.prepareProgramRun(0x2000)
    for (let i = 0; i < 4000; i++) {
      if (sim.stepMachineInstruction(true).returnedToMonitor) break
    }
    assert.ok(sim.state.eepromWriteErrors > 0)

    const goodEx = exp3.examples!.find((e) => e.id === 'ex3_good_delay')!
    term.loadExampleProgram({ name: goodEx.title, sections: goodEx.sections, runHint: goodEx.runHint })
    sim.writeMemWord(0x2003, 0x0003, { bypassWiringCheck: true })
    sim.extEeprom.fill(0xffff)
    sim.state.eepromWriteErrors = 0
    sim.state.eepromWriteSuccesses = 0
    sim.state.eepromWriteBusyUntilTick = -1
    sim.prepareProgramRun(0x2000)
    for (let i = 0; i < 8000; i++) {
      if (sim.stepMachineInstruction(true).returnedToMonitor) break
    }
    assert.equal(sim.state.eepromWriteErrors, 0)
    assert.equal(sim.readMemWord(0x4000), 0x0000)
    assert.equal(sim.readMemWord(0x4002), 0x0002)
  })
})

describe('TEC-XP-II 实验 4 / 大实验：ABEL 编译烧录并验证扩展指令 ADRM DR, [SR]', () => {
  it('编译含 ADRM(E3H→33H) 的 ABEL 源码后真实执行 R1 + [2050H] → R1', () => {
    const { sim, term } = createFresh()
    getTecExperimentById('capstone').autoSetup(sim)
    const adrm = CAPSTONE_PRESETS[0]
    const mapWithAdrm = [...sim.mach.mapRom, adrm.mapEntry]
    const uWithAdrm = [...sim.mach.getMicrocodeList(), ...adrm.microcode]
    const compiled = compileMicrocodeAbel(generateMicrocodeAbel(mapWithAdrm, uWithAdrm), mapWithAdrm)
    assert.equal(compiled.ok, true, compiled.errors.join('; '))

    sim.mach.mapRom = compiled.mapRom
    sim.mach.loadMicrocodeTable(compiled.microcode)
    sim.writeMemWord(0x2050, 0x0009, { bypassWiringCheck: true })
    assert.equal(term.loadExampleProgram({ name: 'ADRM', sections: [{ addr: 0x2000, asm: adrm.verifyAsm }], runHint: '' }).ok, true)

    sim.prepareProgramRun(0x2000)
    for (let i = 0; i < 50; i++) {
      if (sim.stepMachineInstruction(false).returnedToMonitor) break
    }
    assert.equal(sim.alu.regs[1], 0x000a)
  })
})

describe('TEC-XP-II 实验 5、6、7：单独 MACH ALU、三级嵌套中断、脱机 8251 串口', () => {
  it('实验 5：单独 MACH 8位运算器完成初值赋值与累加', () => {
    const { sim } = createFresh()
    getTecExperimentById('exp5').autoSetup(sim)
    assert.equal(sim.state.db & 0xff, 0x25)
    sim.clockStep()
    assert.equal(sim.state.ab & 0xff, 0x25)
    sim.setDataSwitchGroup(5, 0x30)
    sim.setDataSwitchGroup(4, 0x10)
    assert.equal(sim.state.db & 0xff, 0x35)
    sim.clockStep()
    assert.equal(sim.state.ab & 0xff, 0x35)
  })

  it('实验 6：三级嵌套中断 1级被3级打断并进入3级中断服务程序', () => {
    const { sim, term } = createFresh()
    const exp6 = getTecExperimentById('exp6')
    exp6.autoSetup(sim)
    const nest = exp6.examples![0]
    assert.equal(term.loadExampleProgram({ name: nest.title, sections: nest.sections, runHint: '' }).ok, true)

    sim.prepareProgramRun(0x2000)
    sim.stepMachineInstruction(false) // EI
    assert.equal(sim.mach.inte, 1)

    sim.setInterruptButton(1, true)
    sim.setInterruptButton(1, false)
    let entered1 = false
    for (let i = 0; i < 10; i++) {
      if (sim.stepMachineInstruction(false).enteredInterrupt === 1) {
        entered1 = true
        break
      }
    }
    assert.equal(entered1, true)
    assert.equal(sim.mach.intPriority, 1)

    sim.stepMachineInstruction(false) // JMPA 2120
    sim.stepMachineInstruction(false) // EI
    sim.setInterruptButton(3, true)
    sim.setInterruptButton(3, false)
    let entered3 = false
    for (let i = 0; i < 10; i++) {
      if (sim.stepMachineInstruction(false).enteredInterrupt === 3) {
        entered3 = true
        break
      }
    }
    assert.equal(entered3, true)
    assert.equal(sim.mach.intPriority, 3)
  })

  it('实验 7：脱机手连 8251 写入 4EH / 37H 并输出字符 7', () => {
    const { sim } = createFresh()
    getTecExperimentById('exp7').autoSetup(sim)
    sim.usart.txHistory = []
    sim.clockStep()
    sim.setDataSwitchGroup(1, 0x37)
    sim.clockStep()
    assert.equal(sim.usart.initialized, true)
    sim.setDataSwitchGroup(0, 0x80)
    sim.clockStep()
    assert.equal(String.fromCharCode(...sim.usart.txHistory), '7')
  })
})
