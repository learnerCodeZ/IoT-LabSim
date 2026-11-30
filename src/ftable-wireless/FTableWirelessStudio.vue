<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import '../ftable-rfid/style.css'
import './wireless.css'
import {
  WIRELESS_CHAPTERS,
  WIRELESS_EXPERIMENTS,
  WIRELESS_MODULES,
  getWirelessExperimentById,
  type WirelessChapterId,
  type WirelessModuleId,
} from './core/catalog'
import { WIRELESS_VALID_BAUDS } from './core/firmware'
import {
  clearSavedWirelessWorkspace,
  createDefaultWirelessUiState,
  loadSavedWirelessWorkspace,
  saveWirelessWorkspace,
} from './core/persistence'
import { WirelessSimulator, createInitialWirelessBenchState } from './core/simulator'
import {
  resolveWirelessSourceForAction,
  type WirelessSourceAnchor,
  type WirelessSourceJumpRequest,
} from './core/sourceCatalog'
import WirelessWorkbench from './components/WirelessWorkbench.vue'
import WirelessProtocolAnalyzer from './components/WirelessProtocolAnalyzer.vue'
import WirelessFirmwareStudio, { type WirelessStudioSubMode } from './components/WirelessFirmwareStudio.vue'
import WirelessLabGuide from './components/WirelessLabGuide.vue'
import HostWifi from './components/host/HostWifi.vue'
import HostBle from './components/host/HostBle.vue'
import HostZigbee from './components/host/HostZigbee.vue'
import HostLora from './components/host/HostLora.vue'
import HostNbiot from './components/host/HostNbiot.vue'
import HostLte4g from './components/host/HostLte4g.vue'

const restored = loadSavedWirelessWorkspace()
const initialUi = restored?.ui ?? createDefaultWirelessUiState()

const state = reactive(restored?.bench ?? createInitialWirelessBenchState())
const sim = new WirelessSimulator(state)

const activeChapter = ref<WirelessChapterId>(initialUi.activeChapter)
const activeExpId = ref<string>(initialUi.activeExpId)
const rightTab = ref<'host' | 'protocol' | 'flasher' | 'guide'>(initialUi.rightTab)
const flasherModule = ref<WirelessModuleId>(initialUi.flasherModule)
const flasherSubMode = ref<WirelessStudioSubMode>('quick')
const sourceJump = ref<WirelessSourceJumpRequest | null>(null)
const resetEpoch = ref(0)
const nowTick = ref(Date.now())
const lastSavedLabel = ref(restored ? '已从本地存档恢复' : '自动存档已开启')

const toast = ref<{ level: 'ok' | 'warn' | 'error' | 'info'; text: string } | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null

function notify(level: 'ok' | 'warn' | 'error' | 'info', text: string) {
  toast.value = { level, text }
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = null
  }, 3600)
}

const chapterExperiments = computed(() => WIRELESS_EXPERIMENTS.filter((e) => e.chapter === activeChapter.value))
const activeExperiment = computed(() => getWirelessExperimentById(activeExpId.value))

function selectChapter(ch: WirelessChapterId) {
  activeChapter.value = ch
  const first = WIRELESS_EXPERIMENTS.find((e) => e.chapter === ch)
  if (first) activeExpId.value = first.id
  const chSpec = WIRELESS_CHAPTERS.find((c) => c.id === ch)
  if (chSpec) flasherModule.value = chSpec.defaultModule
}

watch(activeExpId, (id) => {
  const exp = getWirelessExperimentById(id)
  if (exp.chapter !== activeChapter.value) activeChapter.value = exp.chapter
  flasherModule.value = exp.requiredModules[0]
})

function handleQuickSetup() {
  const res = sim.quickSetupExperiment(activeExpId.value)
  notify('ok', res.message)
}

function persistNow() {
  const saved = saveWirelessWorkspace(state, {
    activeChapter: activeChapter.value,
    activeExpId: activeExpId.value,
    rightTab: rightTab.value,
    flasherModule: flasherModule.value,
  })
  if (saved) lastSavedLabel.value = `已存档 ${new Date().toTimeString().slice(0, 8)}`
}

function handleFactoryReset() {
  clearSavedWirelessWorkspace()
  sim.resetToFactory()
  sourceJump.value = null
  resetEpoch.value += 1
  flasherModule.value = activeExperiment.value.requiredModules[0]
  persistNow()
  notify('ok', '已恢复 2 号无线通信实验箱出厂设置！')
}

function openFlasherFor(modId: WirelessModuleId) {
  flasherModule.value = modId
  rightTab.value = 'flasher'
}

