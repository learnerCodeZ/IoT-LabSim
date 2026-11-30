<script setup lang="ts">
import { computed, ref } from 'vue'
import type { WirelessBenchSnapshot, WirelessSimulator } from '../../core/simulator'

const props = defineProps<{
  sim: WirelessSimulator
  state: WirelessBenchSnapshot
  expId: string
}>()

const atInput = ref('AT+CPIN?')
const sendText = ref('Hello_EC20_4G_Cloud')
const cloudAngle = ref(120)
const lastFeedback = ref<{ ok: boolean; text: string } | null>(null)

const recent4gCloud = computed(() => props.state.cloudLogs.filter((c) => c.protocol === 'TCP' || c.protocol === 'UDP').slice(0, 4))

function run(res: { ok: boolean; message: string }) {
  lastFeedback.value = { ok: res.ok, text: res.message }
}

function openSocket(proto: 'TCP' | 'UDP') {
  const cfg = props.state.modules.lte4g.firmwareConfig
  run(props.sim.lte4gSendAt(`AT+QIOPEN=1,0,"${proto}","${cfg.cloudIp}",${cfg.cloudPort},0,1`))
}
</script>

<template>
  <div class="host-panel">
    <div v-if="lastFeedback" class="feedback-bar" :class="lastFeedback.ok ? 'ok' : 'err'">
      {{ lastFeedback.text }}
    </div>

    <!-- 6.1 ~ 6.2 EC20 AT 测试与开机入网 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>4G Quectel EC20 AT 测试与开机入网 (6.1 ~ 6.2)</h3>
          <p class="panel-desc">USART2 115200 bps 驱动移远 EC20 R2.1，执行 CPIN? -> CREG?/CGREG? -> QIACT=1 激活 LTE 数据。</p>
        </div>
        <span class="status-pill" :class="state.lte4g.pdpActive ? 'ok' : ''">
          {{ state.lte4g.pdpActive ? `LTE 在线 ${state.lte4g.ipAddr}` : '未入网' }}
        </span>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-ghost" @click="run(sim.lte4gSendAt('AT'))">AT</button>
        <button type="button" class="btn-ghost" @click="run(sim.lte4gSendAt('ATI'))">型号 ATI</button>
        <button type="button" class="btn-ghost" @click="run(sim.lte4gSendAt('AT+CPIN?'))">查卡 CPIN?</button>
        <button type="button" class="btn-ghost" @click="run(sim.lte4gSendAt('AT+CSQ'))">信号 CSQ</button>
        <button type="button" class="btn-ghost" @click="run(sim.lte4gSendAt('AT+CREG?'))">CREG?</button>
        <button type="button" class="btn-ghost" @click="run(sim.lte4gSendAt('AT+QIACT=1'))">激活 PDP</button>
        <button type="button" class="btn-primary" @click="run(sim.lte4gQuickAttach('TCP'))">⚡ 一键 4G 入网并建 TCP</button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <input v-model="atInput" type="text" style="flex:1;" placeholder="手输 EC20 AT 指令..." @keyup.enter="run(sim.lte4gSendAt(atInput))" />
        <button type="button" class="btn-primary" @click="run(sim.lte4gSendAt(atInput))">发送 AT</button>
      </div>
    </div>

    <!-- 6.3 ~ 6.6 TCP / UDP 建链、温湿度上云与云端步进电机控制 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>★ TCP/UDP (6.3~6.4)、温湿度 JSON 上云 (6.5) 与云端控电机 (6.6)</h3>
          <p class="panel-desc">携带 LTE4G.h 中 deviceID 与 FT_KEY 经 TCP 上传 JSON，并由 Json_Sys() 解析云端下行电机命令。</p>
        </div>
        <span class="status-pill" :class="state.lte4g.socketOpen ? 'ok' : ''">
          {{ state.lte4g.socketOpen ? `${state.lte4g.socketProto} 已连通` : 'Socket 关闭' }}
        </span>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-ghost" @click="openSocket('TCP')">建立 TCP 连接 (6.3)</button>
        <button type="button" class="btn-ghost" @click="openSocket('UDP')">建立 UDP 连接 (6.4)</button>
        <button type="button" class="btn-ghost" @click="run(sim.lte4gSendAt('AT+QICLOSE=0'))">关闭 Socket</button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <input v-model="sendText" type="text" style="flex:1;" placeholder="输入 TCP/UDP 测试文本..." />
        <button type="button" class="btn-primary" @click="run(sim.lte4gSendText(sendText))">AT+QISEND 发送</button>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-primary" @click="run(sim.lte4gUploadTempHumi())">🌡 采 RS485 温湿度 4G 上云 (6.5)</button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <label style="width:140px;">
          <span>云端下发角度 (°)</span>
          <input v-model.number="cloudAngle" type="number" min="-360" max="360" step="30" />
        </label>
        <div style="display:flex;align-items:flex-end;gap:6px;flex:1;">
          <button type="button" class="btn-primary" @click="run(sim.lte4gCloudControlStepper(cloudAngle))">
            ☁→⚙ 4G 云端控制步进电机 (6.6)
          </button>
          <button type="button" class="btn-ghost" @click="run(sim.lte4gCloudControlStepper(-120))">逆转 -120°</button>
        </div>
      </div>

      <!-- 虚拟泛太云平台实时卡片 -->
      <div v-if="recent4gCloud.length" class="cloud-feed">
        <strong style="font-size:11.5px;color:#0369a1;">☁ 虚拟泛太云平台 · 4G LTE (TCP/UDP) 实时报文</strong>
        <div v-for="item in recent4gCloud" :key="item.id" class="cloud-item">
          <div class="card-head-row">
            <strong>{{ item.direction === 'UP' ? '↑ 设备上云' : '↓ 云端下发' }} · {{ item.valueLabel }}</strong>
            <small>{{ item.timestamp }} · {{ item.topic }}</small>
          </div>
          <code>{{ item.payload }}</code>
        </div>
      </div>
    </div>
  </div>
</template>
