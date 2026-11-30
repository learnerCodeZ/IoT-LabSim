<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  WIRELESS_CHAPTERS,
  WIRELESS_MODULES,
  type WirelessChapterId,
  type WirelessModuleId,
  type WirelessSourceBundleId,
} from '../core/catalog'
import { createDefaultWirelessFirmwareConfig, generateWirelessFirmwareSource, type WirelessCompileResult } from '../core/firmware'
import {
  loadWirelessSourceBundle,
  type WirelessSourceAnchor,
  type WirelessSourceBundle,
  type WirelessSourceJumpRequest,
} from '../core/sourceCatalog'
import { WIRELESS_SOURCE_CHALLENGES } from '../core/sourceChallenges'
import type { WirelessBenchSnapshot, WirelessSimulator } from '../core/simulator'
import { highlightSourceLines } from '../../ftable-rfid/core/cHighlighter'

export type WirelessStudioSubMode = 'quick' | 'real' | 'challenge'

const props = defineProps<{
  sim: WirelessSimulator
  state: WirelessBenchSnapshot
  targetModule: WirelessModuleId
  activeChapter: WirelessChapterId
  subMode: WirelessStudioSubMode
  jumpRequest: WirelessSourceJumpRequest | null
}>()

const emit = defineEmits<{
  (e: 'select-module', id: WirelessModuleId): void
  (e: 'update:subMode', mode: WirelessStudioSubMode): void
  (e: 'jump-anchor', anchor: WirelessSourceAnchor): void
  (e: 'clear-jump'): void
  (e: 'open-experiment', expId: string): void
  (e: 'notify', level: 'ok' | 'warn' | 'error' | 'info', msg: string): void
}>()

// ==================== 1. 快速仿真编译与烧录 ====================
const allModules = Object.values(WIRELESS_MODULES)
const codeDraft = ref(props.state.modules[props.targetModule].firmwareCode)
const lastCompile = ref<WirelessCompileResult | null>(null)

watch(
  () => props.targetModule,
  (id) => {
    codeDraft.value = props.state.modules[id].firmwareCode
    lastCompile.value = null
  },
)

const targetSpec = computed(() => WIRELESS_MODULES[props.targetModule])
const targetSlot = computed(() => props.sim.findModuleSlot(props.targetModule))
const debuggerReady = computed(
  () =>
    Boolean(targetSlot.value) &&
    props.state.debuggerSlot === targetSlot.value &&
    props.state.debuggerTool === targetSpec.value.debuggerType,
)

function connectMatchingDebugger() {
  if (!targetSlot.value) {
    emit('notify', 'warn', `请先将 ${targetSpec.value.shortName} 安装到左侧 F-Table 底座。`)
    return
  }
  const res = props.sim.attachDebugger(targetSlot.value, targetSpec.value.debuggerType)
  emit('notify', res.ok ? 'ok' : 'warn', res.message)
}

function handleFlash() {
  const res = props.sim.flashModule(props.targetModule, codeDraft.value)
  lastCompile.value = res.compile
  emit('notify', res.ok ? 'ok' : 'error', res.message)
}

function resetModuleCode() {
  const def = createDefaultWirelessFirmwareConfig(props.targetModule)
  codeDraft.value = generateWirelessFirmwareSource(props.targetModule, def)
  emit('notify', 'info', '已还原出厂固件宏模板，点击【编译并烧录】生效。')
}

// ==================== 2. 实板 Keil / IAR 源码研习 ====================
const activeBundleId = ref<WirelessSourceBundleId>(props.activeChapter)
const bundle = ref<WirelessSourceBundle | null>(null)
const bundleLoading = ref(false)
const bundleError = ref('')
const activeFileId = ref('')
const highlightRange = ref<{ start: number; end: number } | null>(null)
const codeViewportRef = ref<HTMLElement | null>(null)
const symbolSearch = ref('')

const activeFile = computed(
  () => bundle.value?.files.find((f) => f.id === activeFileId.value) ?? bundle.value?.files[0] ?? null,
)
const highlightedLines = computed(() => (activeFile.value ? highlightSourceLines(activeFile.value.content) : []))
const filteredSymbols = computed(() => {
  const syms = activeFile.value?.symbols ?? []
  const q = symbolSearch.value.trim().toLowerCase()
  return q ? syms.filter((s) => s.name.toLowerCase().includes(q)) : syms
})

