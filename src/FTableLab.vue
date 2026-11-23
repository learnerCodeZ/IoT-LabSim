<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { courseModules, hasModule, installModule, moduleNames, newCourse, readTag, runNetwork } from './simulation'
import type { Course, Module } from './simulation'

const course = ref<Course>('zigbee')
const states = reactive({ zigbee: newCourse(), rfid: newCourse() })
const state = computed(() => states[course.value])
const selected = ref<Module | null>(null)
const tagNear = ref(false)
const slots = [
  { id: 'SL05T', position: 'first' },
  { id: 'SL03T', position: 'second' },
  { id: 'SL01T', position: 'third' },
  { id: 'SL06T', position: 'fourth' },
  { id: 'SL04T', position: 'fifth' },
  { id: 'SL08T', position: 'long-left' },
  { id: 'SL07T', position: 'long-right' },
]

function log(message: string) {
  state.value.log.unshift(message)
  state.value.log.splice(10)
}

function togglePower() {
  state.value.power = !state.value.power
  state.value.network = 0
  state.value.received = ''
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

function dragModule(event: DragEvent, module: Module) {
  if (!state.value.power) event.dataTransfer?.setData('text/plain', module)
}

function dropModule(event: DragEvent, slot: string) {
  const module = event.dataTransfer?.getData('text/plain') as Module | undefined
  if (module && courseModules[course.value].includes(module)) install(slot, module)
}
</script>

<template>
  <div class="workspace">
    <header class="workspace-header">
      <div>
        <p class="eyebrow">物联网实验平台</p>
        <h1>F-table 磁吸实验台</h1>
        <p class="subheading">在同一底座上切换课程、装配模块和观察结果</p>
      </div>
      <label class="field course-picker">科目
        <select v-model="course" @change="selected = null">
          <option value="zigbee">物联网通信技术</option>
          <option value="rfid">RFID 原理与应用</option>
        </select>
      </label>
    </header>

    <div class="lab-layout">
      <section class="card bench-card" aria-labelledby="ftable-heading">
        <div class="card-header">
          <div>
            <h2 id="ftable-heading">{{ course === 'zigbee' ? 'ZigBee 组网' : '13.56 MHz 高频识别' }}</h2>
            <p class="caption">教学原型 · 安装规则与操作流程待实机核验</p>
          </div>
          <button :aria-pressed="state.power" @click="togglePower">
            <i class="signal-dot" :class="state.power ? 'green' : 'off'"></i> {{ state.power ? '断电' : '上电' }}
          </button>
        </div>
        <div class="board-scroll">
          <div class="ftable">
            <div class="ftable-brand"><strong>F-table</strong><span>模块化实验底座</span></div>
            <div class="breadboard" aria-hidden="true"></div>
            <div class="slots">
              <div v-for="slot in slots" :key="slot.id" class="slot" :class="'slot-' + slot.position"
                @dragover.prevent @drop.prevent="dropModule($event, slot.id)">
                <div class="slot-heading"><span>{{ slot.id }}</span><span class="socket" aria-hidden="true"></span></div>
                <button class="slot-button" :class="{ installed: state.slots[slot.id] }"
                  :aria-label="slot.id + (state.slots[slot.id] ? ' ' + moduleNames[state.slots[slot.id]] : ' 空槽位')"
                  :disabled="!selected || state.power" @click="install(slot.id, selected)">
                  <template v-if="state.slots[slot.id]">
                    <span class="board-chip" aria-hidden="true"></span>
                    <span>{{ moduleNames[state.slots[slot.id]] }}</span>
                    <i class="signal-dot" :class="state.power ? 'green' : 'off'"></i>
                  </template>
                  <span v-else>{{ selected ? '安装选中模块' : '空槽位' }}</span>
                </button>
                <button v-if="state.slots[slot.id]" class="detach" :aria-label="'拆下 ' + slot.id"
                  :disabled="state.power" @click="detach(slot.id)">拆下</button>
              </div>
              <div class="slot unconfirmed" aria-label="待核对槽位">待核对</div>
            </div>
            <div class="ftable-supply" aria-label="底座供电区">
              <span>电源区</span><span class="power-ring" :class="{ lit: state.power }" aria-hidden="true"></span>
              <strong>{{ state.power ? '已上电' : '已断电' }}</strong>
            </div>
          </div>
        </div>
        <div class="board-footer"><span>拖动模块到槽位，或先选中模块再点击槽位。</span></div>
      </section>

      <aside class="card controls">
        <h2>模块与操作</h2>
        <div class="module-list">
          <button v-for="module in courseModules[course].filter((item) => item !== 'tag')" :key="module"
            :draggable="!state.power" :disabled="state.power" :aria-pressed="selected === module"
            @dragstart="dragModule($event, module)" @click="selected = selected === module ? null : module">
            <span class="mini-chip" aria-hidden="true"></span>
            <span>{{ moduleNames[module] }}<small>{{ hasModule(state, module) ? '已安装' : '可安装' }}</small></span>
          </button>
        </div>
        <div v-if="course === 'zigbee'" class="workflow">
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
        <div v-else class="workflow">
          <p class="caption">安装读写器并上电，将演示标签靠近读写区。</p>
          <div class="button-row">
            <button :aria-pressed="tagNear" @click="tagNear = !tagNear">{{ tagNear ? '移开标签' : '放置标签' }}</button>
            <button class="primary" @click="log(readTag(state, tagNear))">读卡</button>
          </div>
        </div>
        <div class="result">
          <span>{{ course === 'zigbee' ? '协调器回显' : '标签读取结果' }}</span>
          <strong>{{ state.received || (state.network ? 'Network OK' : '—') }}</strong>
        </div>
        <div class="event-log" role="log" aria-label="实验日志">
          <p v-if="!state.log.length" class="caption">暂无操作记录</p>
          <ol v-else><li v-for="(message, index) in state.log" :key="index">{{ message }}</li></ol>
        </div>
      </aside>
    </div>
  </div>
</template>
