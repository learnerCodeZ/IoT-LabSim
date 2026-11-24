<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { courseModules, hasModule, installModule, moduleNames, newCourse, readTag, runNetwork } from './simulation'
import type { Course, Module } from './simulation'
import RfidModule from './RfidModule.vue'

const course = ref<Course>('rfid')
const states = reactive({ zigbee: newCourse(), rfid: newCourse(), sensor: newCourse() })
const state = computed(() => states[course.value])
const selected = ref<Module | null>(null)
const tagNear = ref(false)
const sensorExperiment = ref('温湿度传感器')
const sensorExperiments = ['温湿度传感器', '振动传感器', '空气质量传感器', '光照传感器', '雨露传感器', '霍尔传感器', '干簧管传感器', '红外反射传感器', '九轴传感器', '人体检测传感器']
const rfidExperiments = [
  { group: '125K 低频识别', items: ['低频串口测试及射频开关', '低频卡读卡', '低频卡初始化', '低频卡常规读写', '低频卡加密读写', '低频卡新卡制作', '低频卡门禁系统'] },
  { group: '13.56M 高频识别', items: ['高频串口测试、天线开关及协议设置', '14443A 卡激活与休眠', '14443A 卡密钥验证及读写', '15693 卡读卡', '15693 卡选中及读写块', '15693 卡写 AFI 及 DSFID', '14443A 卡停车收费'] },
  { group: '900M 超高频识别', items: ['串口测试及获取阅读器信息', '阅读器频率及功率参数', '电子标签轮询', '电子标签锁定与解锁', '标签存储区读写', '电子标签 ETC 综合实验'] },
  { group: '2.4G 微波识别', items: ['有源阅读器参数', '有源标签参数', '有源标签存储区读写', '有源标签控制'] },
  { group: '智能条码识别', items: ['条码设备串口连接测试', '条码识读参数', '条码识读选择', '条码识读付费'] },
  { group: '智能指纹识别', items: ['指纹录入、删除', '指纹搜索验证', '指纹智能锁'] },
]
const experimentActions = [
  [['串口通信测试', '天线开', '天线关'], ['天线开', '获取卡号信息', '清空'], ['天线开', '获取卡号信息', '初始化低频卡', '加密初始化', '解密初始化'], ['天线开', '读块操作', '写块操作'], ['天线开', '加密初始化', '读块操作', '写块操作'], ['天线开', '解密初始化', '初始化低频卡', '新卡参数写入', '读取'], ['天线开', '获取卡号', '注册']],
  [['串口通信测试', '天线关', '天线开', '14443A协议设置', '15693协议设置'], ['天线开', '14443A协议设置', '寻卡类型', '读卡', '选中', '休眠'], ['天线开', '14443A协议设置', '激活', '密钥认证', '读块', '写块'], ['天线开', '15693协议设置', '卡清点', '卡休眠', '获取信息'], ['天线开', '15693协议设置', '卡清点', '选中', '退出选中', '读块', '写块'], ['天线开', '15693协议设置', '卡清点', '选中', '退出选中', '写入'], ['天线开', '14443A协议设置', '初始化', '充值', '查询', '入场', '出场']],
  [['串口通信测试', '获取阅读器信息'], ['设置', '读取', '功率设置', '功率读取'], ['设置', '单次寻卡', '单卡循环启动', '停止', '多卡循环启动'], ['设置', '单次寻卡', '锁定', '解锁'], ['设置', '单次寻卡', '发送'], ['设置', '获取卡号', '注册/修改', '充值', '出发启动', '到达启动']],
  [['串口通信测试', '参数读取', '参数设置', '阅读器重启'], ['搜索标签', '参数读取', '参数设置', '重启标签'], ['搜索标签', '读取', '写入数据'], ['搜索标签', '开', '关']],
  [['串口通信测试', '读取条码版本', '恢复出厂设置'], ['设置识读模式', '设置识读间隔', '设置照明'], ['设置识读类型'], ['充值', '查询', '确认']],
  [['通信测试', '录入', '生成', '生成模板', '存储模板', '删除指纹', '清空指纹'], ['录入', '生成', '生成模板', '搜索指纹'], ['录入', '生成', '生成模板', '搜索指纹']],
]
const rfidExperiment = ref('低频串口测试及射频开关')
const selectedActions = computed(() => {
  for (const [groupIndex, group] of rfidExperiments.entries()) {
    const itemIndex = group.items.indexOf(rfidExperiment.value)
    if (itemIndex >= 0) return experimentActions[groupIndex][itemIndex]
  }
  return []
})
const lowConnected = ref(false)
const lowAntenna = ref(false)
const lowTagNear = ref(false)
const lowCard = ref('')
const lowStatus = reactive({ test: '等待操作', on: '等待操作', off: '等待操作' })
const sentProtocol = ref<string[]>([])
const receivedProtocol = ref<string[]>([])
const slots = [
  { id: 'SL01T', left: '7%', top: '28%', width: '25%', height: '17%' },
  { id: 'SL02T', left: '33%', top: '28%', width: '22%', height: '17%' },
  { id: 'SL03T', left: '6%', top: '49%', width: '26%', height: '18%' },
  { id: 'SL04T', left: '33%', top: '49%', width: '22%', height: '18%' },
  { id: 'SL05T', left: '5%', top: '73%', width: '27%', height: '20%' },
  { id: 'SL06T', left: '33%', top: '73%', width: '22%', height: '20%' },
  { id: 'SL07T', left: '60%', top: '30%', width: '32%', height: '26%' },
  { id: 'SL08T', left: '60%', top: '62%', width: '32%', height: '31%' },
]

