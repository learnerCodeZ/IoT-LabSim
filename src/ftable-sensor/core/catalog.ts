/**
 * SeaIOT-FTable-02 · 1号传感器实验箱（传感器系列-设备清单）硬件目录与基础实验清单
 * 严格对齐官方《传感器系列-设备清单》(11 项清单)、本地 07 执行传感器源码与已核对芯片手册
 */

export type SensorCategoryId = 'env' | 'det' | 'mag' | 'act' | 'recog' | 'weight'

export type SensorModuleId =
  | 'envSensor'
  | 'detSensor'
  | 'magSensor'
  | 'actuatorRel'
  | 'recogSensor'
  | 'weightSensor'
  | 'mainGateway'
  | 'gatewayExt'

export interface SensorSlotSpec {
  id: string
  label: string
  size: 'small' | 'large'
  col: 'left' | 'right'
  note: string
}

export const SENSOR_SLOTS: SensorSlotSpec[] = [
  { id: 'SL01T', label: 'SL01T', size: 'small', col: 'left', note: '小槽位 · 环境/识别传感区' },
  { id: 'SL02T', label: 'SL02T', size: 'small', col: 'left', note: '小槽位 · 探测传感区' },
  { id: 'SL03T', label: 'SL03T', size: 'small', col: 'left', note: '小槽位 · 磁类传感区' },
  { id: 'SL04T', label: 'SL04T', size: 'small', col: 'left', note: '小槽位 · 电磁执行器区' },
  { id: 'SL05T', label: 'SL05T', size: 'small', col: 'left', note: '小槽位 · 称重传感器区' },
  { id: 'SL06T', label: 'SL06T', size: 'small', col: 'left', note: '小槽位 · 扩展传感区' },
  { id: 'SL07T', label: 'SL07T', size: 'large', col: 'right', note: '大槽位 · 主控网关专位' },
  { id: 'SL08T', label: 'SL08T', size: 'large', col: 'right', note: '大槽位 · 网关扩展板专位' },
]

export interface SensorModuleSpec {
  id: SensorModuleId
  inventoryNo: number
  name: string
  shortName: string
  category: SensorCategoryId | 'gateway'
  slotSize: 'small' | 'large'
  chipset: string
  defaultAddr: [number, number, number, number]
  accent: string
  summary: string
  propsSupport?: ('shadeCover' | 'magnet')[]
}

