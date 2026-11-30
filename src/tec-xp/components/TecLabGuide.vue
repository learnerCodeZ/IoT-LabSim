<script setup lang="ts">
import { computed } from 'vue'
import type { TecExperimentDef } from '../core/experiments'
import type { TecXpSimulator } from '../core/tecSimulator'
import { hex4 } from '../core/types'

const props = defineProps<{
  sim: TecXpSimulator
  experiment: TecExperimentDef
}>()

const emit = defineEmits<{
  (e: 'notify', level: 'ok' | 'warn' | 'error' | 'info', text: string): void
}>()

const state = computed(() => props.sim.state)

const checkResults = computed(() => {
  void state.value.wires.length
  void state.value.tickCount
  void state.value.mainPower
  void state.value.sw1Mach
  void state.value.sw2Am2910
  void state.value.sw3Alu
  void state.value.sw4Fpga
  void state.value.stepMode
  void state.value.handisMode
  void state.value.linkMode
  void state.value.machMode
  void state.value.conflicts.length
  return props.experiment.checks.map((c) => ({
    ...c,
    passed: c.check(props.sim),
  }))
})

const passedCount = computed(() => checkResults.value.filter((c) => c.passed).length)

// Lab 1 Quick ALU Preset Rows (exact Table from Manual Page 10!)
const exp1Rows = [
  { label: 'D1(0305H)+0 → R0', a: 0, b: 0, i9: 0b011000111, oe: 1, c0: 0, db: 0x0305, needG: true },
  { label: 'D2(0300H)+0 → R1', a: 0, b: 1, i9: 0b011000111, oe: 1, c0: 0, db: 0x0300, needG: true },
  { label: 'R0 + R1 → R0', a: 1, b: 0, i9: 0b011000001, oe: 0, c0: 0, db: 0, needG: false },
  { label: 'R0 - R1 → R0', a: 1, b: 0, i9: 0b011001001, oe: 0, c0: 1, db: 0, needG: false },
  { label: 'R1 - R0 → R1', a: 0, b: 1, i9: 0b011001001, oe: 0, c0: 1, db: 0, needG: false },
  { label: 'R0 ∨ R1 → R1', a: 0, b: 1, i9: 0b011011001, oe: 0, c0: 0, db: 0, needG: false },
  { label: 'R0 ∧ R1 → R0', a: 1, b: 0, i9: 0b011100001, oe: 0, c0: 0, db: 0, needG: false },
  { label: 'R0 ⊕ R1 → R0', a: 1, b: 0, i9: 0b011110001, oe: 0, c0: 0, db: 0, needG: false },
  { label: '2 * R0 → R0 (左移)', a: 0, b: 0, i9: 0b111000011, oe: 0, c0: 0, db: 0, needG: false },
  { label: 'R0 / 2 → R0 (右移)', a: 0, b: 0, i9: 0b101000011, oe: 0, c0: 0, db: 0, needG: false },
]

function applyExp1Row(row: (typeof exp1Rows)[number]) {
  // Automatically toggle /G1 & /G0 grounding so user sees real tri-state mutual exclusion!
  const g1Wire = state.value.wires.find((w) => w.kind === 'single' && (w.fromPin === 'G1' || w.toPin === 'G1'))
  const g0Wire = state.value.wires.find((w) => w.kind === 'single' && (w.fromPin === 'G0' || w.toPin === 'G0'))
  if (row.needG) {
    if (!g1Wire) props.sim.addSingleWire('G1', 'GND_LUG', '#a855f7', '/G1→GND')
    if (!g0Wire) props.sim.addSingleWire('G0', 'GND_LUG', '#a855f7', '/G0→GND')
    props.sim.setDataSwitchGroup(1, (row.db >> 8) & 0xff)
    props.sim.setDataSwitchGroup(0, row.db & 0xff)
  } else {
    if (g1Wire) props.sim.removeWire(g1Wire.id)
    if (g0Wire) props.sim.removeWire(g0Wire.id)
  }
  props.sim.setDataSwitchGroup(5, ((row.a & 0xf) << 4) | (row.b & 0xf))
  props.sim.setDataSwitchGroup(4, (row.i9 >> 1) & 0xff)
  props.sim.setDataSwitchGroup(3, ((row.i9 & 1) << 7) | (row.oe << 6) | (row.c0 << 3))
  props.sim.evaluateCombinational()
  emit('notify', 'info', `已拨好开关：${row.label}（压 START 前 ALU F=${hex4(props.sim.alu.lastComb.f)}H，请点击面板 START 锁存！）`)
}
</script>

