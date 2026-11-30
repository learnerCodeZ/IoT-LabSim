<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ALU8_ABEL_SOURCE,
  CAPSTONE_PRESETS,
  compileMicrocodeAbel,
  DEFAULT_MAP_ROM,
  DEFAULT_MICROCODE,
  generateMicrocodeAbel,
  HARDWIRED_ABEL_SOURCE,
  type CapstoneExtensionPreset,
} from '../core/microcode'
import type { Pcec16Terminal } from '../core/pcec16'
import type { TecXpSimulator } from '../core/tecSimulator'
import { binN, hex2, type MachMode } from '../core/types'

const props = defineProps<{
  sim: TecXpSimulator
  terminal: Pcec16Terminal
}>()

const emit = defineEmits<{
  (e: 'notify', level: 'ok' | 'warn' | 'error' | 'info', text: string): void
  (e: 'switch-terminal'): void
}>()

const subTab = ref<'ucm' | 'abel' | 'capstone'>('ucm')
const abelCode = ref<string>(generateMicrocodeAbel(props.sim.mach.mapRom, props.sim.mach.getMicrocodeList()))
const compileLog = ref<string[]>([
  'ispLEVER / ispVM System 虚拟综合烧录器已就绪。',
  '支持编辑 ABEL 真值表（MAPROM + 32位控存 µCM），点击「编译 & 生成 JED」→「ispVM 下载 (GO)」即时生效！',
])
const jedReady = ref(false)
const pendingCompiled = ref<ReturnType<typeof compileMicrocodeAbel> | null>(null)

const state = computed(() => props.sim.state)
const ucodeList = computed(() => {
  void state.value.machJedInfo
  void state.value.tickCount
  return props.sim.mach.getMicrocodeList()
})

function switchMachMode(mode: MachMode) {
  props.sim.setMachMode(mode)
  if (mode === 'microprogram') {
    abelCode.value = generateMicrocodeAbel(props.sim.mach.mapRom, props.sim.mach.getMicrocodeList())
  } else if (mode === 'hardwired') {
    abelCode.value = HARDWIRED_ABEL_SOURCE
  } else {
    abelCode.value = ALU8_ABEL_SOURCE
  }
  jedReady.value = false
  emit('notify', 'ok', `已将 LC4256V 切换至：${mode === 'microprogram' ? '微程序控制器' : mode === 'hardwired' ? '硬布线控制器 (实验8)' : '单独 8 位运算器 (实验5)'}`)
}

function handleCompileAbel() {
  if (state.value.machMode !== 'microprogram') {
    compileLog.value = [
      `[ispLEVER] Compiling ${state.value.machMode === 'mach_alu8' ? 'alu8_16.abl' : 'inst_11_rom.abl'} for LC4256V-75T176C...`,
      `[AHDL2BLF] Syntax check passed. Equations fitted cleanly (0 errors).`,
      `[JEDEC] Generated ${state.value.machMode}.jed successfully.`,
    ]
    jedReady.value = true
    emit('notify', 'ok', 'ABEL 编译通过并生成 .jed，请点击「ispVM 下载 (GO)」')
    return
  }

  const res = compileMicrocodeAbel(abelCode.value, props.sim.mach.mapRom)
  pendingCompiled.value = res
  const logs: string[] = [
    '[ispLEVER] Starting AHDL2BLF ABEL-HDL Processor (LC4256V-75T176C)...',
    ...res.errors.map((e) => `[ERROR] ${e}`),
    ...res.warnings.map((w) => `[WARN] ${w}`),
    `[SUMMARY] ${res.jedSummary}`,
  ]
  compileLog.value = logs
  jedReady.value = res.ok
  if (res.ok) emit('notify', 'ok', '编译成功并生成 JEDEC 文件！点击「ispVM 下载 (GO)」烧录到 MACH')
  else emit('notify', 'error', `ABEL 编译失败：${res.errors[0]}`)
}