export const SENSOR_MODULES: Record<SensorModuleId, SensorModuleSpec> = {
  envSensor: {
    id: 'envSensor',
    inventoryNo: 1,
    name: '环境类传感器模块',
    shortName: '环境类传感器',
    category: 'env',
    slotSize: 'small',
    chipset: 'SHT10(温湿) · BMP180(气压) · MQ-2/MQ-5(气体) · 光照',
    defaultAddr: [0x00, 0x00, 0x01, 0x01],
    accent: '#059669',
    summary: '集成温湿度、大气压、光照与可燃气体/烟雾传感，支持配合黑色遮光盖做暗态响应测试。',
    propsSupport: ['shadeCover'],
  },
  detSensor: {
    id: 'detSensor',
    inventoryNo: 2,
    name: '探测类传感器模块',
    shortName: '探测类传感器',
    category: 'det',
    slotSize: 'small',
    chipset: 'PIR 人体红外 · 红外反射接近 · 振动/火焰探测',
    defaultAddr: [0x00, 0x00, 0x01, 0x02],
    accent: '#d97706',
    summary: '用于检测人体活动、近距遮挡反射与机械振动冲击信号，支持数字开关量与敏感度门限演示。',
  },
  magSensor: {
    id: 'magSensor',
    inventoryNo: 3,
    name: '磁类传感器模块',
    shortName: '磁类传感器',
    category: 'mag',
    slotSize: 'small',
    chipset: 'AH3503 线性霍尔 · G230 单极霍尔开关 · 干簧管',
    defaultAddr: [0x00, 0x00, 0x01, 0x03],
    accent: '#7c3aed',
    summary: '配合磁铁道具调节 N/S 极性与距离（0~50 mm），实时输出线性霍尔电压与开关磁检信号。',
    propsSupport: ['magnet'],
  },
  actuatorRel: {
    id: 'actuatorRel',
    inventoryNo: 4,
    name: '电磁执行器模块',
    shortName: '电磁执行器',
    category: 'act',
    slotSize: 'small',
    chipset: '电磁继电器 (0x06 0x03) · 电磁阀/锁 · 步进/直流控制',
    defaultAddr: [0x00, 0x00, 0x02, 0x03],
    accent: '#dc2626',
    summary: '接收主控网关经 RS485 下发的泛太 0x06 控制帧，控制继电器触点吸合/释放或阈值自动联动。',
  },
  recogSensor: {
    id: 'recogSensor',
    inventoryNo: 5,
    name: '识别类传感器模块',
    shortName: '识别类传感器',
    category: 'recog',
    slotSize: 'small',
    chipset: 'TCS320D/TCS3200 RGB 颜色频率识别',
    defaultAddr: [0x00, 0x00, 0x01, 0x05],
    accent: '#0284c7',
    summary: '采样红/绿/蓝三通道脉冲频率识别色卡颜色，使用黑色遮光盖可进行零照度暗电流标定。',
    propsSupport: ['shadeCover'],
  },
  weightSensor: {
    id: 'weightSensor',
    inventoryNo: 6,
    name: '称重传感器模块',
    shortName: '称重传感器',
    category: 'weight',
    slotSize: 'small',
    chipset: '惠斯通应变电桥 + 24-bit 称重 ADC',
    defaultAddr: [0x00, 0x00, 0x01, 0x06],
    accent: '#0891b2',
    summary: '支持砝码加载模拟、一键去皮 (Tare) 与标准砝码增益标定，输出精确克重读数。',
  },
  mainGateway: {
    id: 'mainGateway',
    inventoryNo: 7,
    name: '主控网关',
    shortName: '主控网关 (大板)',
    category: 'gateway',
    slotSize: 'large',
    chipset: 'STM32 主控网关 · RS485 总线轮询与联动引擎',
    defaultAddr: [0x00, 0x00, 0x00, 0x00],
    accent: '#f59e0b',
    summary: '装配于右侧 SL07T 大槽位，负责周期巡检 6 类传感器，按预设规则向电磁执行器下发 0x06 控制帧。',
  },
  gatewayExt: {
    id: 'gatewayExt',
    inventoryNo: 8,
    name: '网关扩展板',
    shortName: '网关扩展板 (大板)',
    category: 'gateway',
    slotSize: 'large',
    chipset: '多路 ADC / IO / UART / I2C 接口扩展背板',
    defaultAddr: [0x00, 0x00, 0x01, 0xfe],
    accent: '#475569',
    summary: '装配于右侧 SL08T 大槽位，为主控网关扩展模拟量采样、开关量中断与串口调试路由。',
  },
}

export interface SensorExperimentSpec {
  id: string
  category: SensorCategoryId
  code: string
  title: string
  objective: string
  requiredModules: SensorModuleId[]
  preferredSlots: Record<string, SensorModuleId>
  steps: { id: string; title: string; hint: string }[]
}