<template>
  <div class="guide-panel">
    <div class="exp-hero">
      <div class="exp-top">
        <span class="exp-code">{{ experiment.code }}</span>
        <span class="exp-cat">{{ experiment.category }}</span>
      </div>
      <h3>{{ experiment.title }}</h3>
      <p>{{ experiment.summary }}</p>
      <div class="sw-target">⚙️ 开关配置：{{ experiment.switchTarget }}</div>
    </div>

    <!-- Live Electrical Netlist Verification Checklist -->
    <div class="card">
      <div class="card-title">
        <span>✅ 实时硬件连线 & 状态自动核验</span>
        <span class="score">{{ passedCount }} / {{ checkResults.length }}</span>
      </div>
      <div class="check-list">
        <div v-for="c in checkResults" :key="c.id" :class="['check-item', { ok: c.passed }]">
          <span class="chk-icon">{{ c.passed ? '✔' : '○' }}</span>
          <span>{{ c.label }}</span>
        </div>
      </div>
    </div>

    <!-- Lab 1 Interactive Helper Table (Manual P.10) -->
    <div v-if="experiment.id === 'exp1'" class="card">
      <div class="card-title">🧮 实验 1 脱机运算器拨数快捷验证表（指导书 P.10）</div>
      <div class="alu-rows">
        <button v-for="r in exp1Rows" :key="r.label" class="alu-row-btn" @click="applyExp1Row(r)">
          <b>{{ r.label }}</b>
          <span>OE={{ r.oe }} · {{ r.needG ? '开关送数 G=0' : 'ALU输出 G=1' }}</span>
        </button>
      </div>
    </div>

    <!-- Wiring & Operation Steps -->
    <div class="card">
      <div class="card-title">🔌 接线与操作步骤（摘自实验指导书）</div>
      <ol class="step-ol">
        <li v-for="(s, idx) in experiment.wiringGuide" :key="idx">{{ s }}</li>
      </ol>
    </div>

    <!-- Objectives -->
    <div class="card">
      <div class="card-title">🎯 实验目的</div>
      <ul class="step-ul">
        <li v-for="(o, idx) in experiment.objectives" :key="idx">{{ o }}</li>
      </ul>
    </div>

    <!-- Hardware Event Log -->
    <div class="card">
      <div class="card-title">📝 硬件操作日志</div>
      <div class="log-box">
        <div v-for="l in state.logs.slice(0, 28)" :key="l.id" :class="['log-item', l.level]">
          <span class="lt">{{ l.time }}</span>
          <span class="ls">[{{ l.source }}]</span>
          <span>{{ l.text }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.guide-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.exp-hero {
  background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
  color: #f8fafc;
  padding: 12px;
  border-radius: 9px;
}
.exp-top {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.exp-code {
  padding: 2px 7px;
  border-radius: 4px;
  background: #2563eb;
  font-size: 11px;
  font-weight: 700;
}
.exp-cat {
  font-size: 11px;
  color: #93c5fd;
}
.exp-hero h3 {
  margin: 0 0 5px;
  font-size: 14.5px;
}
.exp-hero p {
  margin: 0 0 7px;
  font-size: 12px;
  color: #cbd5e1;
  line-height: 1.5;
}
.sw-target {
  font-size: 11.5px;
  color: #fde047;
  font-family: monospace;
  background: rgba(15, 23, 42, 0.55);
  padding: 4px 8px;
  border-radius: 5px;
}

.card {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 9px 11px;
}
.card-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12.5px;
  font-weight: 700;
  color: #0f172a;
  margin-bottom: 7px;
}
.score {
  padding: 1px 8px;
  border-radius: 999px;
  background: #dbeafe;
  color: #1d4ed8;
  font-family: monospace;
  font-size: 11.5px;
}

.check-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.check-item {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  font-size: 12px;
  color: #475569;
  padding: 5px 8px;
  border-radius: 6px;
  background: #fff;
  border: 1px solid #e2e8f0;
}
.check-item.ok {
  background: #ecfdf5;
  border-color: #86efac;
  color: #166534;
  font-weight: 600;
}
.chk-icon {
  font-weight: 800;
}

.alu-rows {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}
.alu-row-btn {
  text-align: left;
  padding: 5px 7px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #fff;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.alu-row-btn:hover {
  border-color: #2563eb;
  background: #eff6ff;
}
.alu-row-btn b {
  font-size: 11.5px;
  color: #0f172a;
}
.alu-row-btn span {
  font-size: 10.5px;
  color: #64748b;
  font-family: monospace;
}

.step-ol,
.step-ul {
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  color: #334155;
  line-height: 1.6;
}
.step-ol li,
.step-ul li {
  margin-bottom: 4px;
}

.log-box {
  max-height: 160px;
  overflow-y: auto;
  background: #0f172a;
  color: #cbd5e1;
  border-radius: 6px;
  padding: 6px 8px;
  font-family: monospace;
  font-size: 11px;
  line-height: 1.5;
}
.log-item {
  display: flex;
  gap: 5px;
}
.log-item.ok { color: #4ade80; }
.log-item.warn { color: #fbbf24; }
.log-item.error { color: #f87171; font-weight: 700; }
.lt { color: #64748b; }
.ls { color: #38bdf8; }
</style>