function handleDownloadJed() {
  if (!jedReady.value) {
    handleCompileAbel()
    if (!jedReady.value) return
  }
  if (state.value.machMode === 'microprogram' && pendingCompiled.value?.ok) {
    props.sim.mach.mapRom = pendingCompiled.value.mapRom
    props.sim.mach.loadMicrocodeTable(pendingCompiled.value.microcode)
    props.sim.mach.jedInfo = `用户烧录成功 · MAPROM=${pendingCompiled.value.mapRom.length} · µCM=${pendingCompiled.value.microcode.length}`
    props.sim.state.machJedInfo = props.sim.mach.jedInfo
  }
  props.sim.evaluateCombinational()
  compileLog.value = [
    ...compileLog.value,
    '[ispVM] SCAN -> Found Device #1: Lattice LC4256V(B) via JTAG 10P',
    '[ispVM] Erase -> Program -> Verify ... PASS (100%)!',
  ]
  emit('notify', 'ok', 'ispVM 在线烧录 LC4256V 成功！新微程序/指令已在硬件生效。')
}

function applyCapstonePreset(preset: CapstoneExtensionPreset) {
  props.sim.setMachMode('microprogram')
  // Merge into MAPROM & Microcode (replace if same opcode/addr exists)
  const map = props.sim.mach.mapRom.filter((m) => m.opcode !== preset.mapEntry.opcode)
  map.push({ ...preset.mapEntry })
  props.sim.mach.mapRom = map

  const uList = props.sim.mach.getMicrocodeList().filter((u) => !preset.microcode.some((p) => p.addr === u.addr))
  uList.push(...preset.microcode.map((p) => ({ ...p })))
  props.sim.mach.loadMicrocodeTable(uList)

  abelCode.value = generateMicrocodeAbel(props.sim.mach.mapRom, props.sim.mach.getMicrocodeList())
  props.sim.mach.jedInfo = `已扩展大实验指令 ${preset.mapEntry.mnemonic} (${hex2(preset.mapEntry.opcode)}H → ${hex2(preset.mapEntry.entryAddr)}H)`
  props.sim.state.machJedInfo = props.sim.mach.jedInfo
  props.sim.evaluateCombinational()
  compileLog.value = [
    `[大实验模板] 已向 MAPROM 添加 ${preset.mapEntry.mnemonic} (操作码 ${hex2(preset.mapEntry.opcode)}H → 微入口 ${hex2(preset.mapEntry.entryAddr)}H)`,
    `[大实验模板] 已向 µCM 写入 ${preset.microcode.length} 条微指令并同步生成 ABEL 源码与 JED 烧录！`,
  ]
  emit('notify', 'ok', `已将指令 ${preset.mapEntry.mnemonic} 编译烧录至 LC4256V！`)
}

function loadCapstoneVerifyProgram(preset: CapstoneExtensionPreset) {
  applyCapstonePreset(preset)
  // Seed memory 2050H = 0009H (for PPT ADRM / HXRM tests!)
  props.sim.writeMemWord(0x2050, 0x0009, { bypassWiringCheck: true })
  props.terminal.loadExampleProgram({
    name: `验证扩展指令 ${preset.mapEntry.mnemonic}`,
    sections: [{ addr: 0x2000, asm: preset.verifyAsm }],
    runHint: `已预置 [2050H]=0009H，请点击「自动搜索串口」后输入 G 2000 或 T 2000 验证！`,
  })
  emit('switch-terminal')
}

function resetDefaultFirmware() {
  props.sim.mach.mapRom = DEFAULT_MAP_ROM.map((m) => ({ ...m }))
  props.sim.mach.loadMicrocodeTable(DEFAULT_MICROCODE)
  props.sim.setMachMode('microprogram')
  abelCode.value = generateMicrocodeAbel(props.sim.mach.mapRom, props.sim.mach.getMicrocodeList())
  emit('notify', 'ok', '已还原出厂微程序控制器固件 (a_16_mc_1_new_1006.abl)')
}
</script>

