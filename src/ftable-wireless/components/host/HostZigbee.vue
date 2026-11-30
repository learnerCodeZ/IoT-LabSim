<script setup lang="ts">
import { computed, ref } from 'vue'
import type { WirelessBenchSnapshot, WirelessSimulator } from '../../core/simulator'

const props = defineProps<{
  sim: WirelessSimulator
  state: WirelessBenchSnapshot
  expId: string
}>()

const msgText = ref('ZigBee_Hello_ZStack')
const lastFeedback = ref<{ ok: boolean; text: string } | null>(null)

const coordNode = computed(() => props.state.zigbee.nodes[0])
const routerNode = computed(() => props.state.zigbee.nodes[1])
const endNode = computed(() => props.state.zigbee.nodes[2])

function run(res: { ok: boolean; message: string }) {
  lastFeedback.value = { ok: res.ok, text: res.message }
}
</script>

<template>
  <div class="host-panel">
    <div v-if="lastFeedback" class="feedback-bar" :class="lastFeedback.ok ? 'ok' : 'err'">
      {{ lastFeedback.text }}
    </div>

    <!-- 3.1 ~ 3.2 & 3.4 建网、入网与实时星状/树状拓扑图 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>ZigBee Z-Stack 自组织组网与实时拓扑 (3.1 ~ 3.2 / 3.4)</h3>
          <p class="panel-desc">协调器建立 PAN 网络，Router/EndDevice 入网上报 6B 心跳 FF [Loc] [Par] [ID]。</p>
        </div>
        <span class="status-pill" :class="state.zigbee.networkFormed ? 'ok' : ''">
          PAN 0x{{ state.zigbee.panId.toString(16).toUpperCase() }} · CH {{ state.zigbee.channel }}
        </span>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-primary" @click="run(sim.zigbeeFormNetwork())">1. 启动协调器建网</button>
        <button type="button" class="btn-primary" @click="run(sim.zigbeeJoinNodes())">2. 节点入网并上报 6B 心跳</button>
        <button
          type="button"
          :class="state.zigbee.topologyMode === 'star' ? 'btn-primary' : 'btn-ghost'"
          @click="run(sim.zigbeeSetTopology('star'))"
        >
          星状拓扑
        </button>
        <button
          type="button"
          :class="state.zigbee.topologyMode === 'tree' ? 'btn-primary' : 'btn-ghost'"
          @click="run(sim.zigbeeSetTopology('tree'))"
        >
          树状多跳拓扑
        </button>
      </div>

      <!-- 实时网络拓扑 SVG -->
      <svg viewBox="0 0 420 138" class="topo-svg" style="margin-top:8px;">
        <!-- 连线：Coord <-> Router -->
        <line
          v-if="coordNode.joined && routerNode.joined"
          x1="90" y1="68" x2="225" y2="42"
          stroke="#0d9488" stroke-width="2.5" stroke-dasharray="5 3"
        />
        <!-- 连线：EndDevice -> Coord (星状) 或 Router (树状) -->
        <line
          v-if="coordNode.joined && endNode.joined"
          :x1="state.zigbee.topologyMode === 'tree' && routerNode.joined ? 225 : 90"
          :y1="state.zigbee.topologyMode === 'tree' && routerNode.joined ? 42 : 68"
          x2="345" y2="92"
          stroke="#10b981" stroke-width="2.5" stroke-dasharray="5 3"
        />
        <!-- Coordinator -->
        <g transform="translate(90, 68)">
          <circle r="24" :fill="coordNode.joined ? '#0d9488' : '#94a3b8'" />
          <text y="-2" text-anchor="middle" fill="#fff" font-size="10" font-weight="700">Coord</text>
          <text y="11" text-anchor="middle" fill="#ccfbf1" font-size="9">0x0000</text>
        </g>
        <!-- Router (Sensor I) -->
        <g transform="translate(225, 42)">
          <circle r="22" :fill="routerNode.joined ? '#059669' : '#cbd5e1'" />
          <text y="-2" text-anchor="middle" fill="#fff" font-size="9.5" font-weight="700">Router I</text>
          <text y="10" text-anchor="middle" fill="#ecfdf5" font-size="8.5">{{ routerNode.shortAddr }}</text>
        </g>
        <!-- EndDevice (Sensor II) -->
        <g transform="translate(345, 92)">
          <circle r="22" :fill="endNode.joined ? '#2563eb' : '#cbd5e1'" />
          <text y="-2" text-anchor="middle" fill="#fff" font-size="9.5" font-weight="700">EndDev II</text>
          <text y="10" text-anchor="middle" fill="#dbeafe" font-size="8.5">{{ endNode.shortAddr }}</text>
        </g>
        <text x="12" y="128" fill="#64748b" font-size="10">
          拓扑模式：{{ state.zigbee.topologyMode === 'star' ? '星状（双节点直连 0x0000）' : '树状多跳（EndDev II 经 Router I 0x143E 转发）' }}
        </text>
      </svg>
    </div>

    <!-- 3.3 / 3.5 / 3.6 广播、组播、绑定与串口收发 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>广播 / 组播 (3.3)、APS 绑定 (3.5) 与串口收发 (3.6)</h3>
          <p class="panel-desc">对比 0xFFFF 全网广播与 Group 0x0001 组播，支持动态进出组播组与 APS 绑定传输。</p>
        </div>
      </div>

      <div class="btn-row" style="margin-top:6px;">
        <button type="button" class="btn-ghost" @click="sim.zigbeeToggleGroup('cc2530SensorI')">
          节点 I Group1: {{ routerNode.inGroup1 ? '组内 ✓' : '已退出' }}
        </button>
        <button type="button" class="btn-ghost" @click="sim.zigbeeToggleGroup('cc2530SensorII')">
          节点 II Group1: {{ endNode.inGroup1 ? '组内 ✓' : '已退出' }}
        </button>
        <button type="button" class="btn-ghost" @click="run(sim.zigbeeBindNodes())">
          {{ state.zigbee.boundPair ? '● 已建 APS 绑定' : '建立 APS 绑定 (3.5)' }}
        </button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <input v-model="msgText" type="text" style="flex:1;" placeholder="输入无线消息..." />
      </div>
      <div class="btn-row" style="margin-top:6px;">
        <button type="button" class="btn-primary" @click="run(sim.zigbeeSendMessage('broadcast', msgText))">广播 0xFFFF</button>
        <button type="button" class="btn-ghost" @click="run(sim.zigbeeSendMessage('multicast', msgText))">组播 0x0001</button>
        <button type="button" class="btn-ghost" @click="run(sim.zigbeeSendMessage('bind', msgText))">绑定传输 (3.5)</button>
        <button type="button" class="btn-ghost" @click="run(sim.zigbeeSendMessage('uart', msgText))">串口透传 (3.6)</button>
      </div>
    </div>

    <!-- 3.7 ~ 3.8 综合实验：温湿度无线采集 & 声光无线控制 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>★ 综合实验：温湿度采集 (3.7) 与声光无线控制 (3.8)</h3>
          <p class="panel-desc">CC2530 节点 I 无线回传温湿度至协调器；协调器无线开关节点 II 的 LED 与蜂鸣器。</p>
        </div>
        <span class="status-pill ok">
          {{ state.zigbee.lastTempC !== null ? `${state.zigbee.lastTempC.toFixed(1)}℃ / ${state.zigbee.lastHumiPct?.toFixed(1)}%` : '待采集' }}
        </span>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-primary" @click="run(sim.zigbeeCollectTempHumi())">🌡 采集温湿度并回传协调器 (3.7)</button>
        <button type="button" class="btn-ghost" @click="run(sim.zigbeeControlAlarm(true, true))">🔔 打开节点 II 声光报警 (3.8)</button>
        <button type="button" class="btn-ghost" @click="run(sim.zigbeeControlAlarm(false, false))">🔕 关闭声光报警</button>
      </div>
    </div>
  </div>
</template>