function log(message: string) {
  state.value.log.unshift(message)
  state.value.log.splice(10)
}

function togglePower() {
  state.value.power = !state.value.power
  state.value.network = 0
  state.value.received = ''
  if (course.value === 'rfid' && !state.value.power) {
    lowConnected.value = false
    lowAntenna.value = false
  }
  selected.value = null
  log(state.value.power ? '底座已上电。' : '底座已断电。')
}

function install(slot: string, module: Module | null) {
  if (!module) return
  if (!installModule(course.value, state.value, module, slot)) {
    log(state.value.power ? '请先关闭底座电源。' : '当前演示不支持此模块装配。')
    return
  }
  selected.value = null
  log(`${moduleNames[module]} 已安装至 ${slot}。`)
}

function detach(slot: string) {
  if (state.value.power) {
    log('请先关闭底座电源。')
    return
  }
  delete state.value.slots[slot]
  log(`已拆下 ${slot} 的模块。`)
}

function toggleLowConnection() {
  if (lowConnected.value) {
    lowConnected.value = false
    lowAntenna.value = false
    log('虚拟串口已关闭。')
  } else if (!state.value.power || !hasModule(state.value, 'low')) {
    log('请先安装 125K 低频模块并给底座上电。')
  } else {
    lowConnected.value = true
    log('虚拟串口已打开，57600 bps。')
  }
}

function lowCommand(action: 'test' | 'on' | 'off') {
  if (!lowConnected.value || !state.value.power || !hasModule(state.value, 'low')) {
    lowStatus[action] = '请先连接虚拟串口'
    log('请先安装低频模块、上电并打开虚拟串口。')
    return
  }
  lowStatus[action] = '模拟成功'
  if (action === 'test') {
    sentProtocol.value.push('示例：FE 1F 0A 0F 00 00 00 00 00 00 03 01 0C 17 01 00 4F FF')
    receivedProtocol.value.push('示例：FE 1F 82 0F 00 00 03 01 00 00 00 00 0C 18 01 01 93 FF')
    log('模拟串口通信测试成功。')
  } else {
    lowAntenna.value = action === 'on'
    if (action === 'on') {
      sentProtocol.value.push('示例：FE 1F 0A 2E 00 00 00 00 00 00 03 01 0C 19 01 01 4F FF')
      receivedProtocol.value.push('示例：FE 1F 82 2E 00 00 03 01 00 00 00 00 0C 1A 01 01 76 FF')
    } else {
      sentProtocol.value.push('模拟天线关闭请求')
      receivedProtocol.value.push('模拟天线关闭成功')
    }
    log(lowAntenna.value ? '模拟射频天线已打开。' : '模拟射频天线已关闭。')
  }
}

function readLowCard() {
  if (!lowConnected.value || !state.value.power || !hasModule(state.value, 'low')) {
    log('请先安装低频模块、上电并打开虚拟串口。')
  } else if (!lowAntenna.value) {
    log('请先打开射频天线。')
  } else if (!lowTagNear.value) {
    lowCard.value = ''
    log('未检测到低频卡。')
  } else {
    lowCard.value = '0123456789'
    log('模拟读取低频卡成功。')
  }
}

