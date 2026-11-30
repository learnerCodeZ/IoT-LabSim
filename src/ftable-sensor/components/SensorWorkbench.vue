<script setup lang="ts">
import { computed, ref } from 'vue'
import { SENSOR_MODULES, SENSOR_SLOTS, type SensorModuleId } from '../core/catalog'
import type { SensorBenchSnapshot, SensorSimulator, TargetColor } from '../core/simulator'

const props = defineProps<{
  bench: SensorBenchSnapshot
  sim: SensorSimulator
}>()

const emit = defineEmits<{
  (e: 'notify', payload: { ok: boolean; message: string }): void
  (e: 'changed'): void
}>()

const drawerTab = ref<'modules' | 'props'>('modules')
const selectedModule = ref<SensorModuleId | null>('envSensor')
const draggingModule = ref<SensorModuleId | null>(null)

const smallSlots = computed(() => SENSOR_SLOTS.filter((s) => s.col === 'left'))
const largeSlots = computed(() => SENSOR_SLOTS.filter((s) => s.col === 'right'))
const moduleList = computed(() => Object.values(SENSOR_MODULES))

const magReadings = computed(() => props.sim.getMagneticReadings())
const effectiveLux = computed(() => props.sim.getEffectiveLux())
const netWeightG = computed(() => props.sim.getNetWeightG())
const colorFreq = computed(() => props.sim.getColorFrequencies())

const installedSmallCount = computed(
  () => smallSlots.value.filter((s) => Boolean(props.bench.slots[s.id])).length,
)

function slotCanAccept(slotId: string, modId: SensorModuleId | null): boolean {
  if (!modId) return false
  const slot = SENSOR_SLOTS.find((s) => s.id === slotId)
  const mod = SENSOR_MODULES[modId]
  return Boolean(slot && mod && slot.size === mod.slotSize)
}

function handleSlotClick(slotId: string): void {
  const existing = props.bench.slots[slotId]
  if (selectedModule.value) {
    const res = props.sim.installModule(selectedModule.value, slotId)
    emit('notify', res)
    emit('changed')
    if (res.ok) selectedModule.value = null
    return
  }
  if (existing) {
    emit('notify', {
      ok: true,
      message: `${slotId} 已装配 #${SENSOR_MODULES[existing].inventoryNo} ${SENSOR_MODULES[existing].name}（点击右侧可调试）`,
    })
  }
}

function handleDrop(slotId: string): void {
  const modId = draggingModule.value
  draggingModule.value = null
  if (!modId) return
  const res = props.sim.installModule(modId, slotId)
  emit('notify', res)
  emit('changed')
}

function detach(slotId: string): void {
  props.sim.detachSlot(slotId)
  emit('notify', { ok: true, message: `已从 ${slotId} 取下模块。` })
  emit('changed')
}

function selectOrPlaceShelfModule(modId: SensorModuleId): void {
  selectedModule.value = selectedModule.value === modId ? null : modId
}

function toggleAdapter(): void {
  const res = props.sim.setAdapterPlugged(!props.bench.adapterPlugged)
  emit('notify', res)
  emit('changed')
}

function togglePower(): void {
  const res = props.sim.setPower(!props.bench.power)
  emit('notify', res)
  emit('changed')
}

function toggleBusMode(): void {
  props.bench.busMode = props.bench.busMode === 'RS485' ? 'RS232' : 'RS485'
  emit('notify', { ok: true, message: `物理总线切换为 ${props.bench.busMode}` })
  emit('changed')
}

function applyShade(target: 'none' | 'envSensor' | 'recogSensor'): void {
  const res = props.sim.setShadeCover(target)
  emit('notify', res)
  emit('changed')
}

function moduleReadout(modId: SensorModuleId): string {
  const lit = props.sim.isPowered(modId)
  if (!lit) return props.bench.power ? '等待槽位上电…' : '未上电 (需#9电源与开关)'
  switch (modId) {
    case 'envSensor':
      return `${props.bench.env.tempC.toFixed(1)}℃ · ${props.bench.env.humiPct.toFixed(0)}% · ${effectiveLux.value} Lux`
    case 'detSensor':
      return `PIR:${props.bench.det.pirTriggered ? '有人' : '无人'} · IR:${props.bench.det.irReflectCm}cm`
    case 'magSensor':
      return `Hall:${magReadings.value.linearMv}mV · G230:${magReadings.value.g230Triggered ? '导通' : '断开'}`
    case 'actuatorRel':
      return `继电器:${props.bench.actuator.relayOn ? '吸合ON' : '释放OFF'} · 蜂鸣:${props.bench.actuator.buzzerOn ? 'ON' : 'OFF'}`
    case 'recogSensor':
      return `R:${colorFreq.value.r} G:${colorFreq.value.g} B:${colorFreq.value.b} kHz`
    case 'weightSensor':
      return `净重:${netWeightG.value.toFixed(1)}g (去皮:${props.bench.weight.tareOffsetG.toFixed(0)}g)`
    case 'mainGateway':
      return `网关在线 · 已挂载 ${installedSmallCount.value} 个小槽位节点 · ${props.bench.busMode}`
    case 'gatewayExt':
      return `ADC/IO/UART/I2C 扩展总线就绪 · 背板供电正常`
  }
}
</script>