<template>
  <div class="mach-panel">
    <!-- LC4256V Mode Switcher -->
    <div class="mode-bar">
      <button :class="['m-btn', { active: state.machMode === 'microprogram' }]" @click="switchMachMode('microprogram')">
        微程序控制器 (a_16_mc_1)
      </button>
      <button :class="['m-btn', { active: state.machMode === 'hardwired' }]" @click="switchMachMode('hardwired')">
        硬布线控制器 (实验8)
      </button>
      <button :class="['m-btn', { active: state.machMode === 'mach_alu8' }]" @click="switchMachMode('mach_alu8')">
        独立8位ALU (实验5)
      </button>
    </div>

    <div class="jed-banner">
      <span>🔥 {{ state.machJedInfo }}</span>
      <button class="link-btn" @click="resetDefaultFirmware">恢复出厂固件</button>
    </div>

    <!-- Sub Tabs -->
    <div class="sub-tabs">
      <button :class="{ active: subTab === 'ucm' }" @click="subTab = 'ucm'">控存 µCM ({{ ucodeList.length }}条)</button>
      <button :class="{ active: subTab === 'abel' }" @click="subTab = 'abel'">ABEL 源码 & ispVM 烧录</button>
      <button :class="{ active: subTab === 'capstone' }" @click="subTab = 'capstone'">🎓 课程大实验指令扩展</button>
    </div>

    <!-- Tab 1: Visual Control Store (µCM) Table -->
    <div v-if="subTab === 'ucm'" class="ucm-wrap">
      <div class="ucm-hint">
        当前执行微地址：<b>YY = {{ hex2(state.yy) }}H</b> · 单步按面板 <b>START</b> 按钮可逐拍高亮跟踪！
      </div>
      <div class="ucm-table-scroll">
        <table class="ucm-table">
          <thead>
            <tr>
              <th>微址</th>
              <th>下址</th>
              <th>CI</th>
              <th>CC</th>
              <th>OE/C0</th>
              <th>I8..0</th>
              <th>MRW</th>
              <th>说明</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="u in ucodeList" :key="u.addr" :class="{ current: u.addr === state.yy && state.machMode === 'microprogram', custom: u.addr >= 0x2b }">
              <td class="mono b">{{ hex2(u.addr) }}</td>
              <td class="mono">{{ hex2(u.nadr) }}</td>
              <td class="mono">{{ binN(u.ci, 4) }}</td>
              <td class="mono">{{ u.cc }}</td>
              <td class="mono">{{ u.aluoe }}/{{ u.c0 }}</td>
              <td class="mono">{{ u.i8_6 }}{{ u.i5_3 }}{{ u.i2_0 }}</td>
              <td class="mono">{{ u.mio }}{{ u.req }}{{ u.we }}</td>
              <td class="cmt">{{ u.comment }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Tab 2: Real ABEL-HDL Editor + ispLEVER/ispVM Flow -->
    <div v-else-if="subTab === 'abel'" class="abel-wrap">
      <div class="isp-toolbar">
        <button class="btn primary" @click="handleCompileAbel">⚙️ 1. Compile Logic & 生成 .jed</button>
        <button class="btn ok" @click="handleDownloadJed">⚡ 2. ispVM SCAN & GO 下载</button>
      </div>
      <textarea v-model="abelCode" class="abel-editor" spellcheck="false" />
      <div class="compile-log">
        <div v-for="(line, i) in compileLog" :key="i" :class="{ err: line.startsWith('[ERROR]'), ok: line.includes('PASS') || line.includes('成功') }">
          {{ line }}
        </div>
      </div>
    </div>

    <!-- Tab 3: NCIST Capstone Instruction Extension Presets -->
    <div v-else class="capstone-wrap">
      <p class="cap-intro">
        内置《计算机组成原理》大实验经典扩展指令与 PPT 5.7 范例（<b>ADRM DR, [SR]</b>）。点击「注入并烧录」将自动修改 MAPROM、µCM 控存与 ABEL 源码并下载至虚拟 LC4256V！
      </p>
      <div v-for="p in CAPSTONE_PRESETS" :key="p.id" class="preset-card">
        <div class="preset-head">
          <span class="group-tag">{{ p.group }}</span>
          <b>{{ p.title }}</b>
        </div>
        <div class="preset-steps">
          <div v-for="u in p.microcode" :key="u.addr" class="p-step">
            <code>{{ hex2(u.addr) }}H</code> → {{ u.comment }}
            <span class="p-bits">(I={{ u.i8_6 }}{{ u.i5_3 }}{{ u.i2_0 }} MRW={{ u.mio }}{{ u.req }}{{ u.we }})</span>
          </div>
        </div>
        <div class="preset-actions">
          <button class="btn primary" @click="applyCapstonePreset(p)">⚡ 注入并烧录到 MACH</button>
          <button class="btn ok" @click="loadCapstoneVerifyProgram(p)">▶ 烧录并载入验证程序到终端</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mach-panel {
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.mode-bar {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
}
.m-btn {
  padding: 6px 6px;
  font-size: 11.5px;
  font-weight: 700;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #334155;
  cursor: pointer;
}
.m-btn.active {
  background: #b91c1c;
  border-color: #b91c1c;
  color: #fff;
}

.jed-banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 7px;
  font-size: 11.5px;
  color: #991b1b;
  font-weight: 600;
}
.link-btn {
  border: none;
  background: transparent;
  color: #2563eb;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.sub-tabs {
  display: flex;
  gap: 6px;
  border-bottom: 1px solid #e2e8f0;
  padding-bottom: 6px;
}
.sub-tabs button {
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #fff;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.sub-tabs button.active {
  background: #0f172a;
  border-color: #0f172a;
  color: #fff;
}

.ucm-hint {
  font-size: 12px;
  color: #334155;
  margin-bottom: 6px;
}
.ucm-table-scroll {
  max-height: 450px;
  overflow: auto;
  border: 1px solid #cbd5e1;
  border-radius: 7px;
}
.ucm-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11px;
}
.ucm-table th {
  position: sticky;
  top: 0;
  background: #0f172a;
  color: #f8fafc;
  padding: 5px 4px;
  text-align: left;
}
.ucm-table td {
  padding: 4px;
  border-bottom: 1px solid #e2e8f0;
}
.ucm-table tr.current {
  background: #fef08a;
  font-weight: 700;
}
.ucm-table tr.custom {
  background: #ecfdf5;
}
.mono {
  font-family: monospace;
}
.b {
  font-weight: 700;
  color: #1d4ed8;
}
.cmt {
  color: #334155;
}

