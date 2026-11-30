<script setup lang="ts">
import { ref } from 'vue'
import type { WirelessBenchSnapshot, WirelessSimulator } from '../../core/simulator'

const props = defineProps<{
  sim: WirelessSimulator
  state: WirelessBenchSnapshot
  expId: string
}>()

const oledL1 = ref('SeaIOT CC2541')
const oledL2 = ref('OSAL OLED Test')
const oledL3 = ref('I2C:P1_2/P2_0')
const oledL4 = ref('Value: 2026')

const aesPlain = ref('SeaIOT_BLE_2026')
const aesEncKey = ref('0123456789ABCDEF')
const aesDecKey = ref('0123456789ABCDEF')
const aesDecResult = ref('')

const bleText = ref('Hello_BLE_Char6')
const motorAngle = ref(180)
const lastFeedback = ref<{ ok: boolean; text: string } | null>(null)

function run(res: { ok: boolean; message: string }) {
  lastFeedback.value = { ok: res.ok, text: res.message }
}

function doEncrypt() {
  const res = props.sim.bleAesEncrypt(aesPlain.value, aesEncKey.value)
  run(res)
}

function doDecrypt(wrongKey = false) {
  const key = wrongKey ? 'FFFFFFFFFFFFFFFF' : aesDecKey.value
  const res = props.sim.bleAesDecrypt(props.state.ble.lastCipherHex, key)
  aesDecResult.value = res.output
  run(res)
}
</script>

<template>
  <div class="host-panel">
    <div v-if="lastFeedback" class="feedback-bar" :class="lastFeedback.ok ? 'ok' : 'err'">
      {{ lastFeedback.text }}
    </div>

    <!-- 2.1 ~ 2.4 OSAL 协议栈 / OLED / 按键 / 双任务调度 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>CC2541 OSAL 协议栈、OLED、按键与多任务 (2.1 ~ 2.4)</h3>
          <p class="panel-desc">协作式任务表调度、I2C OLED 刷新、KEY1~3 捕获及 LED1 + sum 1s 双定时任务。</p>
        </div>
        <span class="status-pill ok">sum={{ state.ble.osalSumValue }} · 按键 {{ state.ble.lastKeyPressed }}</span>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-ghost" @click="run(sim.bleQueryOsalTasks())">查询 OSAL 任务表 (2.1)</button>
        <button type="button" class="btn-ghost" @click="run(sim.pressBoardKey('bleI', 1))">按下 KEY1</button>
        <button type="button" class="btn-ghost" @click="run(sim.pressBoardKey('bleI', 2))">按下 KEY2</button>
        <button type="button" class="btn-ghost" @click="run(sim.pressBoardKey('bleI', 3))">按下 KEY3</button>
        <button
          type="button"
          class="btn-primary"
          @click="run(sim.bleSetDualTasks(!state.ble.osalDualRunning))"
        >
          {{ state.ble.osalDualRunning ? '⏹ 停止双任务 (2.4)' : '▶ 启动 LED1+sum 双任务 (2.4)' }}
        </button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <input v-model="oledL1" type="text" placeholder="Line 1" style="flex:1;" />
        <input v-model="oledL2" type="text" placeholder="Line 2" style="flex:1;" />
        <button type="button" class="btn-ghost" @click="run(sim.bleUpdateOled([oledL1, oledL2, oledL3, oledL4]))">
          HalLcdWriteString 刷新 OLED (2.2)
        </button>
      </div>
    </div>

    <!-- 2.5 CC2541 硬件 AES-128 加解密 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>OSAL 硬件 AES-128 数据加解密实验 (2.5)</h3>
          <p class="panel-desc">对比正确 16B 密钥与错误密钥解密输出，直观观察 AES 雪崩效应。</p>
        </div>
      </div>
      <div class="form-row" style="margin-top:6px;">
        <label style="flex:1;">
          <span>明文 (≤16B)</span>
          <input v-model="aesPlain" type="text" maxlength="16" />
        </label>
        <label style="flex:1;">
          <span>16B 密钥</span>
          <input v-model="aesEncKey" type="text" maxlength="16" @input="aesDecKey = aesEncKey" />
        </label>
      </div>
      <div class="btn-row" style="margin-top:6px;">
        <button type="button" class="btn-primary" @click="doEncrypt">🔒 AES-128 加密</button>
        <button type="button" class="btn-ghost" @click="doDecrypt(false)">🔓 正确密钥解密</button>
        <button type="button" class="btn-ghost" @click="doDecrypt(true)">⚠ 错误密钥解密对比</button>
      </div>
      <div v-if="state.ble.lastCipherHex" style="margin-top:6px;font-size:11.5px;">
        <div>密文 HEX：<code>{{ state.ble.lastCipherHex }}</code></div>
        <div v-if="aesDecResult">解密还原：<strong>{{ aesDecResult }}</strong></div>
      </div>
    </div>

    <!-- 2.6 ~ 2.8 BLE 透传、20B 分包温湿度采集 & 步进电机无线控制 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>★ BLE 主从透传 (2.6)、温湿度采集 (2.7) 与电机控制 (2.8)</h3>
          <p class="panel-desc">Central 扫描连接 Peripheral 并开启 Char6 Notify，21B 泛太帧拆成 2 个 20B 分包传输。</p>
        </div>
        <span class="status-pill" :class="state.ble.connected ? 'ok' : ''">
          {{ state.ble.connected ? 'BLE 已连接 (Char6 Notify)' : '未配对' }}
        </span>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-primary" @click="run(sim.bleConnectPair())">🔗 扫描并建立 BLE 连接</button>
        <button type="button" class="btn-ghost" @click="run(sim.bleCollectTempHumi())">🌡 20B 分包采集温湿度 (2.7)</button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <input v-model="bleText" type="text" style="flex:1;" placeholder="输入透传内容..." />
        <button type="button" class="btn-ghost" @click="run(sim.blePassthrough('bleI', bleText))">主机 → 从机</button>
        <button type="button" class="btn-ghost" @click="run(sim.blePassthrough('bleII', bleText))">从机 → 主机</button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <label style="width:140px;">
          <span>步进电机角度 (-360~360)</span>
          <input v-model.number="motorAngle" type="number" min="-360" max="360" step="30" />
        </label>
        <div style="display:flex;align-items:flex-end;gap:6px;flex:1;">
          <button type="button" class="btn-primary" @click="run(sim.bleDriveStepper(motorAngle))">⚙ 无线驱动步进电机 (2.8)</button>
          <button type="button" class="btn-ghost" @click="run(sim.bleDriveStepper(-90))">逆时针 -90°</button>
        </div>
      </div>

      <div v-if="state.ble.lastSubPackets.length" class="info-callout" style="margin-top:8px;font-size:11px;">
        <strong>实板 BLE 20B 分包详情 ([(total&lt;&lt;4)|seq, rand, 18B]):</strong>
        <div v-for="(p, i) in state.ble.lastSubPackets" :key="i"><code>{{ p }}</code></div>
      </div>
    </div>
  </div>
</template>
