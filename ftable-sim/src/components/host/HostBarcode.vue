<script setup lang="ts">
import { ref } from 'vue'
import { asciiToBytes, uint16ToBytes } from '../../core/protocol'
import type { BenchSnapshot, FTableSimulator } from '../../core/simulator'

const props = defineProps<{
  sim: FTableSimulator
  state: BenchSnapshot
  expId: string
}>()

const lastStatus = ref('等待操作')
const lastOk = ref<boolean | null>(null)
const fwVersionOut = ref('')

const modeCode = ref(5)
const intervalStep = ref(5)
const enable1D = ref(props.state.barcodeEnable1D)
const enable2D = ref(props.state.barcodeEnable2D)

// 5.4 扫码付费
const topupYuan = ref(20)
const payPin = ref('123456')

function applyRes(res: { ok: boolean; message: string; data?: Record<string, unknown> }) {
  lastStatus.value = res.message
  lastOk.value = res.ok
}

function cmdTest() {
  applyRes(props.sim.sendCommand('barcode', 0x0c, 0x17, [0x00]))
}
function cmdVersion() {
  const res = props.sim.sendCommand('barcode', 0x0c, 0x71, [0x00])
  applyRes(res)
  if (res.ok && typeof res.data?.version === 'string') fwVersionOut.value = res.data.version
}
function cmdReset() {
  const res = props.sim.sendCommand('barcode', 0x0c, 0x87, [0x00])
  applyRes(res)
  if (res.ok) {
    enable1D.value = true
    enable2D.value = true
  }
}
function cmdSetMode() {
  applyRes(props.sim.sendCommand('barcode', 0x0c, 0x73, [modeCode.value]))
}
function cmdSetInterval() {
  applyRes(props.sim.sendCommand('barcode', 0x0c, 0x75, [intervalStep.value]))
}
function cmdSetLight(on: boolean) {
  applyRes(props.sim.sendCommand('barcode', 0x0c, 0x77, [on ? 0x01 : 0x00]))
}
function cmdSetCodeTypes() {
  const mask = (enable1D.value ? 1 : 0) | (enable2D.value ? 2 : 0)
  applyRes(props.sim.sendCommand('barcode', 0x0c, 0x79, [mask]))
}
function cmdTopup() {
  const fen = Math.round(topupYuan.value * 100)
  applyRes(props.sim.sendCommand('barcode', 0x0c, 0x7b, uint16ToBytes(fen)))
}
function cmdQueryBalance() {
  applyRes(props.sim.sendCommand('barcode', 0x0c, 0x91, [0x00]))
}
function cmdStartPay() {
  applyRes(props.sim.sendCommand('barcode', 0x0c, 0x81, [0x00]))
}
function cmdConfirmPin() {
  const clean = payPin.value.trim()
  if (clean.length !== 6) {
    applyRes({ ok: false, message: '请输入 6 位数字支付密码（默认 123456）' })
    return
  }
  applyRes(props.sim.sendCommand('barcode', 0x0c, 0x83, asciiToBytes(clean)))
}
</script>

