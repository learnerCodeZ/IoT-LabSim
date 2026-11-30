<script setup lang="ts">
import { ref } from 'vue'
import type { WirelessBenchSnapshot, WirelessSimulator } from '../../core/simulator'

const props = defineProps<{
  sim: WirelessSimulator
  state: WirelessBenchSnapshot
  expId: string
}>()

const atInput = ref('AT')
const apSsid = ref('FT_ESP8266_AP')
const apPwd = ref('12345678')
const apCh = ref(11)
const socketText = ref('Hello_FTable_WiFi')
const lastFeedback = ref<{ ok: boolean; text: string } | null>(null)

function run(res: { ok: boolean; message: string }) {
  lastFeedback.value = { ok: res.ok, text: res.message }
}
</script>

<template>
  <div class="host-panel">
    <div v-if="lastFeedback" class="feedback-bar" :class="lastFeedback.ok ? 'ok' : 'err'">
      {{ lastFeedback.text }}
    </div>

    <!-- 1.1 ~ 1.3 ESP8266 AT 与模式/热点/RSSI 扫描 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>WiFi ESP8266 AT 指令与 STA+AP 配置 (1.1 ~ 1.3)</h3>
          <p class="panel-desc">USART2 115200 bps AT 交互，支持 CWMODE、CWSAP、CWJAP 与 CWLAP 信号强度扫描。</p>
        </div>
        <span class="status-pill ok">CWMODE={{ state.wifi.mode }}</span>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendAt('AT'))">AT 测试</button>
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendAt('AT+RST'))">AT+RST 重启</button>
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendAt('AT+CWMODE=1'))">STA (1)</button>
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendAt('AT+CWMODE=2'))">AP (2)</button>
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendAt('AT+CWMODE=3'))">STA+AP (3)</button>
        <button type="button" class="btn-primary" @click="run(sim.wifiSendAt('AT+CWLAP'))">📶 扫描 RSSI (CWLAP)</button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <label style="flex:1;">
          <span>热点 SSID</span>
          <input v-model="apSsid" type="text" />
        </label>
        <label style="flex:1;">
          <span>热点密码 (≥8位)</span>
          <input v-model="apPwd" type="text" />
        </label>
        <label style="width:74px;">
          <span>信道</span>
          <input v-model.number="apCh" type="number" min="1" max="13" />
        </label>
      </div>
      <div class="btn-row" style="margin-top:6px;">
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendAt(`AT+CWSAP=&quot;${apSsid}&quot;,&quot;${apPwd}&quot;,${apCh},3`, 'wifiI'))">
          创建热点 (AT+CWSAP)
        </button>
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendAt(`AT+CWJAP=&quot;${apSsid}&quot;,&quot;${apPwd}&quot;`, 'wifiII'))">
          STA 加入热点 (AT+CWJAP)
        </button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <input v-model="atInput" type="text" placeholder="手输 AT 指令，如 AT+CIPSTATUS" style="flex:1;" @keyup.enter="run(sim.wifiSendAt(atInput))" />
        <button type="button" class="btn-primary" @click="run(sim.wifiSendAt(atInput))">发送 AT</button>
      </div>

      <!-- RSSI 扫描结果可视条 -->
      <div v-if="state.wifi.scanResults.length" style="margin-top:8px;font-size:11.5px;">
        <div
          v-for="ap in state.wifi.scanResults"
          :key="ap.mac"
          style="display:flex;align-items:center;justify-content:space-between;padding:4px 6px;border-bottom:1px solid #e2e8f0;"
        >
          <span><strong>{{ ap.ssid }}</strong> <small style="color:#64748b;">Ch{{ ap.channel }} · {{ ap.mac }}</small></span>
          <span>
            <span class="rssi-bar-track"><span class="rssi-bar-fill" :style="{ width: Math.max(12, 100 + ap.rssi) + '%' }"></span></span>
            <strong style="margin-left:6px;">{{ ap.rssi }} dBm</strong>
          </span>
        </div>
      </div>
    </div>

    <!-- 1.4 ~ 1.6 TCP Server / Client 与双板 Socket 双向通信 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>Socket 服务端 / 客户端与双板通信 (1.4 ~ 1.6)</h3>
          <p class="panel-desc">HOST 开启 CIPMUX=1 + CIPSERVER=1,8080，SLAVE 经 CIPSTART 连入实现双向收发。</p>
        </div>
        <span class="status-pill" :class="state.wifi.clientConnected ? 'ok' : ''">
          {{ state.wifi.clientConnected ? 'TCP 已连通' : state.wifi.serverOpen ? 'Server 监听中' : '未建链' }}
        </span>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendAt('AT+CIPMUX=1', 'wifiI'))">1. CIPMUX=1</button>
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendAt('AT+CIPSERVER=1,8080', 'wifiI'))">2. 启动服务端 8080</button>
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendAt('AT+CIPSTART=&quot;TCP&quot;,&quot;192.168.4.1&quot;,8080', 'wifiII'))">3. 客户端 TCP 连接</button>
        <button type="button" class="btn-primary" @click="run(sim.wifiQuickLinkDual())">⚡ 一键建立双板 Socket 链路</button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <input v-model="socketText" type="text" style="flex:1;" placeholder="输入无线 Socket 报文..." />
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendSocketMsg('wifiI', socketText))">HOST → SLAVE</button>
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendSocketMsg('wifiII', socketText))">SLAVE → HOST</button>
      </div>
    </div>

    <!-- 1.7 ★综合：光照无线采集与 D6 远程控制 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>★ 实验 1.7：WiFi 光照无线采集与 D6 远程控灯</h3>
          <p class="panel-desc">SLAVE 经 RS485 发送 0x04 0x47 采集传感器光照并无线回传，HOST 下发 D6=ON/OFF 控灯。</p>
        </div>
        <span class="status-pill ok">
          光照 {{ state.wifi.lastLightLux ?? '--' }} Lux · D6 {{ state.modules.wifiII.leds.d6 ? 'ON' : 'OFF' }}
        </span>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-primary" @click="run(sim.wifiCollectLight())">☀ 采集光照并无线回传 (0x04 0x47)</button>
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendSocketMsg('wifiI', 'D6=ON'))">💡 下发 D6=ON 开灯</button>
        <button type="button" class="btn-ghost" @click="run(sim.wifiSendSocketMsg('wifiI', 'D6=OFF'))">🌑 下发 D6=OFF 关灯</button>
      </div>
    </div>
  </div>
</template>