function dragModule(event: DragEvent, module: Module) {
  if (!state.value.power) event.dataTransfer?.setData('text/plain', module)
}

function dropModule(event: DragEvent, slot: string) {
  const module = event.dataTransfer?.getData('text/plain') as Module | undefined
  if (module && courseModules[course.value].includes(module)) install(slot, module)
}
</script>

<template>
  <div class="workspace ftable-workspace">
    <header class="workspace-header">
      <div>
        <p class="eyebrow">物联网实验平台</p>
        <h1>F-table 磁吸实验台</h1>
        <p class="subheading">在同一底座上切换课程、装配模块和观察结果</p>
      </div>
      <label class="field course-picker">科目
        <select v-model="course" @change="selected = null">
          <option value="zigbee">物联网通信技术（X号实验箱）</option>
          <option value="rfid">RFID 原理与应用（3号实验箱）</option>
          <option value="sensor">传感器原理与应用（X号实验箱）</option>
        </select>
      </label>
    </header>

    <div class="lab-layout ftable-layout">
      <section class="card bench-card" aria-labelledby="ftable-heading">
        <div class="card-header">
          <div>
            <h2 id="ftable-heading">{{ course === 'zigbee' ? 'ZigBee 组网' : course === 'rfid' ? '13.56 MHz 高频识别' : '传感器原理与应用' }}</h2>
            <p class="caption">教学原型 · 安装规则与操作流程待实机核验</p>
          </div>
          <button :aria-pressed="state.power" @click="togglePower">
            <i class="signal-dot" :class="state.power ? 'green' : 'off'"></i> {{ state.power ? '断电' : '上电' }}
          </button>
        </div>
        <div class="board-scroll">
          <div class="ftable-photo">
            <div class="ftable-backdrop" aria-label="SeaIOT-FTable-02 实验底座">
              <div class="ftable-upper">
                <div class="ftable-bread-area">
                  <div class="ftable-nameplate">
                    <strong>无锡泛太科技有限公司</strong>
                    <span>物联网技术基础实验开发平台</span>
                    <span>SeaIOT-FTable-02</span>
                    <span>www.fantaitech.com</span>
                  </div>
                  <div v-for="board in 2" :key="board" class="ftable-bread">
                    <div class="bread-channel"></div>
                  </div>
                </div>
                <div class="ftable-power-panel">
                  <div class="power-header"><span></span><span>3.3V</span><span>5V</span><span>12V</span><span>自动模式/AUTO</span><span>手动模式/MANUAL</span><span>开关/ON-OFF</span></div>
                  <div class="power-contents">
                    <div class="power-io"><span><i></i> IN</span><span><i></i> OUT</span></div>
                    <div v-for="voltage in 3" :key="voltage" class="power-pair"><span><i></i>＋</span><span><i></i>−</span></div>
                    <div class="power-spacer"></div>
                    <button class="mode-switch" :class="{ vertical: state.verticalSwitch }"
                      :aria-label="state.verticalSwitch ? '模式旋钮，当前竖向' : '模式旋钮，当前横向'"
                      @click="state.verticalSwitch = !state.verticalSwitch"><span></span></button>
                    <button class="board-power" :class="{ powered: state.power }" :aria-pressed="state.power"
                      :aria-label="state.power ? '关闭电源' : '打开电源'" @click="togglePower">⏻</button>
                  </div>
                </div>
              </div>
              <div class="ftable-left-outline"></div>
              <div class="ftable-right-outline"></div>
              <div v-for="slot in slots" :key="'detail-' + slot.id" class="slot-detail"
                :style="{ left: slot.left, top: slot.top, width: slot.width, height: slot.height }" aria-hidden="true">
                <div class="slot-silk">{{ slot.id }}</div>
                <i class="magnet top-left"></i><i class="magnet top-right"></i>
                <i class="magnet bottom-left"></i><i class="magnet bottom-right"></i>
                <i class="slot-connector"></i>
              </div>
            </div>
              <div v-for="slot in slots" :key="slot.id" class="photo-slot"
                :style="{ left: slot.left, top: slot.top, width: slot.width, height: slot.height }"
                @dragover.prevent @drop.prevent="dropModule($event, slot.id)">
                <button class="slot-button" :class="{ installed: state.slots[slot.id] }"
                  :aria-label="slot.id + (state.slots[slot.id] ? ' ' + moduleNames[state.slots[slot.id]] : ' 空槽位')"
                  :disabled="!selected || state.power" @click="install(slot.id, selected)">
                  <template v-if="state.slots[slot.id]">
                    <template v-if="course === 'rfid'">
                      <RfidModule :kind="state.slots[slot.id]" :powered="state.power"/>
                    </template>
                    <template v-else>
                      <span class="board-chip" aria-hidden="true"></span>
                      <span>{{ moduleNames[state.slots[slot.id]] }}</span>
                      <i class="signal-dot" :class="state.power ? 'green' : 'off'"></i>
                    </template>
                  </template>
                  <span v-else-if="selected">安装到 {{ slot.id }}</span>
                </button>
                <button v-if="state.slots[slot.id]" class="detach" :aria-label="'拆下 ' + slot.id"
                  :disabled="state.power" @click="detach(slot.id)">拆下</button>
              </div>
          </div>
        </div>
        <div class="board-footer"><span>拖动模块到槽位，或先选中模块再点击槽位。</span></div>
      </section>

      <aside class="card controls">
        <h2>模块库</h2>
        <p class="caption" aria-live="polite">{{ course === 'zigbee' ? '物联网通信技术 · ZigBee 实验模块' : course === 'rfid' ? 'RFID 原理与应用 · 3号实验箱' : '传感器原理与应用 · 模块待补充' }}</p>
        <div class="module-list">
          <button v-for="module in courseModules[course]" :key="module"
            :draggable="module !== 'tag' && !state.power" :disabled="module !== 'tag' && state.power"
            :aria-pressed="module === 'tag' ? tagNear : selected === module"
            @dragstart="dragModule($event, module)"
            @click="module === 'tag' ? tagNear = !tagNear : selected = selected === module ? null : module">
            <span class="mini-chip" aria-hidden="true"></span>
            <span>{{ moduleNames[module] }}<small>{{ module === 'tag' ? (tagNear ? '已放置，点击移开' : '点击放置到读写区') : (hasModule(state, module) ? '已安装' : '可安装') }}</small></span>
          </button>
        </div>
      </aside>

      <section class="card ftable-host" aria-labelledby="ftable-host-heading">
        <div class="ftable-host-heading">
          <div>
            <p class="eyebrow">虚拟上位机</p>
            <h2 id="ftable-host-heading">FTableExp 实验工作区</h2>
          </div>
          <span class="host-state"><i class="signal-dot" :class="state.power ? 'green' : 'off'"></i>{{ state.power ? '实验台已上电' : '实验台未上电' }}</span>
        </div>
        <div class="ftable-host-content">
        <div class="ftable-host-operation">
        <div v-if="course === 'zigbee'" class="workflow">
          <h3>无线通信实验</h3>
          <ol class="instructions">
            <li>装入协调器和终端节点，打开底座电源。</li>
            <li>启动协调器，终端入网后发送示例数据。</li>
          </ol>
          <div class="button-row">
            <button @click="log(runNetwork(state, 'start'))">建网</button>
            <button @click="log(runNetwork(state, 'join'))">终端入网</button>
            <button class="primary" @click="log(runNetwork(state, 'send'))">发送数据</button>
          </div>
        </div>
        <div v-else-if="course === 'rfid'" class="workflow">
          <label class="field">实验项目
            <select v-model="rfidExperiment">
              <option>高频读卡演示</option>
              <optgroup v-for="(group, groupIndex) in rfidExperiments" :key="group.group" :label="group.group">
                <option v-for="(item, itemIndex) in group.items" :key="item" :value="item">{{ groupIndex + 1 }}.{{ itemIndex + 1 }} {{ item }}{{ item.endsWith('实验') ? '' : '实验' }}</option>
              </optgroup>
            </select>
          </label>
          <template v-if="rfidExperiment === '高频读卡演示'">
          <p class="caption">安装读写器并上电，将演示标签靠近读写区。</p>
          <div class="button-row">
            <button :aria-pressed="tagNear" @click="tagNear = !tagNear">{{ tagNear ? '移开标签' : '放置标签' }}</button>
            <button class="primary" @click="log(readTag(state, tagNear))">读卡</button>
          </div>
          </template>
          <template v-else-if="rfidExperiment === '低频串口测试及射频开关'">
            <p class="caption">安装 125K 低频模块并上电，打开虚拟串口后进行通信测试与射频控制。</p>
            <p class="caption">虚拟串口 · 57600 bps · {{ lowConnected ? '已打开' : '未打开' }}</p>
            <button @click="toggleLowConnection">{{ lowConnected ? '关闭虚拟串口' : '打开虚拟串口' }}</button>
            <div class="host-actions">
              <div class="host-actions-heading"><span>操作</span><span>执行状态</span></div>
              <div><button class="primary" @click="lowCommand('test')">串口通信测试</button><span role="status">{{ lowStatus.test }}</span></div>
              <div><button class="primary" @click="lowCommand('on')">天线开</button><span role="status">{{ lowStatus.on }}</span></div>
              <div><button class="primary" @click="lowCommand('off')">天线关</button><span role="status">{{ lowStatus.off }}</span></div>
            </div>
          </template>
          <template v-else-if="rfidExperiment === '低频卡读卡'">
            <p class="caption">安装低频模块并上电，打开虚拟串口和天线，再将演示卡靠近感应区。</p>
            <div class="button-row">
              <button @click="toggleLowConnection">{{ lowConnected ? '关闭虚拟串口' : '打开虚拟串口' }}</button>
              <button :aria-pressed="lowTagNear" @click="lowTagNear = !lowTagNear">{{ lowTagNear ? '移开低频卡' : '放置低频卡' }}</button>
            </div>
            <div class="host-actions">
              <div class="host-actions-heading"><span>操作</span><span>执行状态</span></div>
              <div><button class="primary" @click="lowCommand('on')">天线开</button><span role="status">{{ lowStatus.on }}</span></div>
              <div><button class="primary" @click="readLowCard">获取卡号信息</button><span role="status">{{ lowCard || '等待操作' }}</span></div>
              <div><button @click="lowCard = ''">清空卡号</button><span>{{ lowCard ? '已读取' : '未读取' }}</span></div>
            </div>
          </template>
          <template v-else>
            <p class="caption">以下操作来自实验指导书，仿真逻辑待实现。</p>
            <div class="host-actions">
              <div class="host-actions-heading"><span>操作</span><span>执行状态</span></div>
              <div v-for="action in selectedActions" :key="action"><button disabled>{{ action }}</button><span>待实现</span></div>
            </div>
          </template>
        </div>
        <div v-else class="workflow">
          <label class="field">CC2530 传感器技术
            <select v-model="sensorExperiment">
              <option v-for="experiment in sensorExperiments" :key="experiment">{{ experiment }}</option>
            </select>
          </label>
          <p class="caption">当前实验的模块与操作待确认。</p>
        </div>
        </div>
        <div class="ftable-host-output">
        <div v-if="course === 'zigbee' || (course === 'rfid' && rfidExperiment === '高频读卡演示')" class="result">
          <span>{{ course === 'zigbee' ? '协调器回显' : '标签读取结果' }}</span>
          <strong>{{ state.received || (state.network ? 'Network OK' : '—') }}</strong>
        </div>
        <div v-if="course === 'rfid' && rfidExperiment !== '高频读卡演示'" class="protocol-panes">
          <section class="protocol-pane">
            <div><strong>发送通信协议</strong><button @click="sentProtocol = []">清空发送</button></div>
            <div class="protocol-text" role="log" aria-label="发送通信协议"><p v-for="(line, index) in sentProtocol" :key="index">{{ line }}</p></div>
          </section>
          <section class="protocol-pane">
            <div><strong>接收通信协议</strong><button @click="receivedProtocol = []">清空接收</button></div>
            <div class="protocol-text" role="log" aria-label="接收通信协议"><p v-for="(line, index) in receivedProtocol" :key="index">{{ line }}</p></div>
          </section>
        </div>
        <div class="event-log" role="log" aria-label="实验日志">
          <p v-if="!state.log.length" class="caption">暂无操作记录</p>
          <ol v-else><li v-for="(message, index) in state.log" :key="index">{{ message }}</li></ol>
        </div>
        </div>
        </div>
      </section>
    </div>
  </div>
</template>