export const SENSOR_EXPERIMENTS: SensorExperimentSpec[] = [
  {
    id: 'sen-env',
    category: 'env',
    code: '1.1',
    title: '环境类传感器采集与遮光对比',
    objective: '采集温度/湿度 (SHT10)、气压 (BMP180)、MQ 烟雾浓度及光照强度，并使用黑色遮光盖对比暗态光照值。',
    requiredModules: ['envSensor', 'mainGateway'],
    preferredSlots: { SL01T: 'envSensor', SL07T: 'mainGateway' },
    steps: [
      { id: 'sen-env-poll', title: '经主控网关采集一次环境类传感数据 (0x04)', hint: '点击【巡检环境数据】查看温湿度与气压/烟雾' },
      { id: 'sen-env-shade', title: '盖上【黑色遮光盖】复测光照骤降', hint: '在道具区启用黑色遮光盖后再采集一次' },
    ],
  },
  {
    id: 'sen-det',
    category: 'det',
    code: '1.2',
    title: '探测类传感器触发实验（人体 / 红外 / 振动）',
    objective: '切换红外反射距离、人体 PIR 入侵触发与振动脉冲信号，观察数字开关输出与告警阈值。',
    requiredModules: ['detSensor', 'mainGateway'],
    preferredSlots: { SL02T: 'detSensor', SL07T: 'mainGateway' },
    steps: [
      { id: 'sen-det-trig', title: '触发人体或红外接近探测并采集状态', hint: '勾选人体经过或调节反射距离 ≤ 10 cm' },
    ],
  },
  {
    id: 'sen-mag',
    category: 'mag',
    code: '1.3',
    title: '磁类传感器实验（AH3503 线性霍尔 & G230 开关 & 干簧管）',
    objective: '使用【磁铁】道具改变 N/S 极性与磁极距离，对比线性霍尔 mV 输出与单极霍尔开关门限差异。',
    requiredModules: ['magSensor', 'mainGateway'],
    preferredSlots: { SL03T: 'magSensor', SL07T: 'mainGateway' },
    steps: [
      { id: 'sen-mag-pole', title: '以磁铁 S 极靠近至 ≤ 15 mm 触发单极霍尔导通', hint: '在道具区放置磁铁并切至 S 极靠近' },
      { id: 'sen-mag-n', title: '切换 N 极观察线性霍尔电压反向变化', hint: '切至 N 极验证 AH3503 偏置随极性反转' },
    ],
  },
  {
    id: 'sen-act',
    category: 'act',
    code: '1.4',
    title: '电磁执行器与多传感器阈值自动联动',
    objective: '发送泛太 0x06 0x03 继电器控制帧，或开启主控网关自动规则（如烟雾/磁触发时自动吸合继电器）。',
    requiredModules: ['actuatorRel', 'envSensor', 'mainGateway', 'gatewayExt'],
    preferredSlots: { SL01T: 'envSensor', SL04T: 'actuatorRel', SL07T: 'mainGateway', SL08T: 'gatewayExt' },
    steps: [
      { id: 'sen-act-manual', title: '手动下发 0x06 0x03 控制继电器吸合与释放', hint: '查看 RS485 帧检验 CRC8' },
      { id: 'sen-act-auto', title: '触发温度/烟雾/磁异常验证网关自动联动动作', hint: '开启自动联动并把烟雾浓度调至 ≥ 600 ppm 后巡检' },
    ],
  },
  {
    id: 'sen-recog',
    category: 'recog',
    code: '1.5',
    title: '识别类传感器（TCS320 RGB 颜色识别与黑盖标定）',
    objective: '对准红/绿/蓝/白目标色卡采样 RGB 脉冲频率完成颜色判定，并用黑色遮光盖执行暗态零点校准。',
    requiredModules: ['recogSensor', 'mainGateway'],
    preferredSlots: { SL05T: 'recogSensor', SL07T: 'mainGateway' },
    steps: [
      { id: 'sen-recog-cal', title: '盖上【黑色遮光盖】完成零照度黑基准校准', hint: '先放置黑色遮光盖再点【黑盖校准】' },
      { id: 'sen-recog-rgb', title: '取下遮光盖切换目标色卡完成颜色识别', hint: '选择任意目标色卡并点【采样 RGB 识别】' },
    ],
  },
  {
    id: 'sen-weight',
    category: 'weight',
    code: '1.6',
    title: '称重传感器去皮 (Tare)、标定与负载读取',
    objective: '模拟空盘去皮、放上标准砝码校准以及超重阈值告警，掌握应变片电桥称重标定流程。',
    requiredModules: ['weightSensor', 'mainGateway'],
    preferredSlots: { SL06T: 'weightSensor', SL07T: 'mainGateway' },
    steps: [
      { id: 'sen-weight-tare', title: '执行空盘或托盘一键去皮清零', hint: '点击【一键去皮 (Tare)】' },
      { id: 'sen-weight-read', title: '加载砝码并读取净重克数', hint: '调节负载滑块或放上 500g 砝码读取' },
    ],
  },
]

export const SENSOR_CATEGORIES: { id: SensorCategoryId; shortTitle: string; label: string }[] = [
  { id: 'env', shortTitle: '环境传感', label: '环境类传感器模块' },
  { id: 'det', shortTitle: '探测传感', label: '探测类传感器模块' },
  { id: 'mag', shortTitle: '磁类传感', label: '磁类传感器模块' },
  { id: 'act', shortTitle: '电磁执行器', label: '电磁执行器模块' },
  { id: 'recog', shortTitle: '识别传感', label: '识别类传感器模块' },
  { id: 'weight', shortTitle: '称重传感', label: '称重传感器模块' },
]

export function getSensorExperimentById(id: string): SensorExperimentSpec {
  return SENSOR_EXPERIMENTS.find((e) => e.id === id) ?? SENSOR_EXPERIMENTS[0]
}
