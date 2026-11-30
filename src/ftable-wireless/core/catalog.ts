/**
 * SeaIOT-FTable-02 2号无线通信实验箱硬件目录、槽位定义与 6 大系列 41 项标准实验清单
 * 严格对齐《短距离无线通信技术》《长距离无线通信技术》实验指导书及无线通信系列设备清单
 */

export type WirelessChapterId = 'wifi' | 'ble' | 'zigbee' | 'lora' | 'nbiot' | 'lte4g'

export type WirelessModuleId =
  | 'wifiI'
  | 'wifiII'
  | 'bleI'
  | 'bleII'
  | 'zigbeeCoord'
  | 'cc2530SensorI'
  | 'cc2530SensorII'
  | 'loraI'
  | 'loraII'
  | 'nbiot'
  | 'lte4g'
  | 'stepperMotor'

export type WirelessSourceBundleId = WirelessChapterId

export type DebuggerType = 'J-Link 20P' | 'CC-Debugger 10P'
export type AntennaType = 'none' | '2.4g' | '433m' | 'gsm'

export interface WirelessSlotSpec {
  id: string
  label: string
  size: 'small' | 'large'
  col: 'left' | 'right'
  row: number
  note: string
}

export const WIRELESS_SLOTS: WirelessSlotSpec[] = [
  { id: 'SL01T', label: 'SL01T', size: 'small', col: 'left', row: 0, note: '小槽位 · 主通信模块区' },
  { id: 'SL02T', label: 'SL02T', size: 'small', col: 'left', row: 0, note: '小槽位 · 对端通信模块区' },
  { id: 'SL03T', label: 'SL03T', size: 'small', col: 'left', row: 1, note: '小槽位 · 传感器/执行器区' },
  { id: 'SL04T', label: 'SL04T', size: 'small', col: 'left', row: 1, note: '小槽位 · 扩展节点区' },
  { id: 'SL05T', label: 'SL05T', size: 'small', col: 'left', row: 2, note: '小槽位 · 无线/传感扩展区' },
  { id: 'SL06T', label: 'SL06T', size: 'small', col: 'left', row: 2, note: '小槽位 · 执行器扩展区' },
  { id: 'SL07T', label: 'SL07T', size: 'large', col: 'right', row: 0, note: '大槽位 · 保留（识别/网关大板）' },
  { id: 'SL08T', label: 'SL08T', size: 'large', col: 'right', row: 1, note: '大槽位 · 保留（识别/网关大板）' },
]

export interface WirelessModuleSpec {
  id: WirelessModuleId
  name: string
  shortName: string
  chapter: WirelessChapterId | 'common'
  bundleId: WirelessSourceBundleId
  roleLabel: string
  slotSize: 'small' | 'large'
  mcu: string
  radioChip: string
  debuggerType: DebuggerType
  antennaType: AntennaType
  needsSim: boolean
  hasOled: boolean
  defaultBaud: number
  defaultAddr: [number, number, number, number]
  accent: string
  features: string[]
}

