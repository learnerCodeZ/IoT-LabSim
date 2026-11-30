<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  WIRELESS_MODULES,
  WIRELESS_SLOTS,
  type DebuggerType,
  type WirelessChapterId,
  type WirelessModuleId,
} from '../core/catalog'
import type { WirelessBenchSnapshot, WirelessSimulator } from '../core/simulator'

const props = defineProps<{
  sim: WirelessSimulator
  state: WirelessBenchSnapshot
  activeChapter: WirelessChapterId
  nowTick: number
}>()

const emit = defineEmits<{
  (e: 'open-flasher', moduleId: WirelessModuleId): void
  (e: 'notify', level: 'ok' | 'warn' | 'error' | 'info', msg: string): void
}>()

const selectedModule = ref<WirelessModuleId | null>(null)
const drawerTab = ref<'modules' | 'props'>('modules')

const leftSlots = computed(() => WIRELESS_SLOTS.filter((s) => s.col === 'left'))
const rightSlots = computed(() => WIRELESS_SLOTS.filter((s) => s.col === 'right'))

const allModuleIds = Object.keys(WIRELESS_MODULES) as WirelessModuleId[]

function isInstalled(id: WirelessModuleId): string | null {
  return props.sim.findModuleSlot(id)
}

function isTxActive(id: WirelessModuleId): boolean {
  return props.nowTick - props.state.modules[id].lastTxRxAt < 750
}

function isLit(id: WirelessModuleId): boolean {
  return props.sim.isModulePowered(id) && props.state.modules[id].flashed
}

function antennaReady(id: WirelessModuleId): boolean {
  const t = WIRELESS_MODULES[id].antennaType
  if (t === 'none') return true
  return props.state.antennas[t]
}

function simReady(id: WirelessModuleId): boolean {
  if (id === 'nbiot') return props.state.simCards.nbiot
  if (id === 'lte4g') return props.state.simCards.lte4g
  return true
}

function handleDragStart(ev: DragEvent, id: WirelessModuleId) {
  if (props.state.power) {
    ev.preventDefault()
    emit('notify', 'warn', '带电禁止插拔模块！请先关闭底座电源开关。')
    return
  }
  selectedModule.value = id
  ev.dataTransfer?.setData('text/plain', id)
}

function handleDrop(ev: DragEvent, slotId: string) {
  const id = (ev.dataTransfer?.getData('text/plain') || selectedModule.value) as WirelessModuleId | null
  if (!id || !(id in WIRELESS_MODULES)) return
  const res = props.sim.installModule(id, slotId)
  emit('notify', res.ok ? 'ok' : 'warn', res.message)
  if (res.ok) selectedModule.value = null
}

function handleSlotClick(slotId: string) {
  if (!selectedModule.value) return
  const res = props.sim.installModule(selectedModule.value, slotId)
  emit('notify', res.ok ? 'ok' : 'warn', res.message)
  if (res.ok) selectedModule.value = null
}

function handleDetach(slotId: string) {
  const res = props.sim.detachSlot(slotId)
  emit('notify', res.ok ? 'info' : 'warn', res.message)
}

function switchDebuggerTool(tool: DebuggerType) {
  props.state.debuggerTool = tool
  if (props.state.debuggerSlot) {
    const mod = props.state.slots[props.state.debuggerSlot]
    if (mod && WIRELESS_MODULES[mod].debuggerType !== tool) {
      props.state.debuggerSlot = null
    }
  }
}

function toggleDebugger(slotId: string) {
  const next = props.state.debuggerSlot === slotId ? null : slotId
  const res = props.sim.attachDebugger(next)
  emit('notify', res.ok ? 'ok' : 'warn', res.message)
}

function pressKey(id: WirelessModuleId, keyNum: 1 | 2 | 3) {
  const res = props.sim.pressBoardKey(id, keyNum)
  emit('notify', res.ok ? 'info' : 'warn', res.message)
}