<template>
  <div class="host-body">
    <div class="cmd-strip">
      <button type="button" class="btn-outline" @click="cmdTest">串口测试 (0C 17)</button>
      <button type="button" class="btn-outline" @click="cmdVersion">读取版本 (0C 71)</button>
      <button type="button" class="btn-outline" @click="cmdReset">恢复出厂 (0C 87)</button>
      <span class="antenna-pill" :class="{ on: state.barcodeFillLight }">
        补光灯：{{ state.barcodeFillLight ? '亮' : '灭' }}
      </span>
    </div>

    <!-- 5.1 -->
    <div v-if="expId === 'bc-1'" class="panel-card">
      <h4>实验 5.1 · 智能条码设备串口握手与固件版本读取</h4>
      <div class="big-readout">
        <span>解码引擎版本 (0x0C 0x72)</span>
        <strong>{{ fwVersionOut || '点击上方【读取版本】查询' }}</strong>
      </div>
    </div>

    <!-- 5.2 参数设置 -->
    <div v-else-if="expId === 'bc-2'" class="panel-card">
      <h4>实验 5.2 · 条码识读模式、连续间隔与双白光照明配置</h4>
      <div class="form-grid-2">
        <label>识读模式
          <select v-model.number="modeCode">
            <option :value="1">按键触发模式 (0x01)</option>
            <option :value="2">连续识读模式 (0x02)</option>
            <option :value="3">指令触发模式 (0x03)</option>
            <option :value="5">自动感应模式 (0x05)</option>
          </select>
        </label>
        <label>持续识读间隔：{{ intervalStep * 100 }} ms
          <input v-model.number="intervalStep" type="range" min="1" max="20" />
        </label>
      </div>
      <div class="action-row">
        <button type="button" class="btn-primary" @click="cmdSetMode">设置识读模式 (0C 73)</button>
        <button type="button" class="btn-outline" @click="cmdSetInterval">设置间隔 (0C 75)</button>
        <button type="button" class="btn-primary" @click="cmdSetLight(true)">补光灯开 (0C 77)</button>
        <button type="button" class="btn-outline" @click="cmdSetLight(false)">补光灯关</button>
      </div>
    </div>

    <!-- 5.3 码制选择 -->
    <div v-else-if="expId === 'bc-3'" class="panel-card">
      <h4>实验 5.3 · 条码/二维码码制使能过滤</h4>
      <div class="mode-toggle-line">
        <label><input v-model="enable1D" type="checkbox" /> 使能 一维码（EAN-13 / Code128）</label>
        <label><input v-model="enable2D" type="checkbox" /> 使能 二维码（QR Code）</label>
      </div>
      <div class="action-row">
        <button type="button" class="btn-primary" @click="cmdSetCodeTypes">下发码制设置 (0C 79)</button>
      </div>
      <p class="desc">配置完成后，在左下【交互道具】点击一维码或二维码道具对准扫码头，验证禁用码制不会触发 0x0C 0x8D 上传。</p>
    </div>

    <!-- 5.4 条码识读付费综合实验 -->
    <div v-else-if="expId === 'bc-4'" class="panel-card scenario-card">
      <h4>实验 5.4 · 智能条码扫码收银付费系统</h4>
      <div class="scenario-stage pos-stage">
        <div class="pos-screen">
          <div><span>账户当前余额</span><strong>¥{{ (state.barcodeBalanceFen / 100).toFixed(2) }}</strong></div>
          <div>
            <span>收银台状态</span>
            <strong>
              {{
                state.barcodePendingPayFen > 0
                  ? `待支付 ¥${(state.barcodePendingPayFen / 100).toFixed(2)}`
                  : state.barcodePayWaiting
                    ? '📷 请扫描付款码...'
                    : '就绪'
              }}
            </strong>
          </div>
        </div>
      </div>
      <div class="form-grid-2">
        <label>充值金额 (元)<input v-model.number="topupYuan" type="number" min="1" max="500" /></label>
        <label>6 位支付密码（默认 123456）<input v-model="payPin" type="password" maxlength="6" class="mono-input" /></label>
      </div>
      <div class="action-row">
        <button type="button" class="btn-outline" @click="cmdTopup">1. 充值 (0C 7B)</button>
        <button type="button" class="btn-outline" @click="cmdQueryBalance">2. 查余额 (0C 91)</button>
        <button type="button" class="btn-primary" @click="cmdStartPay">3. 启动付款 (0C 81)</button>
        <button type="button" class="btn-warn" @click="cmdConfirmPin">4. 确认密码扣款 (0C 83)</button>
      </div>
    </div>

    <!-- 最近一次扫码上传结果 -->
    <div class="result-strip" :class="{ ok: Boolean(state.barcodeLastScan) }">
      <span>最新扫码回传 (0x0C 0x8D)：</span>
      <strong v-if="state.barcodeLastScan">
        [{{ state.barcodeLastScan.kind === '1d' ? '1D' : 'QR' }}] {{ state.barcodeLastScan.code }} ({{ state.barcodeLastScan.time }})
      </strong>
      <span v-else>— 点击左下角条码道具模拟扫码 —</span>
    </div>

    <div class="status-banner" :class="{ ok: lastOk === true, err: lastOk === false }">
      <strong>执行反馈：</strong>{{ lastStatus }}
    </div>
  </div>
</template>
