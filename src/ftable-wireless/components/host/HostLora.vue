<script setup lang="ts">
import { computed, ref } from 'vue'
import type { WirelessBenchSnapshot, WirelessSimulator } from '../../core/simulator'

const props = defineProps<{
  sim: WirelessSimulator
  state: WirelessBenchSnapshot
  expId: string
}>()

const hostFreqInput = ref(props.state.lora.hostFreqKhz)
const slaveFreqInput = ref(props.state.lora.slaveFreqKhz)
const cmdInput = ref('D6=ON')
const appendCrlf = ref(false)
const motorAngle = ref(180)
const lastFeedback = ref<{ ok: boolean; text: string } | null>(null)

const freqMatched = computed(() => props.state.lora.hostFreqKhz === props.state.lora.slaveFreqKhz)

function run(res: { ok: boolean; message: string }) {
  lastFeedback.value = { ok: res.ok, text: res.message }
}
</script>

<template>
  <div class="host-panel">
    <div v-if="lastFeedback" class="feedback-bar" :class="lastFeedback.ok ? 'ok' : 'err'">
      {{ lastFeedback.text }}
    </div>

    <!-- 4.1 门思 UM402 433MHz 频点参数配置 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>LoRa 门思 UM402 参数配置 (4.1)</h3>
          <p class="panel-desc">SETA=1, SETB=1 发送 23B Tab_LORA_SET 写入频点 (420000~500000 kHz)，收到 0x24 回码切回透传。</p>
        </div>
        <span class="status-pill" :class="freqMatched ? 'ok' : 'err'">
          {{ freqMatched ? `同频 ${state.lora.hostFreqKhz} kHz ✓` : `频点失配 ${state.lora.hostFreqKhz} ≠ ${state.lora.slaveFreqKhz}` }}
        </span>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <label style="flex:1;">
          <span>LoRa 模块 I (HOST) 频率 kHz</span>
          <input v-model.number="hostFreqInput" type="number" min="420000" max="500000" step="1000" />
        </label>
        <div style="display:flex;align-items:flex-end;">
          <button type="button" class="btn-primary" @click="run(sim.loraWriteConfig('loraI', hostFreqInput))">写入 HOST 参数</button>
        </div>
      </div>

      <div class="form-row" style="margin-top:6px;">
        <label style="flex:1;">
          <span>LoRa 模块 II (SLAVE) 频率 kHz</span>
          <input v-model.number="slaveFreqInput" type="number" min="420000" max="500000" step="1000" />
        </label>
        <div style="display:flex;align-items:flex-end;">
          <button type="button" class="btn-ghost" @click="run(sim.loraWriteConfig('loraII', slaveFreqInput))">写入 SLAVE 参数</button>
        </div>
      </div>

      <div v-if="state.lora.lastConfigAckHex" style="margin-top:6px;font-size:11px;color:#475569;">
        最近 0x24 配置回码：<code>{{ state.lora.lastConfigAckHex }}</code>
      </div>
    </div>

    <!-- 4.2 点对点无线通信（含实板 \r\n 坑点复现） -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>LoRa 点对点通信：远程控灯与按键回传 (4.2)</h3>
          <p class="panel-desc">实板严格要求<strong>不要勾选发送新行 (\r\n)</strong>！校验通过回复 Command format OK. 并控制从机 D6/D7。</p>
        </div>
        <span class="status-pill">
          D6:{{ state.modules.loraII.leds.d6 ? 'ON' : 'OFF' }} · D7:{{ state.modules.loraII.leds.d7 ? 'ON' : 'OFF' }}
        </span>
      </div>

      <div class="form-row" style="margin-top:8px;align-items:center;">
        <input v-model="cmdInput" type="text" style="flex:1;" placeholder="输入 D6=ON / D7=OFF 或角度" />
        <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;white-space:nowrap;">
          <input v-model="appendCrlf" type="checkbox" /> 附加 \r\n (实板会报错!)
        </label>
        <button type="button" class="btn-primary" @click="run(sim.loraSendHostCommand(cmdInput, appendCrlf))">发送指令</button>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-ghost" @click="run(sim.loraSendHostCommand('D6=ON', appendCrlf))">💡 D6=ON</button>
        <button type="button" class="btn-ghost" @click="run(sim.loraSendHostCommand('D6=OFF', appendCrlf))">🌑 D6=OFF</button>
        <button type="button" class="btn-ghost" @click="run(sim.loraSendHostCommand('D7=ON', appendCrlf))">💡 D7=ON</button>
        <button type="button" class="btn-ghost" @click="run(sim.loraSendHostCommand('D7=OFF', appendCrlf))">🌑 D7=OFF</button>
        <button type="button" class="btn-ghost" @click="run(sim.pressBoardKey('loraII', 1))">🔘 模拟按从机 KEY1</button>
        <button type="button" class="btn-ghost" @click="run(sim.pressBoardKey('loraII', 2))">🔘 模拟按从机 KEY2</button>
      </div>
    </div>

    <!-- 4.3 & 4.4 综合实验：温湿度无线采集 + 步进电机无线控制 -->
    <div class="panel-card">
      <div class="card-head-row">
        <div>
          <h3>★ 综合实验：温湿度无线采集 (4.3) 与步进电机无线控制 (4.4)</h3>
          <p class="panel-desc">从机 RS485 采集温湿度传回主机 OLED；主机发 -360~360 角度经 433MHz 驱动从机步进电机 (0x06 0x59)。</p>
        </div>
        <span class="status-pill ok">
          {{ state.lora.lastTempC !== null ? `${state.lora.lastTempC.toFixed(1)}℃ / ${state.lora.lastHumiPct?.toFixed(1)}%` : '待采集' }}
        </span>
      </div>

      <div class="btn-row" style="margin-top:8px;">
        <button type="button" class="btn-primary" @click="run(sim.loraCollectTempHumi())">🌡 触发 LoRa 温湿度采集 (4.3)</button>
      </div>

      <div class="form-row" style="margin-top:8px;">
        <label style="width:150px;">
          <span>旋转角度 (-360 ~ 360)</span>
          <input v-model.number="motorAngle" type="number" min="-360" max="360" step="30" />
        </label>
        <div style="display:flex;align-items:flex-end;gap:6px;flex:1;">
          <button type="button" class="btn-primary" @click="run(sim.loraSendHostCommand(String(motorAngle), appendCrlf))">
            ⚙ 无线驱动步进电机 (4.4)
          </button>
          <button type="button" class="btn-ghost" @click="run(sim.loraSendHostCommand('-180', appendCrlf))">逆转 -180°</button>
          <button type="button" class="btn-ghost" @click="run(sim.loraSendHostCommand('0', appendCrlf))">停止 (0°)</button>
        </div>
      </div>
    </div>
  </div>
</template>