function slotAcceptsSelected(size: 'small' | 'large'): boolean {
  if (!selectedModule.value) return false
  return WIRELESS_MODULES[selectedModule.value].slotSize === size
}
</script>

<template>
  <section class="bench-column">
    <!-- F-Table 硬件底座本体 -->
    <div class="ftable-chassis" :class="{ powered: state.power }">
      <div class="chassis-top-bar">
        <div class="chassis-brand">
          <div class="chassis-brand-title">SeaIOT-FTable-02 · 2号无线通信实验箱</div>
          <div class="chassis-brand-sub">无锡泛太科技 · WiFi / BLE / ZigBee / LoRa / NB-IoT / 4G</div>
        </div>

        <div class="chassis-rails">
          <span class="rail-chip" :class="{ lit: state.power }"><i></i>3.3V</span>
          <span class="rail-chip" :class="{ lit: state.power }"><i></i>5V</span>
          <span class="rail-chip" :class="{ lit: state.power }"><i></i>12V</span>
        </div>

        <div class="chassis-controls">
          <button
            type="button"
            class="mode-knob-btn"
            @click="sim.setBusMode(state.busMode === 'RS485' ? 'RS232' : 'RS485')"
          >
            <span class="knob-dial" :class="{ manual: state.busMode === 'RS232' }">
              <i class="knob-pointer"></i>
            </span>
            <span class="knob-text">
              <strong>{{ state.busMode }}</strong>
              <small>{{ state.busMode === 'RS485' ? '自动 AUTO' : '手动 MANUAL' }}</small>
            </span>
          </button>

          <button
            type="button"
            class="power-btn"
            :class="{ on: state.power }"
            :aria-pressed="state.power"
            @click="emit('notify', 'info', sim.setPower(!state.power).message)"
          >
            <span class="power-ring">⏻</span>
            <span class="power-label">{{ state.power ? '已上电' : '已断电' }}</span>
          </button>
        </div>
      </div>

      <!-- 8 槽位区 -->
      <div class="slots-stage">
        <div class="slot-zone small-zone">
          <div class="zone-caption">
            <span>小模块磁吸槽位区 (SL01T – SL06T)</span>
            <small>无线通信全系列板卡、CC2530 传感器与步进电机均装配于此</small>
          </div>
          <div class="small-grid">
            <div
              v-for="slot in leftSlots"
              :key="slot.id"
              class="mag-slot small-slot"
              :class="{
                occupied: Boolean(state.slots[slot.id]),
                'can-drop': slotAcceptsSelected('small') && !state.power,
                'wrong-drop': selectedModule && !slotAcceptsSelected('small') && !state.power,
                'jlink-linked': state.debuggerSlot === slot.id,
              }"
              @dragover.prevent
              @drop.prevent="handleDrop($event, slot.id)"
              @click="handleSlotClick(slot.id)"
            >
              <div class="slot-silk-bar">
                <span class="slot-id">{{ slot.id }}</span>
                <span class="pogo-badge">10P顶针</span>
              </div>
              <i class="mag-post tl"></i><i class="mag-post tr"></i>
              <i class="mag-post bl"></i><i class="mag-post br"></i>

              <template v-if="state.slots[slot.id]">
                <div
                  class="installed-board small-board"
                  :style="{ '--pcb-accent': WIRELESS_MODULES[state.slots[slot.id]!].accent }"
                >
                  <div class="wireless-pcb-card" :class="{ lit: isLit(state.slots[slot.id]!) }">
                    <div class="pcb-head">
                      <span class="pcb-title">{{ WIRELESS_MODULES[state.slots[slot.id]!].shortName }}</span>
                      <span class="pcb-role">{{ WIRELESS_MODULES[state.slots[slot.id]!].roleLabel }}</span>
                    </div>

                    <!-- 步进电机旋转表盘 or 0.96" OLED 显示屏 -->
                    <div v-if="state.slots[slot.id] === 'stepperMotor'" class="stepper-rotor-wrap" style="justify-content:center;padding:4px 0;">
                      <svg viewBox="0 0 60 60" style="width:46px;height:46px;">
                        <circle cx="30" cy="30" r="24" fill="#1e293b" stroke="#f59e0b" stroke-width="2" />
                        <g :transform="`rotate(${state.stepperAngleDeg} 30 30)`">
                          <line x1="30" y1="30" x2="30" y2="9" stroke="#38bdf8" stroke-width="4" stroke-linecap="round" />
                          <circle cx="30" cy="30" r="5" fill="#f59e0b" />
                        </g>
                      </svg>
                      <div style="font-size:10px;color:#cbd5e1;">
                        <div>{{ state.stepperAngleDeg }}° ({{ state.stepperLastDir }})</div>
                        <small style="color:#94a3b8;">00:00:02:0B</small>
                      </div>
                    </div>
                    <div v-else class="oled-screen" :class="{ on: isLit(state.slots[slot.id]!) }">
                      <div
                        v-for="(line, idx) in state.modules[state.slots[slot.id]!].oledLines"
                        :key="idx"
                        class="oled-line"
                      >
                        {{ line }}
                      </div>
                    </div>

                    <!-- 天线 / SIM / LED / 按键交互行 -->
                    <div class="pcb-io-row">
                      <div class="pcb-led-group">
                        <span class="mini-led" :class="{ on: isLit(state.slots[slot.id]!) }"><i></i>PWR</span>
                        <span class="mini-led amber" :class="{ on: isTxActive(state.slots[slot.id]!) }"><i></i>RF</span>
                        <span
                          v-if="state.slots[slot.id] === 'wifiII' || state.slots[slot.id] === 'loraII'"
                          class="mini-led red"
                          :class="{ on: state.modules[state.slots[slot.id]!].leds.d6 }"
                        ><i></i>D6</span>
                        <span
                          v-if="state.slots[slot.id] === 'loraII'"
                          class="mini-led red"
                          :class="{ on: state.modules[state.slots[slot.id]!].leds.d7 }"
                        ><i></i>D7</span>
                        <span
                          v-if="state.slots[slot.id] === 'bleI' || state.slots[slot.id] === 'cc2530SensorII'"
                          class="mini-led red"
                          :class="{ on: state.modules[state.slots[slot.id]!].leds.led1 }"
                        ><i></i>LED1</span>
                        <span
                          v-if="state.slots[slot.id] === 'cc2530SensorII'"
                          class="mini-led amber"
                          :class="{ on: state.modules[state.slots[slot.id]!].leds.buzzer }"
                        ><i></i>BEEP</span>
                      </div>

                      <div class="pcb-led-group">
                        <span
                          v-if="WIRELESS_MODULES[state.slots[slot.id]!].antennaType !== 'none'"
                          class="hw-tag"
                          :class="antennaReady(state.slots[slot.id]!) ? 'ok' : 'miss'"
                        >
                          {{ antennaReady(state.slots[slot.id]!) ? '📡天线' : '⚠缺天线' }}
                        </span>
                        <span
                          v-if="WIRELESS_MODULES[state.slots[slot.id]!].needsSim"
                          class="hw-tag"
                          :class="simReady(state.slots[slot.id]!) ? 'ok' : 'miss'"
                        >
                          {{ simReady(state.slots[slot.id]!) ? 'SIM' : '⚠缺卡' }}
                        </span>
                      </div>
                    </div>

                    <!-- 板载可点击硬件按键 (BLE KEY1/2/3, LoRa II KEY1/2) -->
                    <div
                      v-if="state.slots[slot.id] === 'bleI' || state.slots[slot.id] === 'bleII' || state.slots[slot.id] === 'loraII'"
                      class="pcb-key-row"
                    >
                      <button type="button" class="pcb-key-btn" @click.stop="pressKey(state.slots[slot.id]!, 1)">KEY1</button>
                      <button type="button" class="pcb-key-btn" @click.stop="pressKey(state.slots[slot.id]!, 2)">KEY2</button>
                      <button
                        v-if="state.slots[slot.id] !== 'loraII'"
                        type="button"
                        class="pcb-key-btn"
                        @click.stop="pressKey(state.slots[slot.id]!, 3)"
                      >KEY3</button>
                    </div>
                  </div>

                  <div class="board-actions">
                    <button
                      type="button"
                      class="mini-btn"
                      :class="{ active: state.debuggerSlot === slot.id }"
                      :title="`使用当前仿真器 (${state.debuggerTool}) 连接此模块`"
                      @click.stop="toggleDebugger(slot.id)"
                    >
                      {{ state.debuggerSlot === slot.id ? '● 已接仿真器' : WIRELESS_MODULES[state.slots[slot.id]!].debuggerType === 'CC-Debugger 10P' ? 'CC-Dbg' : 'J-Link' }}
                    </button>
                    <button type="button" class="mini-btn" @click.stop="emit('open-flasher', state.slots[slot.id]!)">
                      源码
                    </button>
                    <button type="button" class="mini-btn danger" :disabled="state.power" @click.stop="handleDetach(slot.id)">
                      拆下
                    </button>
                  </div>
                </div>
              </template>
              <div v-else class="slot-empty">
                <span v-if="selectedModule && slotAcceptsSelected('small')" class="drop-cta">点击放入 {{ slot.id }}</span>
                <span v-else>{{ slot.note }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 右侧 2 个大槽位（保留） -->
        <div class="slot-zone large-zone">
          <div class="zone-caption">
            <span>大槽位区 (SL07T – SL08T)</span>
            <small>2号无线箱全系为小板</small>
          </div>
          <div class="large-grid">
            <div v-for="slot in rightSlots" :key="slot.id" class="mag-slot large-slot">
              <div class="slot-silk-bar">
                <span class="slot-id">{{ slot.id }}</span>
                <span class="pogo-badge">预留大槽</span>
              </div>
              <i class="mag-post tl"></i><i class="mag-post tr"></i>
              <i class="mag-post bl"></i><i class="mag-post br"></i>
              <div class="slot-empty"><span>{{ slot.note }}</span></div>
            </div>
          </div>
        </div>
      </div>

      <!-- 仿真器切换条：J-Link (STM32) vs CC-Debugger (CC2530/CC2541) -->
      <div class="dbg-switcher">
        <strong>仿真器选择：</strong>
        <button
          type="button"
          class="dbg-pill"
          :class="{ active: state.debuggerTool === 'J-Link 20P' }"
          @click="switchDebuggerTool('J-Link 20P')"
        >
          J-Link 20P (STM32: WiFi/LoRa/NB/4G)
        </button>
        <button
          type="button"
          class="dbg-pill"
          :class="{ active: state.debuggerTool === 'CC-Debugger 10P' }"
          @click="switchDebuggerTool('CC-Debugger 10P')"
        >
          CC-Debugger 10P (TI: BLE/ZigBee)
        </button>
      </div>
    </div>

    <!-- 下方双标签抽屉：12 块无线模块库 & 天线/SIM卡/环境仿真道具 -->
    <div class="drawer-panel">
      <div class="drawer-tabs">
        <button type="button" :class="{ active: drawerTab === 'modules' }" @click="drawerTab = 'modules'">
          2号箱模块库 (12)
        </button>
        <button type="button" :class="{ active: drawerTab === 'props' }" @click="drawerTab = 'props'">
          天线 / 物联网卡 / 传感器环境
        </button>
      </div>

      <div v-if="drawerTab === 'modules'" class="drawer-body">
        <p class="drawer-hint">
          {{ state.power ? '⚠ 当前带电：请先关闭电源开关再插拔模块。' : '点击或拖拽模块到 SL01T~SL06T 槽位装配（或点右上角【一键装配本实验】）。' }}
        </p>
        <div class="module-shelf">
          <button
            v-for="id in allModuleIds"
            :key="id"
            type="button"
            class="shelf-chip"
            :class="{
              selected: selectedModule === id,
              installed: Boolean(isInstalled(id)),
              recommended: WIRELESS_MODULES[id].chapter === activeChapter,
            }"
            :draggable="!state.power"
            @dragstart="handleDragStart($event, id)"
            @click="selectedModule = selectedModule === id ? null : id"
          >
            <span class="chip-dot" :style="{ background: WIRELESS_MODULES[id].accent }"></span>
            <span class="chip-meta">
              <strong>{{ WIRELESS_MODULES[id].shortName }}</strong>
              <small>{{ isInstalled(id) ? `已装 ${isInstalled(id)}` : WIRELESS_MODULES[id].roleLabel }}</small>
            </span>
          </button>
        </div>
      </div>

      <div v-else class="drawer-body">
        <div class="prop-toggle-grid">
          <button
            type="button"
            class="prop-toggle-btn"
            :class="state.antennas['2.4g'] ? 'active' : 'off'"
            @click="emit('notify', 'info', sim.setAntenna('2.4g', !state.antennas['2.4g']).message)"
          >
            📡 2.4G 胶棒天线 (CC2530)：{{ state.antennas['2.4g'] ? '已旋紧' : '未接入' }}
          </button>
          <button
            type="button"
            class="prop-toggle-btn"
            :class="state.antennas['433m'] ? 'active' : 'off'"
            @click="emit('notify', 'info', sim.setAntenna('433m', !state.antennas['433m']).message)"
          >
            📡 433M 胶棒天线 (LoRa)：{{ state.antennas['433m'] ? '已旋紧' : '未接入' }}
          </button>
          <button
            type="button"
            class="prop-toggle-btn"
            :class="state.antennas.gsm ? 'active' : 'off'"
            @click="emit('notify', 'info', sim.setAntenna('gsm', !state.antennas.gsm).message)"
          >
            📡 GSM 胶棒天线 (NB/4G)：{{ state.antennas.gsm ? '已旋紧' : '未接入' }}
          </button>
          <button
            type="button"
            class="prop-toggle-btn"
            :class="state.simCards.nbiot ? 'active' : 'off'"
            @click="emit('notify', 'info', sim.setSimCard('nbiot', !state.simCards.nbiot).message)"
          >
            💳 NB-IoT 物联网卡：{{ state.simCards.nbiot ? '已插卡' : '未插卡' }}
          </button>
          <button
            type="button"
            class="prop-toggle-btn"
            :class="state.simCards.lte4g ? 'active' : 'off'"
            @click="emit('notify', 'info', sim.setSimCard('lte4g', !state.simCards.lte4g).message)"
          >
            💳 4G USIM 卡：{{ state.simCards.lte4g ? '已插卡' : '未插卡' }}
          </button>
        </div>

        <div class="env-grid">
          <div class="env-card">
            <span>环境温度 (0x04 0x01)</span>
            <strong>{{ state.env.tempC.toFixed(1) }} ℃</strong>
            <input
              type="range"
              min="5"
              max="45"
              step="0.5"
              :value="state.env.tempC"
              @input="sim.setEnv({ tempC: Number(($event.target as HTMLInputElement).value) })"
            />
          </div>
          <div class="env-card">
            <span>环境湿度 (0x04 0x1B)</span>
            <strong>{{ state.env.humiPct.toFixed(1) }} %RH</strong>
            <input
              type="range"
              min="15"
              max="95"
              step="0.5"
              :value="state.env.humiPct"
              @input="sim.setEnv({ humiPct: Number(($event.target as HTMLInputElement).value) })"
            />
          </div>
          <div class="env-card">
            <span>光照强度 (0x04 0x47)</span>
            <strong>{{ state.env.lightLux }} Lux</strong>
            <input
              type="range"
              min="10"
              max="2000"
              step="10"
              :value="state.env.lightLux"
              @input="sim.setEnv({ lightLux: Number(($event.target as HTMLInputElement).value) })"
            />
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
