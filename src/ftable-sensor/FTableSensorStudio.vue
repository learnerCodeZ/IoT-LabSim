<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import SensorWorkbench from './components/SensorWorkbench.vue'
import {
  SENSOR_CATEGORIES,
  SENSOR_EXPERIMENTS,
  getSensorExperimentById,
  type SensorCategoryId,
} from './core/catalog'
import {
  clearSavedSensorWorkspace,
  createDefaultSensorUiState,
  loadSavedSensorWorkspace,
  saveSensorWorkspace,
} from './core/persistence'
import { SensorSimulator, type TargetColor } from './core/simulator'
import { parseFrame } from '../ftable-rfid/core/protocol'
import { highlightSourceLines } from '../ftable-rfid/core/cHighlighter'
import './sensor.css'

interface RealSourceFile {
  id: string
  role: string
  lineCount: number
  content: string
}

interface RealSourceBundle {
  projectName: string
  mcu: string
  archNote: string
  files: RealSourceFile[]
}

const saved = loadSavedSensorWorkspace()
const sim = reactive(new SensorSimulator(saved?.bench)) as SensorSimulator
const bench = sim.state

const ui = reactive(saved?.ui ?? createDefaultSensorUiState())
const feedback = ref<{ ok: boolean; message: string } | null>({
  ok: true,
  message: '1号传感器系列实验箱就绪：可点击【⚡ 一键装配本实验】或点击底座槽位手动插拔。',
})

const sourceBundle = ref<RealSourceBundle | null>(null)
const sourceLoading = ref(false)
const sourceError = ref('')
const activeSourceFileId = ref('User/Command.h')

const activeExp = computed(() => getSensorExperimentById(ui.activeExpId))
const effectiveLux = computed(() => sim.getEffectiveLux())
const magReadings = computed(() => sim.getMagneticReadings())
const netWeightG = computed(() => sim.getNetWeightG())
const colorFreq = computed(() => sim.getColorFrequencies())

const currentSourceLines = computed(() => {
  const f = sourceBundle.value?.files.find((x) => x.id === activeSourceFileId.value) ?? sourceBundle.value?.files[0]
  return f ? highlightSourceLines(f.content) : []
})

function persist(): void {
  saveSensorWorkspace(bench, {
    activeCategory: ui.activeCategory,
    activeExpId: ui.activeExpId,
    rightTab: ui.rightTab,
  })
}

function handleNotify(payload: { ok: boolean; message: string }): void {
  feedback.value = payload
}

function selectCategory(cat: SensorCategoryId): void {
  ui.activeCategory = cat
  const match = SENSOR_EXPERIMENTS.find((e) => e.category === cat)
  if (match) ui.activeExpId = match.id
  persist()
}

function onSelectExp(): void {
  ui.activeCategory = activeExp.value.category
  persist()
}

function handleQuickExp(): void {
  const res = sim.quickSetupExperiment(ui.activeExpId)
  handleNotify(res)
  persist()
}

function handleQuickAll(): void {
  const res = sim.quickSetupAll()
  handleNotify(res)
  persist()
}

function handleReset(): void {
  sim.resetToFactory()
  clearSavedSensorWorkspace()
  Object.assign(ui, createDefaultSensorUiState())
  handleNotify({ ok: true, message: '1号传感器实验台已恢复出厂空载状态。' })
}

function handlePoll(cat?: SensorCategoryId): void {
  const res = sim.pollGatewayCategory(cat)
  handleNotify(res)
  persist()
}

function simulateSmokeLinkage(): void {
  bench.env.smokePpm = 720
  bench.actuator.autoRuleEnabled = true
  const res = sim.pollGatewayCategory()
  handleNotify(res)
  persist()
}

function colorHex(c: TargetColor): string {
  return {
    red: '#ef4444',
    green: '#22c55e',
    blue: '#3b82f6',
    white: '#f8fafc',
    black: '#0f172a',
  }[c]
}