async function ensureBundleLoaded(id: WirelessSourceBundleId, jump?: WirelessSourceJumpRequest | null) {
  activeBundleId.value = id
  bundleLoading.value = true
  bundleError.value = ''
  try {
    const loaded = await loadWirelessSourceBundle(id)
    bundle.value = loaded
    const targetFile = jump ? loaded.files.find((f) => f.id === jump.file) : loaded.files[0]
    activeFileId.value = targetFile?.id ?? loaded.files[0]?.id ?? ''
    if (jump && targetFile) {
      if (jump.funcName) {
        const sym = targetFile.symbols.find((s) => s.name === jump.funcName)
        highlightRange.value = sym ? { start: sym.startLine, end: sym.endLine } : null
      } else if (jump.startLine) {
        highlightRange.value = { start: jump.startLine, end: jump.endLine ?? jump.startLine + 25 }
      } else {
        highlightRange.value = null
      }
      await nextTick()
      scrollToLine(highlightRange.value?.start ?? 1)
    } else {
      highlightRange.value = null
    }
  } catch (e) {
    bundleError.value = e instanceof Error ? e.message : String(e)
  } finally {
    bundleLoading.value = false
  }
}

function scrollToLine(lineNo: number) {
  const el = codeViewportRef.value?.querySelector(`[data-line="${lineNo}"]`) as HTMLElement | null
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

function jumpToSymbol(sym: { startLine: number; endLine: number }) {
  highlightRange.value = { start: sym.startLine, end: sym.endLine }
  scrollToLine(sym.startLine)
}

watch(
  () => [props.subMode, props.jumpRequest, props.activeChapter] as const,
  ([mode, jump, ch]) => {
    if (mode === 'real') {
      ensureBundleLoaded(jump ? jump.bundleId : ch, jump)
    }
  },
  { immediate: true },
)

// ==================== 3. 8 关无线源码挑战 ====================
const activeChallengeIdx = ref(0)
const challengeAnswers = ref<Record<string, string>>({})
const activeChallenge = computed(() => WIRELESS_SOURCE_CHALLENGES[activeChallengeIdx.value])
const solvedCount = computed(
  () => WIRELESS_SOURCE_CHALLENGES.filter((q) => challengeAnswers.value[q.id] === q.correctOptionId).length,
)

function selectOption(optId: string) {
  challengeAnswers.value[activeChallenge.value.id] = optId
}
</script>

<template>
  <div class="host-panel">
    <!-- 顶部 3 子模式切换 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>2号箱源码学习与虚拟烧录</h3>
          <p class="panel-desc">支持 STM32 (J-Link 20P) 与 TI CC2530/CC2541 (CC-Debugger 10P) 烧录及实板真源码研习。</p>
        </div>
        <span class="status-pill ok">挑战通关 {{ solvedCount }}/{{ WIRELESS_SOURCE_CHALLENGES.length }}</span>
      </div>
      <div class="btn-row" style="margin-top:8px;">
        <button type="button" :class="subMode === 'quick' ? 'btn-primary' : 'btn-ghost'" @click="emit('update:subMode', 'quick')">
          ⚡ 参数修改与虚拟烧录
        </button>
        <button type="button" :class="subMode === 'real' ? 'btn-primary' : 'btn-ghost'" @click="emit('update:subMode', 'real')">
          📖 实板 Keil / IAR 真源码 (26 文件)
        </button>
        <button type="button" :class="subMode === 'challenge' ? 'btn-primary' : 'btn-ghost'" @click="emit('update:subMode', 'challenge')">
          🎯 实板源码通关挑战 (8 关)
        </button>
      </div>
    </div>

    <!-- 模式 1：可编辑宏模板与仿真器烧录 -->
    <template v-if="subMode === 'quick'">
      <div class="panel-card">
        <div class="form-row">
          <label style="flex:1;">
            <span>目标烧录模块</span>
            <select
              :value="targetModule"
              @change="emit('select-module', ($event.target as HTMLSelectElement).value as WirelessModuleId)"
            >
              <option v-for="m in allModules" :key="m.id" :value="m.id">
                {{ m.name }} ({{ m.debuggerType }})
              </option>
            </select>
          </label>
          <div style="display:flex;align-items:flex-end;gap:6px;">
            <button type="button" class="btn-ghost" @click="connectMatchingDebugger">
              {{ debuggerReady ? `● 已接 ${targetSpec.debuggerType}` : `接入 ${targetSpec.debuggerType}` }}
            </button>
            <button type="button" class="btn-ghost" @click="resetModuleCode">还原模板</button>
            <button type="button" class="btn-primary" @click="handleFlash">编译并烧录</button>
          </div>
        </div>

        <p class="panel-desc" style="margin-top:6px;">
          芯片：{{ targetSpec.mcu }} · 无线：{{ targetSpec.radioChip }} · 当前状态：
          <strong>{{ targetSlot ? `已装 ${targetSlot}` : '未安装到底座' }}</strong> ·
          固件：<strong>{{ state.modules[targetModule].firmwareVersion }}</strong>
        </p>

        <textarea
          v-model="codeDraft"
          class="code-editor"
          spellcheck="false"
          rows="14"
          aria-label="可编辑固件宏代码"
        ></textarea>

        <div v-if="lastCompile" class="compile-console" :class="{ err: !lastCompile.ok }">
          <div><strong>{{ lastCompile.binarySummary }}</strong></div>
          <div v-for="(e, i) in lastCompile.errors" :key="'e' + i" style="color:#fca5a5;">[ERROR] {{ e }}</div>
          <div v-for="(w, i) in lastCompile.warnings" :key="'w' + i" style="color:#fde047;">[WARN] {{ w }}</div>
        </div>
      </div>
    </template>

    <!-- 模式 2：真实原厂 C 源码浏览器 -->
    <template v-else-if="subMode === 'real'">
      <div class="panel-card">
        <div class="btn-row">
          <button
            v-for="ch in WIRELESS_CHAPTERS"
            :key="ch.id"
            type="button"
            :class="activeBundleId === ch.id ? 'btn-primary' : 'btn-ghost'"
            @click="emit('clear-jump'); ensureBundleLoaded(ch.id, null)"
          >
            {{ ch.shortTitle }} 实板源码
          </button>
        </div>

        <div v-if="jumpRequest && jumpRequest.bundleId === activeBundleId" class="info-callout" style="margin-top:8px;">
          <div class="card-head-row">
            <strong>📍 {{ jumpRequest.title }}</strong>
            <button type="button" class="mini-btn" @click="emit('clear-jump')">关闭导读</button>
          </div>
          <p v-if="jumpRequest.summary" style="margin:4px 0;">{{ jumpRequest.summary }}</p>
          <p v-if="jumpRequest.callChain?.length" style="margin:4px 0;font-size:11.5px;">
            调用链：<code>{{ jumpRequest.callChain.join(' → ') }}</code>
          </p>
          <p v-if="jumpRequest.keyNote" style="margin:2px 0;font-size:11.5px;color:#0369a1;">💡 {{ jumpRequest.keyNote }}</p>
        </div>

        <div v-if="bundleLoading" class="empty-tip">正在加载实板源码包...</div>
        <div v-else-if="bundleError" class="empty-tip" style="color:#dc2626;">{{ bundleError }}</div>
        <template v-else-if="bundle">
          <div style="margin-top:8px;font-size:11.5px;color:#475569;">
            <strong>{{ bundle.projectName }}</strong> · {{ bundle.mcu }}
            <div>{{ bundle.archNote }}</div>
          </div>

          <div class="btn-row" style="margin-top:8px;">
            <button
              v-for="f in bundle.files"
              :key="f.id"
              type="button"
              :class="activeFileId === f.id ? 'btn-primary' : 'btn-ghost'"
              @click="activeFileId = f.id; highlightRange = null"
            >
              {{ f.id }} ({{ f.lineCount }}L)
            </button>
          </div>

          <div v-if="activeFile" style="margin-top:8px;">
            <p class="panel-desc" style="margin-bottom:6px;">{{ activeFile.role }}</p>
            <div v-if="activeFile.symbols.length" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;align-items:center;">
              <input
                v-model="symbolSearch"
                type="text"
                placeholder="筛选 C 函数名..."
                style="max-width:160px;padding:3px 7px;font-size:11.5px;"
              />
              <button
                v-for="sym in filteredSymbols.slice(0, 14)"
                :key="sym.name + sym.startLine"
                type="button"
                class="mini-btn"
                @click="jumpToSymbol(sym)"
              >
                {{ sym.name }}() :L{{ sym.startLine }}
              </button>
            </div>

            <div ref="codeViewportRef" class="real-code-viewer" style="max-height:360px;overflow:auto;">
              <div
                v-for="(lineHtml, idx) in highlightedLines"
                :key="idx"
                :data-line="idx + 1"
                class="code-line"
                :class="{
                  highlighted: Boolean(highlightRange && idx + 1 >= highlightRange.start && idx + 1 <= highlightRange.end),
                }"
              >
                <span class="ln">{{ idx + 1 }}</span>
                <span class="lc" v-html="lineHtml"></span>
              </div>
            </div>
          </div>
        </template>
      </div>
    </template>

    <!-- 模式 3：8 关无线源码挑战 -->
    <template v-else>
      <div class="panel-card">
        <div class="btn-row">
          <button
            v-for="(q, idx) in WIRELESS_SOURCE_CHALLENGES"
            :key="q.id"
            type="button"
            :class="activeChallengeIdx === idx ? 'btn-primary' : 'btn-ghost'"
            @click="activeChallengeIdx = idx"
          >
            WQ{{ q.index }} {{ challengeAnswers[q.id] === q.correctOptionId ? '✓' : '' }}
          </button>
        </div>

        <div style="margin-top:10px;">
          <div class="card-head-row">
            <h4>WQ{{ activeChallenge.index }} · {{ activeChallenge.title }}</h4>
            <span class="status-pill">{{ activeChallenge.tag }} · {{ activeChallenge.difficulty }}</span>
          </div>
          <p class="panel-desc" style="margin:6px 0;">{{ activeChallenge.scenario }}</p>

          <div class="real-code-viewer" style="padding:8px 10px;margin:8px 0;">
            <div style="font-size:11px;color:#94a3b8;margin-bottom:4px;">{{ activeChallenge.snippetTitle }}</div>
            <div
              v-for="(line, i) in activeChallenge.codeLines"
              :key="i"
              class="code-line"
              :class="{ highlighted: i === activeChallenge.blankLineIndex }"
            >
              <span class="ln">{{ i + 1 }}</span>
              <span class="lc">{{ line }}</span>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:6px;">
            <button
              v-for="opt in activeChallenge.options"
              :key="opt.id"
              type="button"
              class="log-row-btn"
              :class="{
                active: challengeAnswers[activeChallenge.id] === opt.id,
              }"
              @click="selectOption(opt.id)"
            >
              <div style="text-align:left;">
                <strong>{{ opt.label }}</strong>
                <code style="display:block;font-size:11px;margin-top:2px;">{{ opt.code }}</code>
              </div>
            </button>
          </div>

          <div
            v-if="challengeAnswers[activeChallenge.id]"
            class="info-callout"
            style="margin-top:10px;"
          >
            <strong>
              {{ challengeAnswers[activeChallenge.id] === activeChallenge.correctOptionId ? '✅ 回答正确！' : '❌ 尚未答对，再核对实板源码细节：' }}
            </strong>
            <p style="margin:4px 0;">{{ activeChallenge.explanation }}</p>
            <div class="btn-row" style="margin-top:6px;">
              <button type="button" class="btn-ghost" @click="emit('jump-anchor', activeChallenge.sourceAnchor)">
                📖 {{ activeChallenge.sourceAnchor.label }}
              </button>
              <button type="button" class="btn-primary" @click="emit('open-experiment', activeChallenge.relatedExpId)">
                ⚡ 去对应实验实测验证
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