.isp-toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 6px;
}
.btn {
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #fff;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.btn.primary {
  background: #2563eb;
  border-color: #2563eb;
  color: #fff;
}
.btn.ok {
  background: #059669;
  border-color: #059669;
  color: #fff;
}

.abel-editor {
  width: 100%;
  height: 310px;
  padding: 10px;
  border-radius: 7px;
  border: 1px solid #334155;
  background: #0b1120;
  color: #e2e8f0;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 11.5px;
  line-height: 1.45;
  resize: vertical;
  box-sizing: border-box;
}
.compile-log {
  margin-top: 6px;
  padding: 8px 10px;
  border-radius: 6px;
  background: #0f172a;
  color: #cbd5e1;
  font-family: monospace;
  font-size: 11px;
  max-height: 110px;
  overflow-y: auto;
}
.compile-log .err { color: #f87171; }
.compile-log .ok { color: #4ade80; font-weight: 700; }

.cap-intro {
  font-size: 12px;
  color: #334155;
  margin: 0 0 8px;
  line-height: 1.5;
}
.capstone-wrap {
  max-height: 480px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.preset-card {
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 9px 10px;
  background: #f8fafc;
}
.preset-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  margin-bottom: 6px;
}
.group-tag {
  padding: 2px 6px;
  border-radius: 4px;
  background: #dbeafe;
  color: #1e40af;
  font-size: 10.5px;
  font-weight: 700;
  white-space: nowrap;
}
.preset-steps {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-bottom: 8px;
  font-size: 11.5px;
  color: #334155;
}
.p-bits {
  color: #64748b;
  font-family: monospace;
  font-size: 10.5px;
}
.preset-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
</style>