export const WIRELESS_MODULES: Record<WirelessModuleId, WirelessModuleSpec> = {
  wifiI: {
    id: 'wifiI',
    name: 'WIFI 无线通信模块 I',
    shortName: 'WiFi 模块 I',
    chapter: 'wifi',
    bundleId: 'wifi',
    roleLabel: 'HOST · AP/Server',
    slotSize: 'small',
    mcu: 'STM32F103CBT6',
    radioChip: 'ESP8266 (2.4GHz 802.11 b/g/n)',
    debuggerType: 'J-Link 20P',
    antennaType: 'none',
    needsSim: false,
    hasOled: true,
    defaultBaud: 57600,
    defaultAddr: [0x00, 0x00, 0x04, 0x01],
    accent: '#0284c7',
    features: ['ESP8266 PCB 天线', 'USART2 115200 AT', '0.96" OLED', 'J-Link 20P'],
  },
  wifiII: {
    id: 'wifiII',
    name: 'WIFI 无线通信模块 II',
    shortName: 'WiFi 模块 II',
    chapter: 'wifi',
    bundleId: 'wifi',
    roleLabel: 'SLAVE · STA/Client',
    slotSize: 'small',
    mcu: 'STM32F103CBT6',
    radioChip: 'ESP8266 (2.4GHz 802.11 b/g/n)',
    debuggerType: 'J-Link 20P',
    antennaType: 'none',
    needsSim: false,
    hasOled: true,
    defaultBaud: 57600,
    defaultAddr: [0x00, 0x00, 0x04, 0x02],
    accent: '#0369a1',
    features: ['ESP8266 STA 入网', 'D6 受控 LED', 'RS485 光照采集', '0.96" OLED'],
  },
  bleI: {
    id: 'bleI',
    name: 'BLE 无线通信模块 I',
    shortName: 'BLE 模块 I',
    chapter: 'ble',
    bundleId: 'ble',
    roleLabel: 'Central · 主机',
    slotSize: 'small',
    mcu: 'TI CC2541 (8051 SoC)',
    radioChip: 'CC2541 BLE 4.0 + AES-128',
    debuggerType: 'CC-Debugger 10P',
    antennaType: 'none',
    needsSim: false,
    hasOled: true,
    defaultBaud: 57600,
    defaultAddr: [0x00, 0x00, 0x04, 0x03],
    accent: '#2563eb',
    features: ['OSAL 协议栈', 'KEY1/2/3 + LED1', '0.96" I2C OLED', 'CC-Debugger 10P'],
  },
  bleII: {
    id: 'bleII',
    name: 'BLE 无线通信模块 II',
    shortName: 'BLE 模块 II',
    chapter: 'ble',
    bundleId: 'ble',
    roleLabel: 'Peripheral · 从机',
    slotSize: 'small',
    mcu: 'TI CC2541 (8051 SoC)',
    radioChip: 'CC2541 BLE 4.0 + Char6 Notify',
    debuggerType: 'CC-Debugger 10P',
    antennaType: 'none',
    needsSim: false,
    hasOled: true,
    defaultBaud: 57600,
    defaultAddr: [0x00, 0x00, 0x04, 0x04],
    accent: '#1d4ed8',
    features: ['20B 蓝牙分包透传', 'KEY1/2/3 + LED1', 'RS485 传感/电机桥接', 'CC-Debugger 10P'],
  },
  zigbeeCoord: {
    id: 'zigbeeCoord',
    name: 'ZigBee 无线通信协调器',
    shortName: 'ZigBee 协调器',
    chapter: 'zigbee',
    bundleId: 'zigbee',
    roleLabel: 'Coordinator · 0x0000',
    slotSize: 'small',
    mcu: 'TI CC2530 (8051 SoC)',
    radioChip: 'IEEE 802.15.4 · Z-Stack',
    debuggerType: 'CC-Debugger 10P',
    antennaType: '2.4g',
    needsSim: false,
    hasOled: true,
    defaultBaud: 57600,
    defaultAddr: [0x00, 0x00, 0x04, 0x05],
    accent: '#0d9488',
    features: ['2.4G 胶棒天线', 'PAN 建网 0x0000', '串口 57600 上报', 'CC-Debugger 10P'],
  },
  cc2530SensorI: {
    id: 'cc2530SensorI',
    name: 'CC2530 传感器模块 I',
    shortName: 'CC2530 传感 I',
    chapter: 'zigbee',
    bundleId: 'zigbee',
    roleLabel: 'Router · 温湿度/光照',
    slotSize: 'small',
    mcu: 'TI CC2530 (8051 SoC)',
    radioChip: 'IEEE 802.15.4 + SHT20/光照',
    debuggerType: 'CC-Debugger 10P',
    antennaType: '2.4g',
    needsSim: false,
    hasOled: true,
    defaultBaud: 57600,
    defaultAddr: [0x00, 0x00, 0x02, 0x11],
    accent: '#059669',
    features: ['温湿度 (04 01/1B)', '光照 (04 47)', '2.4G 胶棒天线', 'RS485 00 00 02 11'],
  },
  cc2530SensorII: {
    id: 'cc2530SensorII',
    name: 'CC2530 传感器模块 II',
    shortName: 'CC2530 传感 II',
    chapter: 'zigbee',
    bundleId: 'zigbee',
    roleLabel: 'EndDevice · 声光执行',
    slotSize: 'small',
    mcu: 'TI CC2530 (8051 SoC)',
    radioChip: 'IEEE 802.15.4 + 声光报警',
    debuggerType: 'CC-Debugger 10P',
    antennaType: '2.4g',
    needsSim: false,
    hasOled: true,
    defaultBaud: 57600,
    defaultAddr: [0x00, 0x00, 0x02, 0x12],
    accent: '#10b981',
    features: ['LED/蜂鸣器声光节点', '组播 0x0001 / 绑定', '2.4G 胶棒天线', 'CC-Debugger 10P'],
  },
  loraI: {
    id: 'loraI',
    name: 'LoRa 通信模块 I',
    shortName: 'LoRa 模块 I',
    chapter: 'lora',
    bundleId: 'lora',
    roleLabel: 'HOST · 主机端',
    slotSize: 'small',
    mcu: 'STM32F103CBT6',
    radioChip: '门思 UM402 (433MHz 扩频)',
    debuggerType: 'J-Link 20P',
    antennaType: '433m',
    needsSim: false,
    hasOled: true,
    defaultBaud: 57600,
    defaultAddr: [0x00, 0x00, 0x04, 0x06],
    accent: '#7c3aed',
    features: ['433M 胶棒天线', 'SETA=PA4 SETB=PA6', '420~500 MHz 频点', '0.96" OLED'],
  },
  loraII: {
    id: 'loraII',
    name: 'LoRa 通信模块 II',
    shortName: 'LoRa 模块 II',
    chapter: 'lora',
    bundleId: 'lora',
    roleLabel: 'SLAVE · 从机端',
    slotSize: 'small',
    mcu: 'STM32F103CBT6',
    radioChip: '门思 UM402 (433MHz 扩频)',
    debuggerType: 'J-Link 20P',
    antennaType: '433m',
    needsSim: false,
    hasOled: true,
    defaultBaud: 57600,
    defaultAddr: [0x00, 0x00, 0x04, 0x07],
    accent: '#6d28d9',
    features: ['433M 胶棒天线', 'D6/D7 LED + KEY1/2', 'RS485 采集与控电机', '0.96" OLED'],
  },
  nbiot: {
    id: 'nbiot',
    name: 'NB-IoT 通信模块',
    shortName: 'NB-IoT 模块',
    chapter: 'nbiot',
    bundleId: 'nbiot',
    roleLabel: 'BC95-B5 · CoAP上云',
    slotSize: 'small',
    mcu: 'STM32F103CBT6',
    radioChip: '移远 Quectel BC95-B5 (Band5)',
    debuggerType: 'J-Link 20P',
    antennaType: 'gsm',
    needsSim: true,
    hasOled: true,
    defaultBaud: 57600,
    defaultAddr: [0x00, 0x00, 0x04, 0x08],
    accent: '#ea580c',
    features: ['GSM 胶棒天线', 'NB-IoT 物联网卡', 'USART2 9600 AT/CoAP', '0.96" OLED'],
  },
  lte4g: {
    id: 'lte4g',
    name: '4G 通信模块',
    shortName: '4G 模块',
    chapter: 'lte4g',
    bundleId: 'lte4g',
    roleLabel: 'EC20 · TCP/UDP上云',
    slotSize: 'small',
    mcu: 'STM32F103CBT6',
    radioChip: '移远 Quectel EC20 R2.1 (LTE)',
    debuggerType: 'J-Link 20P',
    antennaType: 'gsm',
    needsSim: true,
    hasOled: true,
    defaultBaud: 57600,
    defaultAddr: [0x00, 0x00, 0x04, 0x09],
    accent: '#dc2626',
    features: ['GSM 胶棒天线', 'USIM 卡槽', 'AT+QIOPEN TCP/UDP', '0.96" OLED'],
  },
  stepperMotor: {
    id: 'stepperMotor',
    name: '步进电机执行模块',
    shortName: '步进电机',
    chapter: 'common',
    bundleId: 'lora',
    roleLabel: '28BYJ-48 · 00 00 02 0B',
    slotSize: 'small',
    mcu: 'STM32F103CBT6',
    radioChip: 'ULN2003 + 28BYJ-48 步进电机',
    debuggerType: 'J-Link 20P',
    antennaType: 'none',
    needsSim: false,
    hasOled: false,
    defaultBaud: 57600,
    defaultAddr: [0x00, 0x00, 0x02, 0x0b],
    accent: '#475569',
    features: ['RS485 00 00 02 0B', '0x06 0x59 角度正反转', 'BLE/LoRa/NB/4G 综合联调'],
  },
}

export interface WirelessChapterSpec {
  id: WirelessChapterId
  shortTitle: string
  fullTitle: string
  category: '短距离无线' | '长距离无线'
  chipBadge: string
  defaultModule: WirelessModuleId
  summary: string
}

export const WIRELESS_CHAPTERS: WirelessChapterSpec[] = [
  {
    id: 'wifi',
    shortTitle: 'WiFi',
    fullTitle: 'WiFi 短距离无线通信 (ESP8266)',
    category: '短距离无线',
    chipBadge: 'STM32 + ESP8266',
    defaultModule: 'wifiI',
    summary: 'AT 指令交互、STA/AP 模式、RSSI 扫描、Socket 双向通信与光照无线采集控制。',
  },
  {
    id: 'ble',
    shortTitle: 'BLE 蓝牙',
    fullTitle: 'BLE 低功耗蓝牙 (CC2541 OSAL)',
    category: '短距离无线',
    chipBadge: 'CC2541 · OSAL',
    defaultModule: 'bleI',
    summary: 'OSAL 协议栈、OLED、按键、多任务、AES-128 加解密、主从透传及温湿度/电机综合实验。',
  },
  {
    id: 'zigbee',
    shortTitle: 'ZigBee',
    fullTitle: 'ZigBee 自组网 (CC2530 Z-Stack)',
    category: '短距离无线',
    chipBadge: 'CC2530 · Z-Stack',
    defaultModule: 'zigbeeCoord',
    summary: '多点自组网、广播/组播、星状/树状拓扑、绑定传输、串口收发与温湿度/声光无线控制。',
  },
  {
    id: 'lora',
    shortTitle: 'LoRa',
    fullTitle: 'LoRa 长距离扩频通信 (UM402)',
    category: '长距离无线',
    chipBadge: 'STM32 + UM402',
    defaultModule: 'loraI',
    summary: 'SETA/SETB 433MHz 频点配置、点对点控灯与按键、温湿度采集及步进电机无线控制。',
  },
  {
    id: 'nbiot',
    shortTitle: 'NB-IoT',
    fullTitle: 'NB-IoT 窄带物联网 (BC95-B5)',
    category: '长距离无线',
    chipBadge: 'STM32 + BC95-B5',
    defaultModule: 'nbiot',
    summary: 'AT 交互、CSQ/NUESTATS 信号诊断、扰码配置、入网、UDP/CoAP 上云及温湿度/电机云端控制。',
  },
  {
    id: 'lte4g',
    shortTitle: '4G LTE',
    fullTitle: '4G 移动通信 (Quectel EC20)',
    category: '长距离无线',
    chipBadge: 'STM32 + EC20',
    defaultModule: 'lte4g',
    summary: 'AT 测试、CPIN/CREG/QIACT 开机入网、TCP/UDP 建链及温湿度上云与步进电机云端控制。',
  },
]

