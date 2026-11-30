<script setup lang="ts">
import { computed } from 'vue'
import { WIRELESS_MODULES, type WirelessExperimentSpec } from '../core/catalog'
import { WIRELESS_EXPERIMENT_SOURCES, type WirelessSourceAnchor } from '../core/sourceCatalog'
import type { WirelessBenchSnapshot } from '../core/simulator'

const props = defineProps<{
  experiment: WirelessExperimentSpec
  state: WirelessBenchSnapshot
}>()

const emit = defineEmits<{
  (e: 'open-source', anchor: WirelessSourceAnchor): void
}>()

const doneCount = computed(() => props.experiment.steps.filter((s) => props.state.completedSteps[s.id]).length)
const sourceAnchors = computed(() => WIRELESS_EXPERIMENT_SOURCES[props.experiment.id] ?? [])
</script>

<template>
  <div class="host-panel">
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>实验 {{ experiment.code }}：{{ experiment.title }}</h3>
          <p class="panel-desc">{{ experiment.objective }}</p>
        </div>
        <span class="status-pill ok">进度 {{ doneCount }} / {{ experiment.steps.length }}</span>
      </div>

      <div class="info-callout" style="margin-top:8px;">
        <strong>协议与硬件原理：</strong>{{ experiment.principle }}
      </div>

      <div style="margin-top:10px;font-size:12px;">
        <strong>本实验所需 2 号箱硬件：</strong>
        <span
          v-for="modId in experiment.requiredModules"
          :key="modId"
          class="status-pill"
          style="margin-left:6px;"
        >
          {{ WIRELESS_MODULES[modId].name }}
        </span>
        <span v-if="experiment.needsAntenna && experiment.needsAntenna !== 'none'" class="status-pill" style="margin-left:6px;">
          📡 {{ experiment.needsAntenna.toUpperCase() }} 胶棒天线
        </span>
        <span v-if="experiment.needsSim" class="status-pill" style="margin-left:6px;">
          💳 物联网卡 / USIM 卡
        </span>
      </div>
    </div>

    <div class="panel-card">
      <h4>实时实验验收清单</h4>
      <div class="step-list" style="margin-top:8px;">
        <div
          v-for="(step, idx) in experiment.steps"
          :key="step.id"
          class="step-item"
          :class="{ done: Boolean(state.completedSteps[step.id]) }"
        >
          <span class="step-check">{{ state.completedSteps[step.id] ? '✓' : idx + 1 }}</span>
          <div>
            <strong>{{ step.title }}</strong>
            <small style="display:block;color:#64748b;">{{ step.hint }}</small>
          </div>
        </div>
      </div>
    </div>

    <div v-if="sourceAnchors.length" class="panel-card">
      <h4>📖 对照实板 Keil / IAR 源码</h4>
      <div class="btn-row" style="margin-top:8px;">
        <button
          v-for="(anchor, idx) in sourceAnchors"
          :key="idx"
          type="button"
          class="btn-ghost"
          @click="emit('open-source', anchor)"
        >
          {{ anchor.label }} →
        </button>
      </div>
    </div>
  </div>
</template>
