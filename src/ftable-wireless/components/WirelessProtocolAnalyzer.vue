<script setup lang="ts">
import { computed, ref } from 'vue'
import { resolveWirelessSourceForAction, resolveWirelessSourceForFrame, type WirelessSourceJumpRequest } from '../core/sourceCatalog'
import type { WirelessBenchSnapshot, WirelessSimulator } from '../core/simulator'

const props = defineProps<{
  sim: WirelessSimulator
  state: WirelessBenchSnapshot
}>()

const emit = defineEmits<{
  (e: 'inspect-source', req: WirelessSourceJumpRequest): void
}>()

const viewMode = ref<'at' | 'rs485' | 'cloud'>('at')
const selectedRs485Id = ref<number | null>(null)

const activeRs485 = computed(
  () => props.state.rs485Logs.find((x) => x.id === selectedRs485Id.value) ?? props.state.rs485Logs[0] ?? null,
)

function clearLogs() {
  props.state.atLogs = []
  props.state.rs485Logs = []
  props.state.cloudLogs = []
}

function jumpFromAt(actionKey?: string) {
  const req = resolveWirelessSourceForAction(actionKey)
  if (req) emit('inspect-source', req)
}

function jumpFromFrame() {
  if (!activeRs485.value) return
  emit('inspect-source', resolveWirelessSourceForFrame(activeRs485.value.frame, activeRs485.value.channel))
}
</script>

<template>
  <div class="host-panel">
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>无线协议与报文分析仪</h3>
          <p class="panel-desc">同时抓包 AT/无线空口日志、泛太 RS485 CRC8 字节帧与云平台 JSON 上下行报文。</p>
        </div>
        <button type="button" class="btn-ghost" @click="clearLogs">清空日志</button>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" :class="viewMode === 'at' ? 'btn-primary' : 'btn-ghost'" @click="viewMode = 'at'">
          AT / 空口日志 ({{ state.atLogs.length }})
        </button>
        <button type="button" :class="viewMode === 'rs485' ? 'btn-primary' : 'btn-ghost'" @click="viewMode = 'rs485'">
          泛太 RS485 CRC8 帧 ({{ state.rs485Logs.length }})
        </button>
        <button type="button" :class="viewMode === 'cloud' ? 'btn-primary' : 'btn-ghost'" @click="viewMode = 'cloud'">
          虚拟云平台报文 ({{ state.cloudLogs.length }})
        </button>
      </div>
    </div>

    <!-- AT / 空口实时日志 -->
    <div v-if="viewMode === 'at'" class="panel-card">
      <div v-if="!state.atLogs.length" class="empty-tip">暂无 AT / 无线通信记录，请在上位机控制台发送指令或执行实验操作。</div>
      <div v-else class="at-terminal" style="max-height:420px;">
        <div v-for="entry in state.atLogs" :key="entry.id" class="at-row">
          <span class="at-dir" :class="entry.ok ? entry.direction.toLowerCase() : 'err'">{{ entry.direction }}</span>
          <div class="at-text">
            <div>[{{ entry.timestamp }} · {{ entry.channel.toUpperCase() }}] {{ entry.text }}</div>
            <small v-if="entry.detail" style="color:#94a3b8;">{{ entry.detail }}</small>
          </div>
          <button
            v-if="entry.sourceAction"
            type="button"
            class="mini-src-pill"
            @click="jumpFromAt(entry.sourceAction)"
          >
            📖 源码
          </button>
        </div>
      </div>
    </div>

    <!-- 泛太 RS485 CRC8 逐字节解析 -->
    <div v-else-if="viewMode === 'rs485'" class="panel-card">
      <div v-if="!state.rs485Logs.length" class="empty-tip">
        暂无泛太 RS485 传感器/电机帧。请运行综合实验（WiFi 光照、BLE/ZigBee/LoRa/NB-IoT/4G 温湿度采集或步进电机控制）触发！
      </div>
      <template v-else>
        <div v-if="activeRs485" class="frame-inspector" style="margin-bottom:10px;">
          <div class="card-head-row">
            <strong>{{ activeRs485.direction }} · {{ activeRs485.cmdName }}</strong>
            <button type="button" class="mini-src-pill" @click="jumpFromFrame">📖 查看解析源码</button>
          </div>
          <code style="display:block;margin:6px 0;font-size:11.5px;word-break:break-all;">{{ activeRs485.hex }}</code>
          <div class="seg-grid">
            <div v-for="(seg, idx) in activeRs485.segments" :key="idx" class="seg-chip" :class="'tone-' + seg.tone">
              <small>{{ seg.label }}</small>
              <code>{{ seg.bytesHex }}</code>
              <span>{{ seg.meaning }}</span>
            </div>
          </div>
        </div>

        <div class="log-list" style="max-height:220px;overflow-y:auto;">
          <button
            v-for="item in state.rs485Logs"
            :key="item.id"
            type="button"
            class="log-row-btn"
            :class="{ active: activeRs485?.id === item.id }"
            @click="selectedRs485Id = item.id"
          >
            <span class="dir-tag" :class="item.direction.toLowerCase()">{{ item.direction }}</span>
            <span class="log-main">
              <strong>{{ item.cmdName }}</strong>
              <small>{{ item.summary }}</small>
            </span>
            <time>{{ item.timestamp }}</time>
          </button>
        </div>
      </template>
    </div>

    <!-- 云平台上下行 JSON 流 -->
    <div v-else class="panel-card">
      <div v-if="!state.cloudLogs.length" class="empty-tip">
        暂无云平台消息。请在 NB-IoT (CoAP/UDP) 或 4G (TCP/UDP) 控制台完成入网与数据上云或远程控电机！
      </div>
      <div v-else class="cloud-feed" style="margin-top:0;">
        <div v-for="c in state.cloudLogs" :key="c.id" class="cloud-item">
          <div class="card-head-row">
            <strong>[{{ c.protocol }} · {{ c.direction === 'UP' ? '设备上云 ↑' : '云端下发 ↓' }}] {{ c.valueLabel }}</strong>
            <small>{{ c.timestamp }} · {{ c.topic }}</small>
          </div>
          <code>{{ c.payload }}</code>
        </div>
      </div>
    </div>
  </div>
</template>