async function ensureSourceLoaded(): Promise<void> {
  if (sourceBundle.value || sourceLoading.value) return
  sourceLoading.value = true
  sourceError.value = ''
  try {
    const resp = await fetch(`${import.meta.env.BASE_URL}real-sources/stepperMotor.json`)
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
    sourceBundle.value = (await resp.json()) as RealSourceBundle
    if (sourceBundle.value.files.length > 0) {
      activeSourceFileId.value = sourceBundle.value.files[0].id
    }
  } catch (err) {
    sourceError.value = `源码索引加载失败：${err instanceof Error ? err.message : String(err)}`
  } finally {
    sourceLoading.value = false
  }
}

watch(
  () => ui.rightTab,
  (tab) => {
    if (tab === 'source') void ensureSourceLoaded()
    persist()
  },
  { immediate: true },
)
</script>

<template>
  <div class="ftable-rfid-root ftable-sensor-root">
    <div class="app-shell">
      <nav class="top-nav">
        <div class="brand-block">
          <span class="brand-mark">S1</span>
          <div>
            <strong>SeaIOT-FTable-02 · 1号传感器系列实验箱</strong>
            <small>环境 · 探测 · 磁类 · 电磁执行器 · 识别 · 称重 ｜ 主控网关 + 扩展板</small>
          </div>
        </div>
        <div class="chapter-pills">
          <button
            v-for="cat in SENSOR_CATEGORIES"
            :key="cat.id"
            type="button"
            class="ch-pill"
            :class="{ active: ui.activeCategory === cat.id }"
            @click="selectCategory(cat.id)"
          >
            {{ cat.shortTitle }}
          </button>
        </div>
      </nav>

      <div class="exp-bar">
        <label class="exp-picker">
          <span>实验项目</span>
          <select v-model="ui.activeExpId" @change="onSelectExp">
            <option v-for="exp in SENSOR_EXPERIMENTS" :key="exp.id" :value="exp.id">
              [{{ exp.code }}] {{ exp.title }}
            </option>
          </select>
        </label>
        <div class="exp-actions">
          <button type="button" class="btn-primary" @click="handleQuickExp">
            ⚡ 一键装配本实验
          </button>
          <button type="button" class="btn-outline" @click="handleQuickAll">
            📦 全装 8 块板卡
          </button>
          <button type="button" class="btn-outline" @click="handlePoll()">
            📡 网关全总线巡检
          </button>
          <button type="button" class="btn-ghost" @click="handleReset">
            ↺ 恢复出厂
          </button>
        </div>
      </div>

      <div class="studio-grid">
        <SensorWorkbench :bench="bench" :sim="sim" @notify="handleNotify" @changed="persist" />

        <div class="host-column">
          <div class="serial-bar">
            <div class="serial-left">
              <span class="serial-title">主控网关虚拟串口</span>
              <select v-model="bench.comPort" @change="persist">
                <option value="COM4">COM4 (主控网关 RS485)</option>
                <option value="COM5">COM5 (ST-LINK / USB-485)</option>
                <option value="COM6">COM6 (网关扩展板 UART)</option>
              </select>
              <button
                type="button"
                class="serial-toggle"
                :class="{ open: bench.serialOpen }"
                @click="bench.serialOpen = !bench.serialOpen; persist()"
              >
                {{ bench.serialOpen ? '● 串口已开启 (57600)' : '○ 打开串口' }}
              </button>
            </div>
            <span class="serial-mode-tag">协议：FE {{ bench.busMode === 'RS485' ? '1F' : '1E' }} … CRC8 FF</span>
          </div>

          <div class="right-tabs">
            <button
              type="button"
              :class="{ active: ui.rightTab === 'console' }"
              @click="ui.rightTab = 'console'"
            >
              🎛 传感控制台 & 联动
            </button>
            <button
              type="button"
              :class="{ active: ui.rightTab === 'protocol' }"
              @click="ui.rightTab = 'protocol'"
            >
              📡 RS485 协议抓包 <i class="tab-badge">{{ bench.protocolLogs.length }}</i>
            </button>
            <button
              type="button"
              :class="{ active: ui.rightTab === 'source' }"
              @click="ui.rightTab = 'source'; ensureSourceLoaded()"
            >
              📄 执行器实板源码参考
            </button>
          </div>

          <div class="right-body">
            <div v-if="feedback" class="feedback-bar" :class="feedback.ok ? 'ok' : 'err'">
              {{ feedback.message }}
            </div>

            <div class="info-callout">
              <strong>真实依据对齐说明：</strong>硬件清单（第 1–11 项）、芯片模型（SHT10 / BMP180 / MQ-2·5 / AH3503 / G230 / TCS320）与泛太 `0x04 / 0x06` CRC8 帧已对齐；详细实验手册与传感节点工程源码待 B 机开机后二次核校子命令字节。
            </div>

            <!-- Tab 1: 传感控制台 -->
            <div v-if="ui.rightTab === 'console'" class="host-panel">
              <section class="panel-card">
                <div class="card-head-row">
                  <div>
                    <h3>[{{ activeExp.code }}] {{ activeExp.title }}</h3>
                    <p class="panel-desc">{{ activeExp.objective }}</p>
                  </div>
                  <span
                    class="status-pill"
                    :class="sim.isPowered('mainGateway') ? 'ok' : 'warn'"
                  >
                    {{ sim.isPowered('mainGateway') ? '主控网关在线' : 'SL07T 网关未上电' }}
                  </span>
                </div>

                <div style="display: flex; flex-direction: column; gap: 5px;">
                  <div
                    v-for="st in activeExp.steps"
                    :key="st.id"
                    style="display: flex; justify-content: space-between; gap: 8px; padding: 6px 8px; border-radius: 7px; border: 1px solid #e2e8f0; background: #fff; font-size: 12px;"
                  >
                    <span>
                      <strong>{{ bench.completedSteps[st.id] ? '✅' : '⬜' }} {{ st.title }}</strong>
                    </span>
                    <small style="color: #64748b;">{{ st.hint }}</small>
                  </div>
                </div>
              </section>

              <!-- 1. 环境类 -->
              <section v-if="ui.activeCategory === 'env'" class="panel-card">
                <div class="card-head-row">
                  <h4>#1 环境类传感器面板 (SHT10 + BMP180 + MQ-2/5 + 光照)</h4>
                  <span class="status-pill" :class="sim.isPowered('envSensor') ? 'ok' : 'warn'">
                    {{ sim.isPowered('envSensor') ? '已上电' : '未装配或未上电' }}
                  </span>
                </div>
                <div class="sensor-metric-grid">
                  <div class="sensor-metric"><small>温度 (SHT10)</small><strong>{{ bench.env.tempC.toFixed(1) }} ℃</strong></div>
                  <div class="sensor-metric"><small>湿度 (SHT10)</small><strong>{{ bench.env.humiPct.toFixed(1) }} %RH</strong></div>
                  <div class="sensor-metric"><small>大气压 (BMP180)</small><strong>{{ bench.env.pressureHpa.toFixed(1) }} hPa</strong></div>
                  <div class="sensor-metric"><small>可燃/烟雾 (MQ-2/5)</small><strong>{{ bench.env.smokePpm }} ppm</strong></div>
                  <div class="sensor-metric"><small>原始光照</small><strong>{{ bench.env.rawLux }} Lux</strong></div>
                  <div class="sensor-metric">
                    <small>实测照度 {{ bench.shadeCoverOn === 'envSensor' ? '(◼ 遮光)' : '' }}</small>
                    <strong>{{ effectiveLux }} Lux</strong>
                  </div>
                </div>
                <div class="btn-row">
                  <button type="button" class="btn-primary" @click="handlePoll('env')">
                    📡 巡检环境数据 (0x04 0x01 / 0x47)
                  </button>
                  <button
                    type="button"
                    class="btn-ghost"
                    @click="handleNotify(sim.setShadeCover(bench.shadeCoverOn === 'envSensor' ? 'none' : 'envSensor')); persist()"
                  >
                    {{ bench.shadeCoverOn === 'envSensor' ? '◻ 取下黑色遮光盖' : '◼ 盖上黑色遮光盖对比' }}
                  </button>
                </div>
              </section>

              <!-- 2. 探测类 -->
              <section v-else-if="ui.activeCategory === 'det'" class="panel-card">
                <div class="card-head-row">
                  <h4>#2 探测类传感器面板 (PIR人体 / 红外反射 / 振动)</h4>
                  <span class="status-pill" :class="sim.isPowered('detSensor') ? 'ok' : 'warn'">
                    {{ sim.isPowered('detSensor') ? '已上电' : '未装配或未上电' }}
                  </span>
                </div>
                <div class="sensor-metric-grid">
                  <div class="sensor-metric">
                    <small>人体红外 (PIR)</small>
                    <strong>{{ bench.det.pirTriggered ? '⚠ 检测到人' : '待机无人' }}</strong>
                  </div>
                  <div class="sensor-metric">
                    <small>红外反射距离</small>
                    <strong>{{ bench.det.irReflectCm }} cm</strong>
                  </div>
                  <div class="sensor-metric">
                    <small>振动加速度</small>
                    <strong>{{ bench.det.vibrationG.toFixed(1) }} g</strong>
                  </div>
                </div>
                <div class="btn-row">
                  <button
                    type="button"
                    class="btn-ghost"
                    @click="bench.det.pirTriggered = !bench.det.pirTriggered; handlePoll('det')"
                  >
                    🚶 切换人体入侵并采样
                  </button>
                  <button
                    type="button"
                    class="btn-ghost"
                    @click="bench.det.irReflectCm = bench.det.irReflectCm <= 10 ? 28 : 6; handlePoll('det')"
                  >
                    ↔ 模拟近距遮挡 (6 cm)
                  </button>
                  <button type="button" class="btn-primary" @click="handlePoll('det')">
                    📡 采集探测开关状态
                  </button>
                </div>
              </section>

              <!-- 3. 磁类 -->
              <section v-else-if="ui.activeCategory === 'mag'" class="panel-card">
                <div class="card-head-row">
                  <h4>#3 磁类传感器面板 (AH3503 线性霍尔 / G230 单极开关 / 干簧管)</h4>
                  <span class="status-pill" :class="sim.isPowered('magSensor') ? 'ok' : 'warn'">
                    {{ sim.isPowered('magSensor') ? '已上电' : '未装配或未上电' }}
                  </span>
                </div>
                <div class="sensor-metric-grid">
                  <div class="sensor-metric"><small>AH3503 线性霍尔</small><strong>{{ magReadings.linearMv }} mV</strong></div>
                  <div class="sensor-metric"><small>G230 单极开关 (S≤18mm)</small><strong>{{ magReadings.g230Triggered ? '● 导通' : '○ 断开' }}</strong></div>
                  <div class="sensor-metric"><small>干簧管 (≤15mm)</small><strong>{{ magReadings.reedTriggered ? '● 闭合' : '○ 断开' }}</strong></div>
                </div>
                <div class="btn-row">
                  <button
                    type="button"
                    class="btn-primary"
                    @click="sim.setMagnet({ attached: true, polarity: 'S', distanceMm: 10 }); handlePoll('mag')"
                  >
                    🧲 以 S 极靠近至 10 mm
                  </button>
                  <button
                    type="button"
                    class="btn-ghost"
                    @click="sim.setMagnet({ attached: true, polarity: 'N', distanceMm: 10 }); handlePoll('mag')"
                  >
                    🔄 翻转 N 极 (10 mm)
                  </button>
                  <button
                    type="button"
                    class="btn-ghost"
                    @click="sim.setMagnet({ attached: false }); handlePoll('mag')"
                  >
                    ✋ 移开磁铁 (恢复 2500mV)
                  </button>
                </div>
              </section>

              <!-- 4. 电磁执行器 -->
              <section v-else-if="ui.activeCategory === 'act'" class="panel-card">
                <div class="card-head-row">
                  <h4>#4 电磁执行器面板 (泛太 0x06 0x03 继电器 & 多传感器自动联动)</h4>
                  <span class="status-pill" :class="sim.isPowered('actuatorRel') ? 'ok' : 'warn'">
                    {{ bench.actuator.relayOn ? '继电器吸合 ON' : '继电器释放 OFF' }}
                  </span>
                </div>
                <div class="btn-row">
                  <button
                    type="button"
                    class="btn-primary"
                    @click="handleNotify(sim.controlActuator(true, true)); persist()"
                  >
                    ⚡ 下发吸合 (0x06 0x03)
                  </button>
                  <button
                    type="button"
                    class="btn-ghost"
                    @click="handleNotify(sim.controlActuator(false, false)); persist()"
                  >
                    ⭕ 下发释放 (0x06 0x03)
                  </button>
                  <button type="button" class="btn-outline" @click="simulateSmokeLinkage">
                    🚨 模拟烟雾超标触发自动联动
                  </button>
                </div>
                <div class="form-grid-2" style="margin-top: 4px;">
                  <label style="font-size: 12px; display: flex; gap: 6px; align-items: center;">
                    <input v-model="bench.actuator.autoRuleEnabled" type="checkbox" @change="persist" />
                    启用网关自动阈值联动 (烟雾≥{{ bench.actuator.smokeThresholdPpm }}ppm 或 温度≥{{ bench.actuator.tempThresholdC }}℃)
                  </label>
                  <label class="form-row">
                    烟雾告警阈值 ({{ bench.actuator.smokeThresholdPpm }} ppm)
                    <input v-model.number="bench.actuator.smokeThresholdPpm" type="range" min="200" max="1200" step="50" @change="persist" />
                  </label>
                </div>
              </section>

              <!-- 5. 识别类 -->
              <section v-else-if="ui.activeCategory === 'recog'" class="panel-card">
                <div class="card-head-row">
                  <h4>#5 识别类传感器面板 (TCS320 RGB 脉冲频率颜色识别)</h4>
                  <span class="status-pill" :class="bench.recog.darkCalibrated ? 'ok' : 'warn'">
                    {{ bench.recog.darkCalibrated ? '黑盖基准已校准' : '待暗态校准' }}
                  </span>
                </div>
                <div class="sensor-metric-grid">
                  <div class="sensor-metric"><small>Red 通道</small><strong>{{ colorFreq.r }} kHz</strong></div>
                  <div class="sensor-metric"><small>Green 通道</small><strong>{{ colorFreq.g }} kHz</strong></div>
                  <div class="sensor-metric">
                    <small>目标色卡</small>
                    <strong>
                      <span class="color-swatch" :style="{ background: colorHex(bench.recog.targetColor) }"></span>
                      {{ bench.recog.targetColor.toUpperCase() }} ({{ colorFreq.b }}kHz B)
                    </strong>
                  </div>
                </div>
                <div class="btn-row">
                  <button
                    type="button"
                    class="btn-ghost"
                    @click="sim.setShadeCover('recogSensor'); handleNotify(sim.calibrateDarkRecog()); persist()"
                  >
                    ◼ 盖上黑盖并校准零点
                  </button>
                  <button
                    type="button"
                    class="btn-primary"
                    @click="sim.setShadeCover('none'); handleNotify(sim.sampleColorRecog()); persist()"
                  >
                    🎨 取下黑盖采样 RGB 识别
                  </button>
                </div>
                <div style="font-size: 12px; color: #334155;">
                  最近识别结果：<strong>{{ bench.recog.lastDetected }}</strong>
                </div>
              </section>

              <!-- 6. 称重 -->
              <section v-else class="panel-card">
                <div class="card-head-row">
                  <h4>#6 称重传感器面板 (应变片电桥 · Tare 去皮 & 标定)</h4>
                  <span class="status-pill" :class="Math.abs(netWeightG) >= bench.weight.overloadG ? 'warn' : 'ok'">
                    {{ Math.abs(netWeightG) >= bench.weight.overloadG ? '⚠ 超重告警' : '量程正常' }}
                  </span>
                </div>
                <div class="sensor-metric-grid">
                  <div class="sensor-metric"><small>物理总载重</small><strong>{{ bench.weight.grossG.toFixed(1) }} g</strong></div>
                  <div class="sensor-metric"><small>去皮偏移 (Tare)</small><strong>{{ bench.weight.tareOffsetG.toFixed(1) }} g</strong></div>
                  <div class="sensor-metric"><small>换算净重</small><strong>{{ netWeightG.toFixed(1) }} g</strong></div>
                </div>
                <div class="btn-row">
                  <button type="button" class="btn-ghost" @click="handleNotify(sim.tareWeight()); persist()">
                    ⚖ 一键去皮清零 (Tare)
                  </button>
                  <button
                    type="button"
                    class="btn-ghost"
                    @click="bench.weight.grossG += 500; handleNotify(sim.sampleWeight()); persist()"
                  >
                    📦 放置 +500g 砝码
                  </button>
                  <button type="button" class="btn-primary" @click="handleNotify(sim.sampleWeight()); persist()">
                    📡 读取称重净重
                  </button>
                </div>
              </section>
            </div>

            <!-- Tab 2: RS485 协议抓包 -->
            <div v-else-if="ui.rightTab === 'protocol'" class="host-panel">
              <div class="card-head-row">
                <div>
                  <h4>泛太 RS485 / RS232 帧结构实时抓包 (CRC8)</h4>
                  <p class="panel-desc">格式：FE · 通信类型(1F/1E) · 指令类型 · 随机码 · 本机ID · 目标ID · CMD(2B) · LEN · PAYLOAD · CRC8 · FF</p>
                </div>
                <button type="button" class="btn-ghost" @click="bench.protocolLogs = []">清空日志</button>
              </div>
              <div v-if="bench.protocolLogs.length === 0" class="info-callout">
                暂无通信帧；请点击上方【📡 网关全总线巡检】或执行器按钮生成 RS485 通信包。
              </div>
              <div
                v-for="item in bench.protocolLogs"
                :key="item.id"
                class="panel-card"
                style="gap: 5px; padding: 9px;"
              >
                <div style="display: flex; justify-content: space-between; font-size: 11.5px;">
                  <strong>
                    [{{ item.direction }}] {{ item.cmdName }}
                    <span class="status-pill ok" style="margin-left: 6px; padding: 1px 6px;">CRC8 {{ parseFrame(item.hex).ok ? 'OK' : 'ERR' }}</span>
                  </strong>
                  <small style="color: #64748b;">{{ item.timestamp }}</small>
                </div>
                <div style="font-size: 11.5px; color: #475569;">{{ item.summary }}</div>
                <code style="display: block; font-size: 11px; background: #0f172a; color: #5eead4; padding: 6px 8px; border-radius: 6px; overflow-x: auto; word-break: break-all; white-space: pre-wrap;">
                  {{ item.hex }}
                </code>
              </div>
            </div>

            <!-- Tab 3: 执行器源码参考 -->
            <div v-else class="host-panel">
              <div v-if="sourceLoading" class="info-callout">正在加载实板 C 源码索引…</div>
              <div v-else-if="sourceError" class="feedback-bar err">{{ sourceError }}</div>
              <template v-else-if="sourceBundle">
                <div class="info-callout">
                  <strong>{{ sourceBundle.projectName }}</strong> · {{ sourceBundle.mcu }}<br />
                  {{ sourceBundle.archNote }}
                </div>
                <div class="btn-row">
                  <button
                    v-for="f in sourceBundle.files"
                    :key="f.id"
                    type="button"
                    class="tiny-toggle"
                    :class="{ active: activeSourceFileId === f.id }"
                    @click="activeSourceFileId = f.id"
                  >
                    {{ f.id }}
                  </button>
                </div>
                <pre
                  style="margin: 0; max-height: 440px; overflow: auto; background: #0b1220; color: #e2e8f0; border-radius: 8px; padding: 10px; font-size: 11.5px; line-height: 1.45;"
                ><div v-for="(htmlLine, idx) in currentSourceLines" :key="idx"><span style="color: #475569; user-select: none; margin-right: 10px;">{{ String(idx + 1).padStart(3, ' ') }}</span><span v-html="htmlLine"></span></div></pre>
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