function openSourceJump(req: WirelessSourceJumpRequest) {
  sourceJump.value = { ...req }
  flasherSubMode.value = 'real'
  rightTab.value = 'flasher'
}

function openSourceAnchor(anchor: WirelessSourceAnchor) {
  openSourceJump({
    bundleId: anchor.bundleId,
    file: anchor.file,
    funcName: anchor.funcName,
    startLine: anchor.startLine,
    endLine: anchor.endLine,
    title: anchor.label,
  })
}

function inspectLatestAtSource() {
  const latest = state.atLogs[0]
  const req = resolveWirelessSourceForAction(latest?.sourceAction)
  if (req) openSourceJump(req)
}

function openExperimentFromChallenge(expId: string) {
  activeExpId.value = expId
  rightTab.value = 'host'
  const exp = getWirelessExperimentById(expId)
  notify('info', `已切换至实验 ${exp.code}《${exp.title}》，点击【一键装配本实验】即可实测！`)
}

const activeStepDone = computed(() => activeExperiment.value.steps.filter((s) => state.completedSteps[s.id]).length)

const baudMismatchWarn = computed(() => {
  const mainMod = activeExperiment.value.requiredModules[0]
  const fwBaud = state.modules[mainMod].firmwareConfig.baudRate
  if (state.serialOpen && fwBaud !== state.hostBaud) {
    return `波特率不匹配：${WIRELESS_MODULES[mainMod].shortName} 固件为 ${fwBaud} bps`
  }
  return ''
})

let tickHandle: ReturnType<typeof setInterval> | null = null
let osalHandle: ReturnType<typeof setInterval> | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(persistNow, 250)
}

watch([() => state, activeChapter, activeExpId, rightTab, flasherModule], scheduleSave, { deep: true })

onMounted(() => {
  window.addEventListener('beforeunload', persistNow)
  tickHandle = setInterval(() => {
    nowTick.value = Date.now()
  }, 180)
  osalHandle = setInterval(() => {
    sim.bleTickDualTasks()
  }, 1000)
})

onUnmounted(() => {
  persistNow()
  window.removeEventListener('beforeunload', persistNow)
  if (saveTimer) clearTimeout(saveTimer)
  if (tickHandle) clearInterval(tickHandle)
  if (osalHandle) clearInterval(osalHandle)
})
</script>

