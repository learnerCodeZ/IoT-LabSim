<script setup lang="ts">
import { computed, ref } from 'vue'
import type { WirelessBenchSnapshot, WirelessSimulator } from '../../core/simulator'

const props = defineProps<{
  sim: WirelessSimulator
  state: WirelessBenchSnapshot
  expId: string
}>()

const atInput = ref('AT')
const udpHex = ref('48656C6C6F4E42')
const cloudAngle = ref(90)
const lastFeedback = ref<{ ok: boolean; text: string } | null>(null)

const recentNbCloud = computed(() => props.state.cloudLogs.filter((c) => c.protocol === 'CoAP' || c.protocol === 'UDP').slice(0, 4))

function run(res: { ok: boolean; message: string }) {
  lastFeedback.value = { ok: res.ok, text: res.message }
}

function sendUdpSample() {
  const cfg = props.state.modules.nbiot.firmwareConfig
  const clean = udpHex.value.replace(/[^0-9a-fA-F]/g, '')
  const byteLen = Math.floor(clean.length / 2)
  run(props.sim.nbiotSendAt(`AT+NSOST=0,${cfg.cloudIp},${cfg.cloudPort},${byteLen},${clean}`))
}

function configureScrambling() {
  props.sim.nbiotSendAt('AT+CFUN=0')
  props.sim.nbiotSendAt('AT+NCONFIG=CR_0354_0338_SCRAMBLING,TRUE')
  props.sim.nbiotSendAt('AT+NCONFIG=CR_0859_SI_AVOID,TRUE')
  run(props.sim.nbiotSendAt('AT+NRB'))
}
</script>

<template>
  <div class="host-panel">
    <div v-if="lastFeedback" class="feedback-bar" :class="lastFeedback.ok ? 'ok' : 'err'">
      {{ lastFeedback.text }}
    </div>

    <!-- 5.1 ~ 5.4 AT交互 / 信号强度 / 扰码配置 / 开机入网 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>NB-IoT BC95-B5 AT 诊断、扰码配置与入网 (5.1 ~ 5.4)</h3>
          <p class="panel-desc">USART2 9600 bps 驱动移远 BC95-B5，支持 CSQ/NUESTATS 深度覆盖检测与电信 Band5 入网。</p>
        </div>
        <span class="status-pill" :class="state.nbiot.registered ? 'ok' : ''">
          {{ state.nbiot.registered ? `已入网 ${state.nbiot.ipAddr}` : '未附着核心网' }}
        </span>
      </div>

      <div class="metric-grid">
        <div class="metric-box"><small>CSQ (0~31)</small><strong>{{ state.antennas.gsm ? state.nbiot.csq : 99 }}</strong></div>
        <div class="metric-box"><small>RSRP</small><strong>{{ state.antennas.gsm ? state.nbiot.rsrp : -140 }} dBm</strong></div>
        <div class="metric-box"><small>SNR</small><strong>{{ state.nbiot.snr }} dB</strong></div>
        <div class="metric-box"><small>覆盖等级 ECL</small><strong>Level {{ state.nbiot.ecl }}</strong></div>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-ghost" @click="run(sim.nbiotSendAt('AT'))">AT</button>
        <button type="button" class="btn-ghost" @click="run(sim.nbiotSendAt('AT+CGSN=1'))">IMEI (CGSN)</button>
        <button type="button" class="btn-ghost" @click="run(sim.nbiotSendAt('AT+CIMI'))">IMSI 读卡</button>
        <button type="button" class="btn-ghost" @click="run(sim.nbiotSendAt('AT+CSQ'))">查信号 CSQ</button>
        <button type="button" class="btn-ghost" @click="run(sim.nbiotSendAt('AT+NUESTATS'))">NUESTATS</button>
        <button type="button" class="btn-ghost" @click="configureScrambling">扰码配置+NRB (5.3)</button>
        <button type="button" class="btn-primary" @click="run(sim.nbiotQuickAttach())">⚡ 一键开机入网 (5.4)</button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <input v-model="atInput" type="text" style="flex:1;" placeholder="手输 BC95 AT 指令，如 AT+CEREG? / AT+CFUN=0" @keyup.enter="run(sim.nbiotSendAt(atInput))" />
        <button type="button" class="btn-primary" @click="run(sim.nbiotSendAt(atInput))">发送 AT</button>
      </div>
    </div>

    <!-- 5.5 UDP 发送 & 5.6 ~ 5.8 CoAP 云平台闭环 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>★ UDP (5.5)、CoAP 接入 (5.6)、温湿度上云 (5.7) 与云端控电机 (5.8)</h3>
          <p class="panel-desc">经 UDP 5683 封装 CoAP Observe / POST JSON，实板收到下行指令后自动回 6000 ACK 防重传。</p>
        </div>
        <span class="status-pill" :class="state.nbiot.coapObserved ? 'ok' : ''">
          {{ state.nbiot.coapObserved ? 'CoAP 云在线' : 'CoAP 未订阅' }}
        </span>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <input v-model="udpHex" type="text" style="flex:1;" placeholder="输入 UDP HEX 数据 (如 48656C6C6F)" />
        <button type="button" class="btn-ghost" @click="run(sim.nbiotSendAt('AT+NSOCR=DGRAM,17,5683,1'))">创建 Socket</button>
        <button type="button" class="btn-ghost" @click="sendUdpSample">AT+NSOST 发 UDP (5.5)</button>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-primary" @click="run(sim.nbiotCoapSubscribe())">☁ 订阅 CoAP /downstream (5.6)</button>
        <button type="button" class="btn-primary" @click="run(sim.nbiotCoapUploadTempHumi(true))">🌡 采 RS485 温湿度 CoAP 上云 (5.7)</button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <label style="width:140px;">
          <span>云端下发角度 (°)</span>
          <input v-model.number="cloudAngle" type="number" min="-360" max="360" step="30" />
        </label>
        <div style="display:flex;align-items:flex-end;gap:6px;flex:1;">
          <button type="button" class="btn-primary" @click="run(sim.nbiotCloudControlStepper(cloudAngle))">
            ☁→⚙ 云端下发控制步进电机 (5.8)
          </button>
          <button type="button" class="btn-ghost" @click="run(sim.nbiotCloudControlStepper(-90))">逆转 -90°</button>
        </div>
      </div>

      <!-- 虚拟泛太物联网云平台实时卡片 -->
      <div v-if="recentNbCloud.length" class="cloud-feed">
        <strong style="font-size:11.5px;color:#0369a1;">☁ 虚拟泛太云平台 · CoAP/UDP 实时遥测与指令流</strong>
        <div v-for="item in recentNbCloud" :key="item.id" class="cloud-item">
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
