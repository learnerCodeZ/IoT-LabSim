<script setup lang="ts">
import { computed } from 'vue'
import { MODULES, type ExperimentSpec } from '../core/catalog'
import type { BenchSnapshot } from '../core/simulator'

const props = defineProps<{
  experiment: ExperimentSpec
  state: BenchSnapshot
}>()

const doneCount = computed(() =>
  props.experiment.steps.filter((s) => props.state.completedSteps[s.id]).length,
)
</script>

<template>
  <div class="guide-wrap">
    <div class="guide-card">
      <div class="guide-meta-row">
        <span class="exp-badge">实验 {{ experiment.code }}</span>
        <span class="progress-pill">完成进度 {{ doneCount }} / {{ experiment.steps.length }}</span>
      </div>
      <h3>{{ experiment.title }}</h3>
      <p class="guide-text"><strong>实验目的：</strong>{{ experiment.objective }}</p>
      <p class="guide-text"><strong>原理与协议要点：</strong>{{ experiment.theory }}</p>

      <div class="req-modules">
        <strong>所需硬件模块：</strong>
        <span v-for="id in experiment.requiredModules" :key="id" class="req-chip">
          {{ MODULES[id].name }}（{{ MODULES[id].slotSize === 'large' ? '大槽' : '小槽' }}）
        </span>
      </div>
    </div>

    <div class="guide-card">
      <h4>交互式实验步骤（操作后自动勾选）</h4>
      <ol class="step-checklist">
        <li
          v-for="step in experiment.steps"
          :key="step.id"
          :class="{ done: Boolean(state.completedSteps[step.id]) }"
        >
          <span class="step-box">{{ state.completedSteps[step.id] ? '✓' : '' }}</span>
          <span>{{ step.text }}</span>
        </li>
      </ol>
    </div>

    <div class="guide-card">
      <h4>实验台运行日志</h4>
      <div class="event-feed">
        <div v-if="!state.eventLogs.length" class="empty-tip">尚无操作事件</div>
        <div v-for="ev in state.eventLogs.slice(0, 20)" :key="ev.id" class="event-row" :class="ev.level">
          <span class="ev-time">{{ ev.time }}</span>
          <span>{{ ev.text }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