<template>
  <div class="ftable-rfid-root ftable-wireless-root">
    <div class="app-shell">
      <!-- 顶栏：2号无线通信实验箱 6大系列 41项实验控制条 -->
      <header class="top-nav">
        <div class="brand-block">
          <div class="brand-mark">RF</div>
          <div>
            <h2 class="brand-title">SeaIOT-FTable-02 无线通信仿真实验台 (2号箱)</h2>
            <p>WiFi · BLE · ZigBee · LoRa · NB-IoT · 4G · 实板 Keil/IAR 源码 · 41 项全实验</p>
          </div>
        </div>

        <nav class="chapter-pills" aria-label="无线通信技术章节">
          <button
            v-for="ch in WIRELESS_CHAPTERS"
            :key="ch.id"
            type="button"
            :class="{ active: activeChapter === ch.id }"
            @click="selectChapter(ch.id)"
          >
            {{ ch.shortTitle }}
          </button>
        </nav>

        <div class="exp-bar">
          <select v-model="activeExpId" class="exp-select" aria-label="选择无线实验项目">
            <option v-for="exp in chapterExperiments" :key="exp.id" :value="exp.id">
              {{ exp.code }} {{ exp.title }}{{ exp.isComprehensive ? ' ★综合' : '' }}
            </option>
          </select>
          <button type="button" class="btn-setup" @click="handleQuickSetup">
            ⚡ 一键装配本实验
          </button>
          <button
            type="button"
            class="btn-factory-reset"
            title="恢复 2 号无线通信实验箱出厂配置"
            @click="handleFactoryReset"
          >
            ↺ 恢复出厂
          </button>
        </div>
      </header>

      <!-- 主工作区：左 F-Table 底座 + 右无线控制台/协议分析/源码烧录/指导书 -->
      <div class="studio-grid">
        <WirelessWorkbench
          :key="'wbench-' + resetEpoch"
          :sim="sim"
          :state="state"
          :active-chapter="activeChapter"
          :now-tick="nowTick"
          @open-flasher="openFlasherFor"
          @notify="notify"
        />

        <section class="host-column">
          <!-- 虚拟串口常驻条 -->
          <div class="serial-bar">
            <div class="serial-left">
              <span class="serial-title">虚拟串口</span>
              <select v-model="state.comPort" :disabled="state.serialOpen" aria-label="选择串口">
                <option value="COM1">COM1</option>
                <option value="COM2">COM2</option>
                <option value="COM3">COM3</option>
                <option value="COM4">COM4</option>
              </select>
              <select
                :value="state.hostBaud"
                aria-label="选择波特率"
                @change="sim.setHostBaud(Number(($event.target as HTMLSelectElement).value))"
              >
                <option v-for="b in WIRELESS_VALID_BAUDS" :key="b" :value="b">{{ b }} bps</option>
              </select>
              <button
                type="button"
                class="serial-toggle"
                :class="{ open: state.serialOpen }"
                @click="sim.setSerialOpen(!state.serialOpen)"
              >
                <i class="dot" :class="state.serialOpen ? 'green' : 'off'"></i>
                {{ state.serialOpen ? '关闭串口' : '打开串口' }}
              </button>
            </div>
            <span v-if="baudMismatchWarn" class="baud-warn">⚠ {{ baudMismatchWarn }}</span>
            <span v-else class="serial-mode-tag">{{ lastSavedLabel }} · {{ state.busMode }}</span>
          </div>

          <!-- 右侧 4 标签页 -->
          <div class="right-tabs">
            <button type="button" :class="{ active: rightTab === 'host' }" @click="rightTab = 'host'">
              无线控制台
            </button>
            <button type="button" :class="{ active: rightTab === 'protocol' }" @click="rightTab = 'protocol'">
              AT / 协议抓包 <em v-if="state.atLogs.length + state.rs485Logs.length" class="tab-badge">{{ state.atLogs.length + state.rs485Logs.length }}</em>
            </button>
            <button type="button" :class="{ active: rightTab === 'flasher' }" @click="rightTab = 'flasher'">
              源码学习与烧录
            </button>
            <button type="button" :class="{ active: rightTab === 'guide' }" @click="rightTab = 'guide'">
              实验指导 <em class="tab-badge">{{ activeStepDone }}/{{ activeExperiment.steps.length }}</em>
            </button>
          </div>

          <div class="right-body" :key="'whost-' + resetEpoch">
            <template v-if="rightTab === 'host'">
              <HostWifi v-if="activeChapter === 'wifi'" :sim="sim" :state="state" :exp-id="activeExpId" />
              <HostBle v-else-if="activeChapter === 'ble'" :sim="sim" :state="state" :exp-id="activeExpId" />
              <HostZigbee v-else-if="activeChapter === 'zigbee'" :sim="sim" :state="state" :exp-id="activeExpId" />
              <HostLora v-else-if="activeChapter === 'lora'" :sim="sim" :state="state" :exp-id="activeExpId" />
              <HostNbiot v-else-if="activeChapter === 'nbiot'" :sim="sim" :state="state" :exp-id="activeExpId" />
              <HostLte4g v-else :sim="sim" :state="state" :exp-id="activeExpId" />

              <!-- 底部迷你实时 AT/空口预览条 -->
              <div v-if="state.atLogs.length" class="mini-proto-strip" @click="rightTab = 'protocol'">
                <span class="dir-tag" :class="state.atLogs[0].direction === 'TX' ? 'tx' : 'rx'">{{ state.atLogs[0].direction }}</span>
                <code>{{ state.atLogs[0].text.split('\n')[0] }}</code>
                <button
                  v-if="state.atLogs[0].sourceAction"
                  type="button"
                  class="mini-src-pill"
                  title="定位到实板处理此无线指令的 C 源码"
                  @click.stop="inspectLatestAtSource"
                >
                  📖 查源码
                </button>
                <small>完整抓包 →</small>
              </div>
            </template>

            <WirelessProtocolAnalyzer
              v-else-if="rightTab === 'protocol'"
              :sim="sim"
              :state="state"
              @inspect-source="openSourceJump"
            />

            <WirelessFirmwareStudio
              v-else-if="rightTab === 'flasher'"
              :sim="sim"
              :state="state"
              :target-module="flasherModule"
              :active-chapter="activeChapter"
              :sub-mode="flasherSubMode"
              :jump-request="sourceJump"
              @select-module="(id) => { flasherModule = id; sourceJump = null }"
              @update:sub-mode="(m) => (flasherSubMode = m)"
              @jump-anchor="openSourceAnchor"
              @clear-jump="sourceJump = null"
              @open-experiment="openExperimentFromChallenge"
              @notify="notify"
            />

            <WirelessLabGuide
              v-else
              :experiment="activeExperiment"
              :state="state"
              @open-source="openSourceAnchor"
            />
          </div>
        </section>
      </div>

      <div v-if="toast" class="toast-banner" :class="toast.level">
        {{ toast.text }}
      </div>
    </div>
  </div>
</template>