<template>
  <div class="bench-column">
    <section class="ftable-chassis" aria-label="1号传感器实验箱底座">
      <header class="chassis-top-bar">
        <div style="min-width: 0;">
          <div class="chassis-brand-title">SeaIOT-FTable-02 · 1号传感器系列底座</div>
          <div class="chassis-brand-sub">
            左侧 6 磁吸小槽位 (传感/执行) ＋ 右侧 2 磁吸大槽位 (主控网关/扩展板)
          </div>
        </div>
        <div class="chassis-controls">
          <button
            type="button"
            class="tiny-toggle"
            :class="{ active: bench.adapterPlugged }"
            title="#9 5V3A电源适配器"
            @click="toggleAdapter"
          >
            {{ bench.adapterPlugged ? '🔌 #9 5V3A 已接' : '🔌 接入 5V3A' }}
          </button>

          <button type="button" class="mode-knob-btn" @click="toggleBusMode">
            <span class="knob-dial" :class="{ manual: bench.busMode === 'RS232' }">
              <i class="knob-pointer"></i>
            </span>
            <span class="knob-text">
              <strong>{{ bench.busMode }}</strong>
              <small>PA8 总线切换</small>
            </span>
          </button>

          <button
            type="button"
            class="power-btn"
            :class="{ on: bench.power }"
            @click="togglePower"
          >
            <span class="power-ring">⏻</span>
            <span>{{ bench.power ? '已上电' : '未通电' }}</span>
          </button>
        </div>
      </header>

      <div class="chassis-rails">
        <span class="rail-chip" :class="{ lit: bench.adapterPlugged }"><i></i>#9 5V3A DC</span>
        <span class="rail-chip" :class="{ lit: bench.power }"><i></i>+5V / +3.3V</span>
        <span class="rail-chip" :class="{ lit: bench.power && sim.isPowered('mainGateway') }">
          <i></i>SL07T 主控网关心跳
        </span>
      </div>

      <div class="slots-stage">
        <!-- 左侧 6 个小槽位 SL01T - SL06T -->
        <div class="slot-zone">
          <div class="zone-caption">
            <span>传感器 / 执行器小槽位 (SL01T–SL06T)</span>
            <small>支持点选或拖拽装配 #1–#6 模块</small>
          </div>
          <div class="small-grid">
            <div
              v-for="slot in smallSlots"
              :key="slot.id"
              class="mag-slot small-slot"
              :class="{
                'can-drop': slotCanAccept(slot.id, selectedModule || draggingModule),
                'wrong-drop': Boolean((selectedModule || draggingModule) && !slotCanAccept(slot.id, selectedModule || draggingModule)),
              }"
              @click="handleSlotClick(slot.id)"
              @dragover.prevent
              @drop.prevent="handleDrop(slot.id)"
            >
              <div class="slot-silk-bar">
                <span class="slot-id">{{ slot.label }}</span>
                <span class="slot-tag">Pogo-12Pin</span>
              </div>

              <div v-if="bench.slots[slot.id]" class="installed-board">
                <div
                  class="sensor-pcb"
                  :class="{ lit: sim.isPowered(bench.slots[slot.id]!) }"
                  :style="{ '--pcb-accent': SENSOR_MODULES[bench.slots[slot.id]!].accent }"
                >
                  <div class="pcb-top">
                    <strong>{{ SENSOR_MODULES[bench.slots[slot.id]!].shortName }}</strong>
                    <span class="pcb-inv">#{{ SENSOR_MODULES[bench.slots[slot.id]!].inventoryNo }}</span>
                  </div>
                  <div class="pcb-readout" :class="{ on: sim.isPowered(bench.slots[slot.id]!) }">
                    {{ moduleReadout(bench.slots[slot.id]!) }}
                  </div>
                  <div class="pcb-props-bar">
                    <span
                      v-if="bench.shadeCoverOn === bench.slots[slot.id]"
                      class="prop-badge shade"
                    >
                      ◼ #10 黑色遮光盖
                    </span>
                    <span
                      v-if="bench.slots[slot.id] === 'magSensor' && bench.magnet.attached"
                      class="prop-badge"
                    >
                      🧲 #11 {{ bench.magnet.polarity }}极 {{ bench.magnet.distanceMm }}mm
                    </span>
                    <button
                      type="button"
                      class="tiny-toggle"
                      style="margin-left: auto;"
                      @click.stop="detach(slot.id)"
                    >
                      × 拆下
                    </button>
                  </div>
                </div>
              </div>
              <div v-else class="empty-slot-hint">
                <span>{{ selectedModule && slotCanAccept(slot.id, selectedModule) ? '点击放入此槽' : slot.note }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 右侧 2 个大槽位 SL07T / SL08T -->
        <div class="slot-zone">
          <div class="zone-caption">
            <span>网关大板专位 (SL07T–SL08T)</span>
            <small>专配 #7 / #8 大板</small>
          </div>
          <div class="large-stack">
            <div
              v-for="slot in largeSlots"
              :key="slot.id"
              class="mag-slot large-slot"
              :class="{
                'can-drop': slotCanAccept(slot.id, selectedModule || draggingModule),
                'wrong-drop': Boolean((selectedModule || draggingModule) && !slotCanAccept(slot.id, selectedModule || draggingModule)),
              }"
              @click="handleSlotClick(slot.id)"
              @dragover.prevent
              @drop.prevent="handleDrop(slot.id)"
            >
              <div class="slot-silk-bar">
                <span class="slot-id">{{ slot.label }}</span>
                <span class="slot-tag">大槽位</span>
              </div>

              <div v-if="bench.slots[slot.id]" class="installed-board">
                <div
                  class="sensor-pcb gateway-pcb"
                  :class="{ lit: sim.isPowered(bench.slots[slot.id]!) }"
                  :style="{ '--pcb-accent': SENSOR_MODULES[bench.slots[slot.id]!].accent }"
                >
                  <div class="pcb-top">
                    <strong>{{ SENSOR_MODULES[bench.slots[slot.id]!].name }}</strong>
                    <span class="pcb-inv">#{{ SENSOR_MODULES[bench.slots[slot.id]!].inventoryNo }}</span>
                  </div>
                  <div style="font-size: 10px; color: #cbd5e1; line-height: 1.4;">
                    {{ SENSOR_MODULES[bench.slots[slot.id]!].chipset }}
                  </div>
                  <div class="pcb-readout" :class="{ on: sim.isPowered(bench.slots[slot.id]!) }">
                    {{ moduleReadout(bench.slots[slot.id]!) }}
                  </div>
                  <div class="board-actions">
                    <button
                      type="button"
                      class="tiny-toggle"
                      @click.stop="detach(slot.id)"
                    >
                      × 拆下大板
                    </button>
                  </div>
                </div>
              </div>
              <div v-else class="empty-slot-hint large-empty">
                <span>{{ selectedModule && slotCanAccept(slot.id, selectedModule) ? '点击放入大槽位' : slot.note }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 底部模块库与物理道具抽屉 -->
    <section class="drawer-panel">
      <div class="drawer-tabs">
        <button
          type="button"
          :class="{ active: drawerTab === 'modules' }"
          @click="drawerTab = 'modules'"
        >
          📦 1号箱硬件目录 (8 块板卡)
        </button>
        <button
          type="button"
          :class="{ active: drawerTab === 'props' }"
          @click="drawerTab = 'props'"
        >
          🧪 物理外设与环境 (#9 / #10 / #11)
        </button>
      </div>

      <div v-if="drawerTab === 'modules'" class="drawer-body">
        <div style="font-size: 11.5px; color: #475569; margin-bottom: 8px;">
          严格对照《传感器系列-设备清单》第 1–8 项；点选板卡后再点击对应大小槽位，或直接拖拽放置：
        </div>
        <div class="module-shelf">
          <button
            v-for="mod in moduleList"
            :key="mod.id"
            type="button"
            class="shelf-chip"
            draggable="true"
            :class="{
              selected: selectedModule === mod.id,
              installed: Boolean(sim.findModuleSlot(mod.id)),
            }"
            @click="selectOrPlaceShelfModule(mod.id)"
            @dragstart="draggingModule = mod.id"
            @dragend="draggingModule = null"
          >
            <span class="chip-dot" :style="{ background: mod.accent }"></span>
            <span class="chip-meta">
              <strong>#{{ mod.inventoryNo }} {{ mod.shortName }}</strong>
              <small>
                {{ sim.findModuleSlot(mod.id) ? `已装@${sim.findModuleSlot(mod.id)}` : mod.slotSize === 'large' ? '大槽位 SL07/08' : '小槽位 SL01–06' }}
              </small>
            </span>
          </button>
        </div>
      </div>

      <div v-else class="drawer-body" style="display: flex; flex-direction: column; gap: 10px;">
        <div class="info-callout">
          道具对应《传感器系列-设备清单》第 <strong>9、10、11</strong> 项：<b>5V3A电源适配器</b>、<b>黑色遮光盖</b>、<b>磁铁</b>。
        </div>

        <div class="form-grid-2">
          <div class="panel-card" style="padding: 9px;">
            <strong style="font-size: 12px;">#10 黑色遮光盖放置</strong>
            <div class="btn-row" style="margin-top: 6px;">
              <button
                type="button"
                class="tiny-toggle"
                :class="{ active: bench.shadeCoverOn === 'none' }"
                @click="applyShade('none')"
              >
                无遮挡
              </button>
              <button
                type="button"
                class="tiny-toggle"
                :class="{ active: bench.shadeCoverOn === 'envSensor' }"
                @click="applyShade('envSensor')"
              >
                盖到环境传感
              </button>
              <button
                type="button"
                class="tiny-toggle"
                :class="{ active: bench.shadeCoverOn === 'recogSensor' }"
                @click="applyShade('recogSensor')"
              >
                盖到识别传感
              </button>
            </div>
            <small style="color: #64748b;">当前环境有效照度：{{ effectiveLux }} Lux</small>
          </div>

          <div class="panel-card" style="padding: 9px;">
            <strong style="font-size: 12px;">#11 磁铁交互道具</strong>
            <div class="btn-row" style="margin-top: 6px;">
              <button
                type="button"
                class="tiny-toggle"
                :class="{ active: bench.magnet.attached }"
                @click="sim.setMagnet({ attached: !bench.magnet.attached }); $emit('changed')"
              >
                {{ bench.magnet.attached ? '🧲 磁铁已靠近' : '🧲 放置磁铁' }}
              </button>
              <button
                type="button"
                class="tiny-toggle"
                :class="{ active: bench.magnet.polarity === 'S' }"
                @click="sim.setMagnet({ polarity: 'S' }); $emit('changed')"
              >
                S 极朝下
              </button>
              <button
                type="button"
                class="tiny-toggle"
                :class="{ active: bench.magnet.polarity === 'N' }"
                @click="sim.setMagnet({ polarity: 'N' }); $emit('changed')"
              >
                N 极朝下
              </button>
            </div>
            <label style="font-size: 11px; margin-top: 4px;">
              距离：{{ bench.magnet.distanceMm }} mm（AH3503: {{ magReadings.linearMv }} mV）
              <input
                type="range"
                min="1"
                max="50"
                :value="bench.magnet.distanceMm"
                @input="sim.setMagnet({ distanceMm: Number(($event.target as HTMLInputElement).value), attached: true }); $emit('changed')"
              />
            </label>
          </div>
        </div>

        <div class="form-grid-3">
          <label class="form-row">
            温度 ({{ bench.env.tempC.toFixed(1) }} ℃)
            <input v-model.number="bench.env.tempC" type="range" min="-10" max="60" step="0.5" @change="$emit('changed')" />
          </label>
          <label class="form-row">
            湿度 ({{ bench.env.humiPct.toFixed(0) }} %)
            <input v-model.number="bench.env.humiPct" type="range" min="10" max="98" step="1" @change="$emit('changed')" />
          </label>
          <label class="form-row">
            MQ 烟雾 ({{ bench.env.smokePpm }} ppm)
            <input v-model.number="bench.env.smokePpm" type="range" min="30" max="1500" step="10" @change="$emit('changed')" />
          </label>
          <label class="form-row">
            环境原始光照 ({{ bench.env.rawLux }} Lux)
            <input v-model.number="bench.env.rawLux" type="range" min="10" max="2000" step="10" @change="$emit('changed')" />
          </label>
          <label class="form-row">
            红外反射距离 ({{ bench.det.irReflectCm }} cm)
            <input v-model.number="bench.det.irReflectCm" type="range" min="1" max="50" step="1" @change="$emit('changed')" />
          </label>
          <label class="form-row">
            称重物理总载 ({{ bench.weight.grossG }} g)
            <input v-model.number="bench.weight.grossG" type="range" min="0" max="2500" step="10" @change="$emit('changed')" />
          </label>
        </div>

        <div class="btn-row" style="align-items: center;">
          <label style="font-size: 11.5px; display: inline-flex; gap: 5px; align-items: center;">
            <input v-model="bench.det.pirTriggered" type="checkbox" @change="$emit('changed')" />
            PIR 人体侵入触发
          </label>
          <span style="font-size: 11.5px; color: #475569;">识别目标色卡：</span>
          <button
            v-for="c in (['red', 'green', 'blue', 'white', 'black'] as TargetColor[])"
            :key="c"
            type="button"
            class="tiny-toggle"
            :class="{ active: bench.recog.targetColor === c }"
            @click="bench.recog.targetColor = c; $emit('changed')"
          >
            {{ { red: '红', green: '绿', blue: '蓝', white: '白', black: '黑' }[c] }}
          </button>
        </div>
      </div>
    </section>
  </div>
</template>