export interface WirelessStepSpec {
  id: string
  title: string
  hint: string
}

export interface WirelessExperimentSpec {
  id: string
  chapter: WirelessChapterId
  code: string
  title: string
  isComprehensive?: boolean
  objective: string
  principle: string
  requiredModules: WirelessModuleId[]
  preferredSlots: Record<string, WirelessModuleId>
  needsAntenna?: AntennaType
  needsSim?: boolean
  steps: WirelessStepSpec[]
}

export const WIRELESS_EXPERIMENTS: WirelessExperimentSpec[] = [
  // ===================== 1. WiFi (7 labs) =====================
  {
    id: 'wifi-1',
    chapter: 'wifi',
    code: '1.1',
    title: 'WIFI AT 命令测试实验',
    objective: '掌握 STM32 经 USART2 (115200 bps) 向 ESP8266 发送基础 AT 指令（AT、AT+RST、AT+RESTORE）并判读 OK 回应。',
    principle: 'WiFi 模块上电后运行 AT 透传桥固件，串口助手发送带 \\r\\n 的 AT 指令，ESP8266 返回 OK 或 ready。',
    requiredModules: ['wifiI'],
    preferredSlots: { SL01T: 'wifiI' },
    steps: [
      { id: 'wifi-1-setup', title: '安装 WiFi 模块 I 并上电打开串口', hint: '点【一键装配本实验】或手动装入 SL01T' },
      { id: 'wifi-1-at', title: '发送 AT 测试指令收到 OK', hint: '在 WiFi 控制台点击发送 AT 或手输 AT' },
      { id: 'wifi-1-rst', title: '发送 AT+RST / AT+RESTORE 验证重启', hint: '观察日志出现 ready 与 OLED 刷新' },
    ],
  },
  {
    id: 'wifi-2',
    chapter: 'wifi',
    code: '1.2',
    title: 'WIFI AT 命令配置 STA+AP 实验',
    objective: '通过 AT+CWMODE=3 配置双模，使用 AT+CWSAP 创建热点并用 AT+CWJAP 接入路由。',
    principle: 'ESP8266 支持 CWMODE=1(STA)、2(AP)、3(STA+AP)；创建 AP 时需指定 SSID、密码、信道及加密方式(ECN)。',
    requiredModules: ['wifiI'],
    preferredSlots: { SL01T: 'wifiI' },
    steps: [
      { id: 'wifi-2-mode', title: '发送 AT+CWMODE=3 切至 STA+AP 双模', hint: '在 WiFi 模式配置区选择模式 3 并下发' },
      { id: 'wifi-2-ap', title: '执行 AT+CWSAP 创建本地热点', hint: '配置 SSID、密码与信道后点击建立 AP' },
      { id: 'wifi-2-sta', title: '执行 AT+CWJAP 加入周边 WiFi', hint: '输入热点名与密码完成 STA 关联' },
    ],
  },
  {
    id: 'wifi-3',
    chapter: 'wifi',
    code: '1.3',
    title: 'WIFI RSSI 信号强度实验',
    objective: '使用 AT+CWLAP 扫描周边无线热点列表并读取各热点的 RSSI 场强（dBm）与信道分布。',
    principle: 'ESP8266 在 STA 或 STA+AP 模式下支持 AT+CWLAP，逐行返回 +CWLAP:(ecn,ssid,rssi,mac,ch)。',
    requiredModules: ['wifiI'],
    preferredSlots: { SL01T: 'wifiI' },
    steps: [
      { id: 'wifi-3-mode', title: '确保处于 STA/STA+AP 模式', hint: '先发送 AT+CWMODE=1 或 3' },
      { id: 'wifi-3-scan', title: '执行 AT+CWLAP 扫描周边热点 RSSI', hint: '点击【扫描周边热点 (AT+CWLAP)】查看信号柱状图' },
    ],
  },
  {
    id: 'wifi-4',
    chapter: 'wifi',
    code: '1.4',
    title: 'WIFI STA 客户端模式实验',
    objective: '配置 WiFi 模块 II 为 STA 客户端，接入指定热点并经 AT+CIPSTART 建立 TCP 客户端连接发送数据。',
    principle: 'STA 模式下依次执行 CWMODE=1 -> CWJAP -> CIPMUX=0 -> CIPSTART="TCP",ip,port -> CIPSEND。',
    requiredModules: ['wifiII'],
    preferredSlots: { SL02T: 'wifiII' },
    steps: [
      { id: 'wifi-4-join', title: 'STA 接入热点并分配 IP', hint: '发送 AT+CWMODE=1 与 AT+CWJAP' },
      { id: 'wifi-4-tcp', title: '建立 TCP Client 连接 (AT+CIPSTART)', hint: '点击建立 TCP 连接并观察 CONNECT OK' },
      { id: 'wifi-4-send', title: '经 AT+CIPSEND 发送客户端报文', hint: '输入文本并点击发送' },
    ],
  },
  {
    id: 'wifi-5',
    chapter: 'wifi',
    code: '1.5',
    title: 'WIFI STA 服务端模式实验',
    objective: '开启多连接 AT+CIPMUX=1 与本地服务端口 AT+CIPSERVER=1,8080，响应远程客户端接入。',
    principle: 'ESP8266 开启 CIPSERVER 前必须先置 CIPMUX=1，监听指定端口并等待客户端 Socket 接入。',
    requiredModules: ['wifiI'],
    preferredSlots: { SL01T: 'wifiI' },
    steps: [
      { id: 'wifi-5-ap', title: '创建 AP 或 STA 联网获得本机 IP', hint: '配置 AP 热点或 STA 入网' },
      { id: 'wifi-5-srv', title: '开启 CIPMUX=1 与 CIPSERVER 监听端口', hint: '点击【启动 TCP 服务端】监听 8080' },
      { id: 'wifi-5-push', title: '向已接入连接下发测试数据', hint: '经 AT+CIPSEND=0,<len> 下发数据' },
    ],
  },
  {
    id: 'wifi-6',
    chapter: 'wifi',
    code: '1.6',
    title: 'WIFI Socket 双向通信应用实验',
    objective: '装配 WiFi 模块 I (HOST/Server) 与模块 II (SLAVE/Client)，实现两块板之间的无线 Socket 双向互传。',
    principle: '模块 I 建热点与 TCP Server (192.168.4.1:8080)，模块 II 以 STA+TCP Client 连入后双方经 CIPSEND/+IPD 双向通信。',
    requiredModules: ['wifiI', 'wifiII'],
    preferredSlots: { SL01T: 'wifiI', SL02T: 'wifiII' },
    steps: [
      { id: 'wifi-6-link', title: '建立 WiFi I (Server) 与 WiFi II (Client) 无线连接', hint: '点【一键建立双板 Socket 链路】或分步配置' },
      { id: 'wifi-6-h2s', title: 'HOST -> SLAVE 发送无线消息', hint: '观察模块 II OLED 与日志收到 +IPD' },
      { id: 'wifi-6-s2h', title: 'SLAVE -> HOST 回传无线消息', hint: '验证全双工 Socket 双向可达' },
    ],
  },
  {
    id: 'wifi-7',
    chapter: 'wifi',
    code: '1.7',
    title: 'WIFI 光照无线采集与控制实验',
    isComprehensive: true,
    objective: 'SLAVE 经 RS485 向传感器采集光照强度 (0x04 0x47) 并无线传给 HOST 显示，HOST 下发 D6=ON/OFF 无线控制从机 LED。',
    principle: '结合泛太 RS485 采集帧 (FE 1F ... 04 47 ... CRC8 FF) 与 ESP8266 TCP 通道，复现《实验7》完整双向闭环。',
    requiredModules: ['wifiI', 'wifiII', 'cc2530SensorI'],
    preferredSlots: { SL01T: 'wifiI', SL02T: 'wifiII', SL03T: 'cc2530SensorI' },
    steps: [
      { id: 'wifi-7-link', title: '装配双 WiFi + 传感器并建立 TCP 链路', hint: '使用【一键装配本实验】并建链' },
      { id: 'wifi-7-lux', title: '触发无线光照采集 (RS485 0x04 0x47 -> WiFi)', hint: '调节环境光照滑块后点【采集光照并无线回传】' },
      { id: 'wifi-7-d6', title: '无线下发 D6=ON / D6=OFF 控制从机指示灯', hint: '观察底座上 WiFi 模块 II 的 D6 指示灯实时亮灭' },
    ],
  },

  // ===================== 2. BLE 蓝牙 (8 labs) =====================
  {
    id: 'ble-1',
    chapter: 'ble',
    code: '2.1',
    title: 'OSAL 协议栈工程解析',
    objective: '理解 TI CC2541 BLE-Stack 的 OSAL 任务表 tasksArr[]、osalInitTasks() 与事件位掩码调度机制。',
    principle: 'OSAL 通过轮询 tasksEvents[] 数组调度各层任务（LL、HAL、HCI、L2CAP、GAP、GATT 及用户应用任务）。',
    requiredModules: ['bleI'],
    preferredSlots: { SL01T: 'bleI' },
    steps: [
      { id: 'ble-1-init', title: '上电并执行 OSAL 任务表自检', hint: '在 BLE 控制台点击【查询 OSAL 任务表与初始化】' },
      { id: 'ble-1-src', title: '对照查看 OSAL_simpleBLECentral.c 实板源码', hint: '可切到【源码学习与烧录】查看 tasksArr[]' },
    ],
  },
  {
    id: 'ble-2',
    chapter: 'ble',
    code: '2.2',
    title: 'OSAL OLED 显示控制实验',
    objective: '调用 HalLcdWriteString() / HalLcdWriteValue() 经 I2C (SCL=P1_2, SDA=P2_0) 控制 0.96" OLED 显示字符与数值。',
    principle: 'CC2541 在 HAL 层封装了 4 行 OLED 驱动接口，支持按行刷新文本与十/十六进制数值。',
    requiredModules: ['bleI'],
    preferredSlots: { SL01T: 'bleI' },
    steps: [
      { id: 'ble-2-oled', title: '下发文本刷新 BLE 模块 I 的 OLED 屏幕', hint: '输入自定义文本点击【HalLcdWriteString 刷新】并观察底座板载 OLED' },
    ],
  },
  {
    id: 'ble-3',
    chapter: 'ble',
    code: '2.3',
    title: 'OSAL 按键输入检测实验',
    objective: '掌握 KEY_CHANGE 系统消息分发机制，按下模块 KEY1(P0_6) / KEY2(P0_1) / KEY3(P1_1) 触发响应。',
    principle: 'HAL 按键扫描捕获电平变化后通过 osal_msg_send() 投递 KEY_CHANGE 事件至应用层 HandleKeys()。',
    requiredModules: ['bleI'],
    preferredSlots: { SL01T: 'bleI' },
    steps: [
      { id: 'ble-3-key', title: '按下底座或控制台的 KEY1 / KEY2 / KEY3', hint: '观察 OLED 显示对应按键编号与 OSAL 事件日志' },
    ],
  },
  {
    id: 'ble-4',
    chapter: 'ble',
    code: '2.4',
    title: 'OSAL 多任务处理实验',
    objective: '演示 OSAL 软定时器并发执行任务 1（LED1 1s 闪烁）与任务 2（sum 1s 累加），支持 KEY1/2/3 启停与刷新。',
    principle: '通过 osal_start_timerEx() 为不同事件位注册独立定时周期，实现无抢占协作式多任务并发。',
    requiredModules: ['bleI'],
    preferredSlots: { SL01T: 'bleI' },
    steps: [
      { id: 'ble-4-start', title: '启动 OSAL 双任务（LED1 闪烁 + sum 累加）', hint: '点击【启动双任务调度】观察板载 LED1 与 OLED 计数' },
      { id: 'ble-4-ctrl', title: '通过 KEY1/KEY2 控制任务暂停或恢复', hint: '点击 KEY1 切换 LED 任务、KEY2 切换计数任务' },
    ],
  },
  {
    id: 'ble-5',
    chapter: 'ble',
    code: '2.5',
    title: 'OSAL 数据加解密实验',
    objective: '调用 CC2541 硬件 AES-128 协处理器完成明文加密与解密对比，验证正确密钥 vs 错误密钥结果差异。',
    principle: '实板 DataAesEncryptAndDecrypTest() 使用 16 字节密钥对明文分组执行 AES-128-ECB 加密，解密密钥偏差 1 bit 即乱码。',
    requiredModules: ['bleI'],
    preferredSlots: { SL01T: 'bleI' },
    steps: [
      { id: 'ble-5-enc', title: '执行 AES-128 加密生成密文', hint: '输入明文与 16B 密钥后点击【AES-128 加密】' },
      { id: 'ble-5-dec', title: '分别用正确密钥与错误密钥解密验证', hint: '对比解密成功与密钥错误时的还原输出' },
    ],
  },
  {
    id: 'ble-6',
    chapter: 'ble',
    code: '2.6',
    title: 'OSAL 主从一体串口透传实验',
    objective: '通过 AT 指令切换 BLE 模块 I (Central) 与模块 II (Peripheral) 角色并建立 GATT Char6 串口透传通道。',
    principle: '主从一体固件支持 AT+ROLE 配置主从角色、扫描连接并开启 Char6 Notify 实现无线串口全双工透传。',
    requiredModules: ['bleI', 'bleII'],
    preferredSlots: { SL01T: 'bleI', SL02T: 'bleII' },
    steps: [
      { id: 'ble-6-conn', title: 'Central 扫描并连接 Peripheral 开启 Notify', hint: '点击【扫描并建立 BLE 连接】' },
      { id: 'ble-6-tx', title: '主从双向透传测试数据', hint: '发送数据并观察对端 OLED 与串口日志' },
    ],
  },
  {
    id: 'ble-7',
    chapter: 'ble',
    code: '2.7',
    title: '基于 BLE 的温湿度无线采集实验',
    isComprehensive: true,
    objective: '从机采 RS485 温湿度 (0x04 0x01/1B)，按 20 字节分包头 [(total<<4)|seq, rand] 无线发给主机重组并显示。',
    principle: '因 BLE 4.0 单包 MTU 上限 20 字节，实板 firmware 将 21 字节泛太帧拆成 2 个 BLE 包（每包 2B 头 + 18B 载荷）后在主机侧还原并校验 CRC8。',
    requiredModules: ['bleI', 'bleII', 'cc2530SensorI'],
    preferredSlots: { SL01T: 'bleI', SL02T: 'bleII', SL03T: 'cc2530SensorI' },
    steps: [
      { id: 'ble-7-conn', title: '建立 BLE I ↔ BLE II 无线连接', hint: '点击【扫描并建立 BLE 连接】' },
      { id: 'ble-7-th', title: '触发 BLE 分包采集温湿度并在主机 OLED 显示', hint: '观察 20B 分包重组日志与泛太 CRC8 协议帧' },
    ],
  },
  {
    id: 'ble-8',
    chapter: 'ble',
    code: '2.8',
    title: '基于 BLE 的电机无线控制实验',
    isComprehensive: true,
    objective: '在主机串口输入角度 (-360~360) 经 BLE 无线下发至从机，从机经 RS485 发送 0x06 0x59 驱动步进电机旋转。',
    principle: '主机将正/负角度编码为顺时针(0x01)/逆时针(0x02)的 0x06 0x59 泛太帧，经 BLE Char6 转发给从机执行。',
    requiredModules: ['bleI', 'bleII', 'stepperMotor'],
    preferredSlots: { SL01T: 'bleI', SL02T: 'bleII', SL03T: 'stepperMotor' },
    steps: [
      { id: 'ble-8-conn', title: '装配双 BLE + 步进电机并建立蓝牙连接', hint: '先建立 BLE 连接' },
      { id: 'ble-8-motor', title: '下发旋转角度驱动步进电机转动', hint: '输入如 90 或 -180 点击【无线驱动步进电机】并观察底座电机指针旋转' },
    ],
  },

  // ===================== 3. ZigBee (8 labs) =====================
  {
    id: 'zigbee-1',
    chapter: 'zigbee',
    code: '3.1',
    title: 'Z-Stack 协议栈工程解析',
    objective: '掌握 CC2530 Z-Stack 协议栈层级结构、f8wConfig.cfg 信道/PAN ID 参数及 SampleApp 端点注册流程。',
    principle: 'Z-Stack 基于 OSAL 运行 MAC/NWK/APS/ZDO/AF 五层，通过 DEFAULT_CHANLIST (默认 Ch11) 与 PAN ID 确定网络域。',
    requiredModules: ['zigbeeCoord'],
    preferredSlots: { SL01T: 'zigbeeCoord' },
    needsAntenna: '2.4g',
    steps: [
      { id: 'zigbee-1-boot', title: '安装协调器与 2.4G 天线并启动建网', hint: '点击【协调器建网】查看 ShortAddr=0x0000 与 PAN ID' },
    ],
  },
  {
    id: 'zigbee-2',
    chapter: 'zigbee',
    code: '3.2',
    title: 'ZigBee 多点自组织组网实验',
    objective: '协调器建立 PAN 网络，传感器节点 I (Router) 与节点 II (EndDevice) 自动入网并周期上报 6B 拓扑心跳帧。',
    principle: '节点入网后每 5s 向协调器上报 6 字节拓扑帧 FF [LocalH] [LocalL] [ParentH] [ParentL] [NodeID]。',
    requiredModules: ['zigbeeCoord', 'cc2530SensorI', 'cc2530SensorII'],
    preferredSlots: { SL01T: 'zigbeeCoord', SL02T: 'cc2530SensorI', SL03T: 'cc2530SensorII' },
    needsAntenna: '2.4g',
    steps: [
      { id: 'zigbee-2-form', title: '协调器建网并允许终端入网', hint: '点击【启动协调器建网】' },
      { id: 'zigbee-2-join', title: 'Router 与 EndDevice 入网并上报 6B 心跳帧', hint: '点击【节点入网并上报心跳】观察短地址分配与 FF.. 心跳' },
    ],
  },
  {
    id: 'zigbee-3',
    chapter: 'zigbee',
    code: '3.3',
    title: 'ZigBee 信息广播与组播实验',
    objective: '对比短地址 0xFFFF 全网广播与 Group 0x0001 组播转发范围，验证加组/退组对接收的影响。',
    principle: 'SampleApp 使用 AddrBroadcast (0xFFFF) 广播与 afAddrGroup (0x0001) 组播；KEY2 可动态将节点移出/加入 Group 1。',
    requiredModules: ['zigbeeCoord', 'cc2530SensorI', 'cc2530SensorII'],
    preferredSlots: { SL01T: 'zigbeeCoord', SL02T: 'cc2530SensorI', SL03T: 'cc2530SensorII' },
    needsAntenna: '2.4g',
    steps: [
      { id: 'zigbee-3-bc', title: '发送 0xFFFF 全网广播消息', hint: '确认所有已入网节点均收到广播' },
      { id: 'zigbee-3-mc', title: '调整节点 Group 0x0001 成员后发送组播', hint: '将节点 II 移出 Group 1 再发组播，验证仅组内节点响应' },
    ],
  },
  {
    id: 'zigbee-4',
    chapter: 'zigbee',
    code: '3.4',
    title: 'ZigBee 网络拓扑实验（星状/树状图）',
    objective: '切换星状（直连协调器）与树状（经 Router 多跳中继）父子关系，实时绘制网络拓扑结构图。',
    principle: '依据各节点上报的 (LocalAddr, ParentAddr) 二元组实时还原星状或树状多跳路由路径。',
    requiredModules: ['zigbeeCoord', 'cc2530SensorI', 'cc2530SensorII'],
    preferredSlots: { SL01T: 'zigbeeCoord', SL02T: 'cc2530SensorI', SL03T: 'cc2530SensorII' },
    needsAntenna: '2.4g',
    steps: [
      { id: 'zigbee-4-star', title: '构建星状拓扑并查看实时拓扑图', hint: '两节点父地址均为 0x0000' },
      { id: 'zigbee-4-tree', title: '切换为树状多跳拓扑（EndDevice 经 Router 转发）', hint: '观察拓扑 SVG 连线变为 Coord -> Router -> EndDevice' },
    ],
  },
  {
    id: 'zigbee-5',
    chapter: 'zigbee',
    code: '3.5',
    title: 'ZigBee Z-Stack 绑定传输实验',
    objective: '通过 ZDP Match_Desc_Req 建立源节点与目标节点的绑定表，无需指定短地址即可自动单播传输。',
    principle: '绑定表在 APS 层维护 (ClusterID -> DestAddr) 映射，调用 AF_DataRequest(AddrNotPresent) 自动寻址投递。',
    requiredModules: ['zigbeeCoord', 'cc2530SensorI', 'cc2530SensorII'],
    preferredSlots: { SL01T: 'zigbeeCoord', SL02T: 'cc2530SensorI', SL03T: 'cc2530SensorII' },
    needsAntenna: '2.4g',
    steps: [
      { id: 'zigbee-5-bind', title: '建立传感节点 I -> 节点 II 绑定表', hint: '点击【建立 APS 绑定】' },
      { id: 'zigbee-5-send', title: '触发绑定传输（AddrNotPresent）', hint: '点击【按绑定表发送】观察自动单播到达' },
    ],
  },
  {
    id: 'zigbee-6',
    chapter: 'zigbee',
    code: '3.6',
    title: 'ZigBee Z-Stack 串口收发实验',
    objective: '配置 MT_UART_DEFAULT_BAUDRATE=57600，验证 PC 串口与协调器/终端之间的无线透传互发。',
    principle: 'CC2530 通过 HalUARTRead/Write 接管串口，将串口数据封装进 AF 无线帧送达对端串口输出。',
    requiredModules: ['zigbeeCoord', 'cc2530SensorI'],
    preferredSlots: { SL01T: 'zigbeeCoord', SL02T: 'cc2530SensorI' },
    needsAntenna: '2.4g',
    steps: [
      { id: 'zigbee-6-uart', title: '通过 57600 串口向 ZigBee 节点无线透传文本', hint: '输入字符点击【串口无线透传】验证双端日志回显' },
    ],
  },
  {
    id: 'zigbee-7',
    chapter: 'zigbee',
    code: '3.7',
    title: 'ZigBee 温湿度无线采集实验',
    isComprehensive: true,
    objective: 'CC2530 传感节点 I 读取温湿度并封成泛太 0x04 帧经 AF_DataRequest 发往协调器，协调器串口打印温湿度。',
    principle: 'SampleApp_SendTempData() / SendHumiData() 将 10× 温湿度写入泛太 0x04 0x02 / 0x1C 帧，协调器解包并刷新 OLED。',
    requiredModules: ['zigbeeCoord', 'cc2530SensorI'],
    preferredSlots: { SL01T: 'zigbeeCoord', SL02T: 'cc2530SensorI' },
    needsAntenna: '2.4g',
    steps: [
      { id: 'zigbee-7-net', title: '建立 ZigBee 网络并连接传感节点 I', hint: '确保协调器已建网且节点已入网' },
      { id: 'zigbee-7-th', title: '无线采集温湿度并在协调器打印气温/湿度', hint: '可调节环境滑块后点【触发温湿度无线采集】' },
    ],
  },
  {
    id: 'zigbee-8',
    chapter: 'zigbee',
    code: '3.8',
    title: 'ZigBee 声光无线控制实验',
    isComprehensive: true,
    objective: '经协调器下发无线声光控制指令，远程开关 CC2530 节点 II 的蜂鸣器 (0x06 0x2D) 与 LED (0x06 0x31)。',
    principle: '协调器串口接收开/关指令并经 AF 发至终端，终端组包泛太 0x06 控制帧驱动声光报警执行器。',
    requiredModules: ['zigbeeCoord', 'cc2530SensorII'],
    preferredSlots: { SL01T: 'zigbeeCoord', SL02T: 'cc2530SensorII' },
    needsAntenna: '2.4g',
    steps: [
      { id: 'zigbee-8-net', title: '协调器建网并关联声光节点 II', hint: '完成组网连接' },
      { id: 'zigbee-8-ctrl', title: '无线控制节点 II 蜂鸣器与 LED 开关', hint: '观察底座节点 II 声光指示状态变化与 0x06 报文' },
    ],
  },

  // ===================== 4. LoRa (4 labs) =====================
  {
    id: 'lora-1',
    chapter: 'lora',
    code: '4.1',
    title: 'LoRa 参数配置实验',
    objective: '置 SETA=1、SETB=1 进入门思 UM402 配置模式，下发 23B Tab_LORA_SET 设置工作频率 (420~500 MHz) 并验证 0x24 回码。',
    principle: 'LORA_KHZ（默认 422000 kHz）拆分为 3 字节大端填入 Tab_LORA_SET[9..11]；配置成功后需将 SETA/SETB 拉低切回透传态。',
    requiredModules: ['loraI'],
    preferredSlots: { SL01T: 'loraI' },
    needsAntenna: '433m',
    steps: [
      { id: 'lora-1-ant', title: '安装 LoRa 模块 I 并旋紧 433M 胶棒天线', hint: '在硬件道具区确认 433M 天线已接入' },
      { id: 'lora-1-cfg', title: '下发 23B Tab_LORA_SET 配置频率并收到 0x24 回码', hint: '在 LoRa 参数配置区输入 420000~500000 kHz 后点击【写入 UM402 参数】' },
    ],
  },
  {
    id: 'lora-2',
    chapter: 'lora',
    code: '4.2',
    title: 'LoRa 点对点通信实验',
    objective: '在同频点下，主机串口（注意不勾选发送新行）发 D6=ON/OFF、D7=ON/OFF 控从机灯；按从机 KEY1/KEY2 主机回显。',
    principle: '实板主机严格匹配无 \\r\\n 的 ASCII 指令，校验通过回复 "Command format OK." 并经 433MHz 无线透传至从机；若两板频点不同则丢包。',
    requiredModules: ['loraI', 'loraII'],
    preferredSlots: { SL01T: 'loraI', SL02T: 'loraII' },
    needsAntenna: '433m',
    steps: [
      { id: 'lora-2-freq', title: '确认 LoRa I 与 LoRa II 工作频率一致', hint: '默认均为 422000 kHz，也可尝试改错频点观察通信中断' },
      { id: 'lora-2-led', title: '主机发送无换行 D6=ON / D7=ON 控制从机 LED', hint: '注意取消【附加 \\r\\n】勾选再发送，否则体验实板报错' },
      { id: 'lora-2-key', title: '按下从机 KEY1 或 KEY2 验证主机回显', hint: '点击底座 LoRa II 的 KEY1/KEY2，主机串口打印 KEY1 pressed!' },
    ],
  },
  {
    id: 'lora-3',
    chapter: 'lora',
    code: '4.3',
    title: 'LoRa 温湿度无线采集实验',
    isComprehensive: true,
    objective: '从机通过 RS485 采集温湿度传感器 (0x04 0x01/0x1B) 经 LoRa 无线回传主机，在主机 OLED 显示 Temp 与 Humi。',
    principle: '从机每周期向 00 00 02 11 发温度/湿度采集帧，将应答帧经 UM402 透明转发给主机，主机校验 CRC8 并刷新 OLED。',
    requiredModules: ['loraI', 'loraII', 'cc2530SensorI'],
    preferredSlots: { SL01T: 'loraI', SL02T: 'loraII', SL03T: 'cc2530SensorI' },
    needsAntenna: '433m',
    steps: [
      { id: 'lora-3-setup', title: '装配 LoRa I/II + 传感节点 I（433M 天线）', hint: '点击【一键装配本实验】' },
      { id: 'lora-3-th', title: '采集温湿度经 433MHz 传回主机 OLED 显示', hint: '点击【触发 LoRa 温湿度采集】并调节温湿度滑块复测' },
    ],
  },
  {
    id: 'lora-4',
    chapter: 'lora',
    code: '4.4',
    title: 'LoRa 步进电机无线控制实验',
    isComprehensive: true,
    objective: '主机串口发送无换行角度 (-360~360) 经 LoRa 无线下发，从机转为 RS485 0x06 0x59 帧驱动步进电机精准转动。',
    principle: '角度为正顺时针 (0x01)、为负逆时针 (0x02)、0 停止 (0x03)，主机 OLED 显示目标角度并由从机驱动 28BYJ-48 步进电机。',
    requiredModules: ['loraI', 'loraII', 'stepperMotor'],
    preferredSlots: { SL01T: 'loraI', SL02T: 'loraII', SL03T: 'stepperMotor' },
    needsAntenna: '433m',
    steps: [
      { id: 'lora-4-setup', title: '装配 LoRa I/II + 步进电机执行模块', hint: '确认 433M 天线已接入且两板频点一致' },
      { id: 'lora-4-motor', title: '发送 -360~360 角度指令远程驱动步进电机', hint: '不带换行发送 180 或 -90，观察步进电机旋转与 0x06 0x59 帧' },
    ],
  },

  // ===================== 5. NB-IoT (8 labs) =====================
  {
    id: 'nbiot-1',
    chapter: 'nbiot',
    code: '5.1',
    title: 'NB-IoT 模块 AT 指令交互实验',
    objective: '掌握 STM32 经 USART2 (9600 bps) 与移远 BC95-B5 交互基础 AT 指令（AT、AT+CGMR、AT+CGSN=1、AT+CIMI）。',
    principle: 'PA5=NB_PW_EN 低电平拉通 BC95 供电后，发送 AT 返回 OK；查询 IMSI (AT+CIMI) 需要已插入 NB-IoT 物联网卡。',
    requiredModules: ['nbiot'],
    preferredSlots: { SL01T: 'nbiot' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'nbiot-1-at', title: '发送 AT 测试串口连通性收到 OK', hint: '在 NB-IoT 控制台发送 AT' },
      { id: 'nbiot-1-imei', title: '查询 IMEI (AT+CGSN=1) 与 IMSI (AT+CIMI)', hint: '确认物联网卡已插入，否则 AT+CIMI 报错' },
    ],
  },
  {
    id: 'nbiot-2',
    chapter: 'nbiot',
    code: '5.2',
    title: 'NB-IoT 信号强度查询实验',
    objective: '执行 AT+CSQ 与 AT+NUESTATS 查询窄带蜂窝信号质量（CSQ、RSRP、RSRQ、SNR 与覆盖等级 CEL 0/1/2）。',
    principle: 'CSQ 有效范围 0~31（99 表示无信号，>5 可正常通信）；NUESTATS 反映真实小区 RSRP(dBm) 与 ECL 覆盖增强等级。',
    requiredModules: ['nbiot'],
    preferredSlots: { SL01T: 'nbiot' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'nbiot-2-csq', title: '执行 AT+CSQ 查询信号质量', hint: '可尝试拔掉 GSM 天线对比 CSQ=99 无信号现象' },
      { id: 'nbiot-2-stat', title: '执行 AT+NUESTATS 查看 RSRP/SNR/ECL 指标', hint: '在信号仪表盘查看深度覆盖指标' },
    ],
  },
  {
    id: 'nbiot-3',
    chapter: 'nbiot',
    code: '5.3',
    title: 'NB-IoT 扰码配置实验',
    objective: '在关射频态 (AT+CFUN=0) 下配置 CR_0354_0338_SCRAMBLING 与 CR_0859_SI_AVOID 扰码开关，并 AT+NRB 重启生效。',
    principle: '不同基站版本对 NPDSCH 扰码要求不同；实板必须先 AT+CFUN=0 再改 AT+NCONFIG，最后 AT+NRB 复位生效。',
    requiredModules: ['nbiot'],
    preferredSlots: { SL01T: 'nbiot' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'nbiot-3-cfun0', title: '先发送 AT+CFUN=0 关闭射频协议栈', hint: '未关闭射频直接改 NCONFIG 会返回 ERROR' },
      { id: 'nbiot-3-scram', title: '配置 SCRAMBLING 与 SI_AVOID 并执行 AT+NRB 重启', hint: '点击【配置扰码并重启】完成写入' },
    ],
  },
  {
    id: 'nbiot-4',
    chapter: 'nbiot',
    code: '5.4',
    title: 'NB-IoT 开机入网实验',
    objective: '按规范执行 AUTOCONNECT=TRUE -> CFUN=1 -> CEREG? 查询，确认附着到电信 Band5 NB-IoT 核心网获取 IP。',
    principle: 'AT+CEREG? 返回 +CEREG:0,1（本地注册）或 0,5（漫游注册）即表示入网成功，AT+CGPADDR 可读取核心网分配 IP。',
    requiredModules: ['nbiot'],
    preferredSlots: { SL01T: 'nbiot' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'nbiot-4-attach', title: '执行开机入网序列 (AUTOCONNECT / CFUN=1)', hint: '点击【一键开机入网】或手动逐步下发' },
      { id: 'nbiot-4-cereg', title: '查询 AT+CEREG? 确认状态为 0,1 并获取 IP', hint: '观察 OLED 显示 Online 与分配的 IP 地址' },
    ],
  },
  {
    id: 'nbiot-5',
    chapter: 'nbiot',
    code: '5.5',
    title: 'NB-IoT 发送数据实验 (UDP)',
    objective: '通过 AT+NSOCR=DGRAM,17,5683,1 创建 UDP Socket，使用 AT+NSOST 发送十六进制数据并通过 AT+NSORF 接收回包。',
    principle: 'BC95 UDP 传输要求负载以 ASCII HEX 串编码（长度需与字节数严格一致），收到云端下行时上报 +NSONMI 通知。',
    requiredModules: ['nbiot'],
    preferredSlots: { SL01T: 'nbiot' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'nbiot-5-sock', title: '创建 UDP Socket (AT+NSOCR)', hint: '先确保已完成 NB-IoT 入网' },
      { id: 'nbiot-5-send', title: '经 AT+NSOST 发送 HEX 数据并读取下行回显', hint: '输入文本/HEX 点击【NSOST 发送 UDP】' },
    ],
  },
  {
    id: 'nbiot-6',
    chapter: 'nbiot',
    code: '5.6',
    title: 'NB-IoT CoAP 协议接入平台实验',
    objective: '按照 coapself.c 协议栈封装 CoAP Observe / POST 报文，订阅 /downstream/{deviceId} 并推送 JSON 至泛太云平台。',
    principle: 'CoAP 运行于 UDP 5683 端口，实板将 CoAP 帧编码为十六进制串经 AT+NSOST 发送，并自动回复 6000... Confirmable ACK。',
    requiredModules: ['nbiot'],
    preferredSlots: { SL01T: 'nbiot' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'nbiot-6-obs', title: '订阅泛太云 /downstream/{deviceId} 通道', hint: '点击【CoAP 注册并订阅下行】' },
      { id: 'nbiot-6-post', title: 'POST CoAP JSON 至 /upstream/{deviceId}', hint: '观察虚拟云平台面板收到设备上线与报文' },
    ],
  },
  {
    id: 'nbiot-7',
    chapter: 'nbiot',
    code: '5.7',
    title: 'NB-IoT 温湿度采集实验',
    isComprehensive: true,
    objective: 'STM32 经 RS485 采集温湿度传感器 (0x04 0x01/1B)，按实板 JSON 协议通过 BC95 CoAP 上传至泛太云平台。',
    principle: '打包 {"deviceId","sensorId","key","data":{"value"},"code","connecttype":"CoAP","trantype":"modbus"} 经 UDP 5683 上云。',
    requiredModules: ['nbiot', 'cc2530SensorI'],
    preferredSlots: { SL01T: 'nbiot', SL02T: 'cc2530SensorI' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'nbiot-7-net', title: 'NB-IoT 入网并建立 CoAP 云平台通道', hint: '确认 SIM 卡与 GSM 天线均已就绪' },
      { id: 'nbiot-7-upload', title: '采 RS485 温湿度并经 CoAP 上报云平台', hint: '点击【采集温湿度并 CoAP 上云】，观察云端曲线与 JSON 报文' },
    ],
  },
  {
    id: 'nbiot-8',
    chapter: 'nbiot',
    code: '5.8',
    title: 'NB-IoT 步进电机控制实验',
    isComprehensive: true,
    objective: '在虚拟泛太云平台下发步进电机控制指令，经 CoAP /downstream 推送至 BC95，STM32 转 RS485 0x06 0x59 驱动电机。',
    principle: '云端下行 JSON -> +NSONMI 通知 -> AT+NSORF 取出 -> STM32 回复 6000 ACK -> 发送 RS485 0x06 0x59 控制 28BYJ-48。',
    requiredModules: ['nbiot', 'stepperMotor'],
    preferredSlots: { SL01T: 'nbiot', SL02T: 'stepperMotor' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'nbiot-8-obs', title: 'NB-IoT 入网并订阅 /downstream 下行指令', hint: '装配 NB-IoT + 步进电机并订阅下行' },
      { id: 'nbiot-8-cmd', title: '从云平台下发角度命令远程驱动步进电机', hint: '在云端控制区下发正反转角度并观察电机转动' },
    ],
  },

  // ===================== 6. 4G LTE (6 labs) =====================
  {
    id: 'lte4g-1',
    chapter: 'lte4g',
    code: '6.1',
    title: '4G AT 命令测试实验',
    objective: '掌握移远 EC20 R2.1 基础 AT 指令交互：AT、ATI、AT+CPIN?、AT+CSQ、AT+QISDE=0。',
    principle: 'EC20 经 USART2 (115200 bps) 接收 AT 指令，AT+CPIN? 检查 SIM 卡就绪 (+CPIN: READY)，未插卡返回 CME ERROR: 10。',
    requiredModules: ['lte4g'],
    preferredSlots: { SL01T: 'lte4g' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'lte4g-1-at', title: '发送 AT 与 ATI 验证 EC20 响应', hint: '观察模块型号 Quectel EC20 R2.1' },
      { id: 'lte4g-1-cpin', title: '执行 AT+CPIN? 核验 USIM 卡状态', hint: '可拔掉 SIM 卡验证 +CME ERROR: 10 故障现象' },
    ],
  },
  {
    id: 'lte4g-2',
    chapter: 'lte4g',
    code: '6.2',
    title: '4G 开机入网实验',
    objective: '依次执行 CPIN? -> CREG? -> CGREG? -> QICSGP=1 -> QIACT=1 完成 LTE 附着与 PDP 场景激活。',
    principle: 'EC20 必须先完成 CS/PS 域注册 (+CREG: 0,1 / +CGREG: 0,1)，再经 AT+QIACT=1 激活移动宽带 IP 通道。',
    requiredModules: ['lte4g'],
    preferredSlots: { SL01T: 'lte4g' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'lte4g-2-reg', title: '完成 CREG/CGREG 网络注册与 QIACT 激活', hint: '点击【4G 一键开机入网】并查看 OLED IP 显示' },
    ],
  },
  {
    id: 'lte4g-3',
    chapter: 'lte4g',
    code: '6.3',
    title: '4G TCP 通信实验',
    objective: '使用 AT+QIOPEN=1,0,"TCP",ip,port,0,1 建立 TCP 长连接，并通过 AT+QISEND 发送数据与接收 +QIURC 回显。',
    principle: 'EC20 以直吐模式 (access_mode=1) 建立 TCP Socket 0，收到云端回包立即触发 +QIURC: "recv",0 主动上报。',
    requiredModules: ['lte4g'],
    preferredSlots: { SL01T: 'lte4g' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'lte4g-3-open', title: '执行 AT+QIOPEN 建立 TCP 连接', hint: '先完成 4G 入网再打开 TCP Socket' },
      { id: 'lte4g-3-send', title: '通过 AT+QISEND 发送 TCP 数据并收到云端 ACK', hint: '观察 SEND OK 与 +QIURC 下行回显' },
    ],
  },
  {
    id: 'lte4g-4',
    chapter: 'lte4g',
    code: '6.4',
    title: '4G UDP 通信实验',
    objective: '使用 AT+QIOPEN=1,0,"UDP",ip,port,0,1 建立 UDP 通道并对比 TCP/UDP 报文传输特性。',
    principle: 'UDP 无需三次握手即可经 AT+QISEND 发送数据报，适合轻量周期心跳与遥测上报。',
    requiredModules: ['lte4g'],
    preferredSlots: { SL01T: 'lte4g' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'lte4g-4-open', title: '建立 4G UDP 通道 (AT+QIOPEN UDP)', hint: '切换协议为 UDP 并建立连接' },
      { id: 'lte4g-4-send', title: '经 AT+QISEND 发送 UDP 数据报', hint: '观察云平台收到 UDP 遥测包' },
    ],
  },
  {
    id: 'lte4g-5',
    chapter: 'lte4g',
    code: '6.5',
    title: '4G 温湿度采集实验',
    isComprehensive: true,
    objective: '4G 模块经 RS485 采集温湿度 (0x04 0x01/1B)，按 LTE4G.h 中 deviceID 与 FT_KEY 组装 JSON 经 TCP 上云。',
    principle: '实板 handle.c 将温湿度拼入 {"deviceId","sensorId","key","data":{"value"},"code","connecttype":"TCP","trantype":"modbus"} 经 QISEND 上传。',
    requiredModules: ['lte4g', 'cc2530SensorI'],
    preferredSlots: { SL01T: 'lte4g', SL02T: 'cc2530SensorI' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'lte4g-5-conn', title: '4G 入网并建立泛太云 TCP 连接', hint: '确认 SIM 卡、GSM 天线已就绪并建链' },
      { id: 'lte4g-5-upload', title: '采集温湿度并经 TCP JSON 上传云平台', hint: '点击【采集温湿度并 4G 上云】，查看云平台实时数值' },
    ],
  },
  {
    id: 'lte4g-6',
    chapter: 'lte4g',
    code: '6.6',
    title: '4G 步进电机控制实验',
    isComprehensive: true,
    objective: '由云平台经 4G TCP 下发 JSON 电机控制指令，EC20 收到后由 Json_Sys() 解析并通过 RS485 0x06 0x59 驱动电机。',
    principle: '全链路闭环：虚拟云平台 -> +QIURC TCP 下行 -> STM32 Json_Sys() -> 泛太 RS485 0x06 0x59 -> 28BYJ-48 步进电机。',
    requiredModules: ['lte4g', 'stepperMotor'],
    preferredSlots: { SL01T: 'lte4g', SL02T: 'stepperMotor' },
    needsAntenna: 'gsm',
    needsSim: true,
    steps: [
      { id: 'lte4g-6-conn', title: '装配 4G + 步进电机并建立 TCP 云端连接', hint: '点【一键装配本实验】并连接云平台' },
      { id: 'lte4g-6-motor', title: '云端下发 JSON 控制步进电机正反转', hint: '在云端控制台下发旋转角度，观察底座电机旋转与 0x06 0x59 报文' },
    ],
  },
]

export function getWirelessExperimentById(id: string): WirelessExperimentSpec {
  return WIRELESS_EXPERIMENTS.find((e) => e.id === id) ?? WIRELESS_EXPERIMENTS[0]
}

/** 复用泛太 0x04 采集类与 0x06 控制类在 2 号无线实验箱中的语义扩展 */
export const WIRELESS_RS485_CMD_NAMES: Record<string, string> = {
  '04:01': '采集温度请求 (RS485 -> 传感器)',
  '04:02': '采集温度响应 (Temp×10)',
  '04:1B': '采集湿度请求 (RS485 -> 传感器)',
  '04:1C': '采集湿度响应 (Humi×10)',
  '04:47': '采集光照强度请求 (RS485 -> 传感器)',
  '04:48': '采集光照强度响应 (Lux)',
  '06:2D': '无线声光·蜂鸣器控制（请求）',
  '06:2E': '无线声光·蜂鸣器控制（响应）',
  '06:31': '无线声光·LED 指示灯控制（请求）',
  '06:32': '无线声光·LED 指示灯控制（响应）',
  '06:59': '步进电机无线控制·正反转角度（请求）',
  '06:5A': '步进电机无线控制·正反转角度（响应）',
}
