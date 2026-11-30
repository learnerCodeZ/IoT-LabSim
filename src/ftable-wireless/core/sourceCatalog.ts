/**
 * 2号无线实验箱实板工程源码目录、指令/AT↔C函数双向映射表与懒加载器
 * 所有映射均对齐 public/wireless-sources/*.json 中提取的真实 Keil/IAR C 函数符号
 */

import type { WirelessSourceBundleId } from './catalog.ts'
import type { ProtocolFrame } from '../../ftable-rfid/core/protocol.ts'
import { toHexByte } from '../../ftable-rfid/core/protocol.ts'

export interface WirelessSourceSymbol {
  name: string
  startLine: number
  endLine: number
  signature: string
}

export interface WirelessSourceFile {
  id: string
  lang: 'c'
  role: string
  lineCount: number
  symbols: WirelessSourceSymbol[]
  content: string
}

export interface WirelessSourceBundle {
  moduleId: WirelessSourceBundleId
  projectName: string
  mcu: string
  archNote: string
  files: WirelessSourceFile[]
}

export interface WirelessSourceAnchor {
  bundleId: WirelessSourceBundleId
  file: string
  funcName?: string
  startLine?: number
  endLine?: number
  label: string
}

export interface WirelessSourceJumpRequest {
  bundleId: WirelessSourceBundleId
  file: string
  funcName?: string
  startLine?: number
  endLine?: number
  title: string
  callChain?: string[]
  summary?: string
  keyNote?: string
  frameHex?: string
}

/** 无线指令/事件标识 -> 真实 C 源码锚点 */
export const WIRELESS_ACTION_SOURCES: Record<string, WirelessSourceJumpRequest> = {
  'wifi:at': {
    bundleId: 'wifi',
    file: 'HOST/user/WIFI/wifi.c',
    funcName: 'CMD_ATTEST',
    title: 'ESP8266 AT 指令握手与重传机制',
    callChain: ['STM32 USART2 发 "AT\\r\\n"', 'CMD_ATTEST()', 'SendCMDProcess(200×5ms, 3次重传)', '校验返回 "OK"'],
    summary: '实板通过 SendCMDProcess() 统一实现 AT 指令超时等待、关键字匹配与最多 3 次自动重发。',
    keyNote: 'ESP8266 AT 串口固定 115200 bps，必须以 \\r\\n 结尾。',
  },
  'wifi:mode': {
    bundleId: 'wifi',
    file: 'HOST/user/WIFI/wifi.c',
    funcName: 'CMD_CWMODE',
    title: 'ESP8266 STA / AP / STA+AP 模式配置',
    callChain: ['WIFIMode()', 'CMD_CWMODE(1|2|3)', 'AT+CWMODE=1/2/3\\r\\n', 'ModeSetAP() / ModeSetSTA()'],
    summary: '根据枚举将 AT_CWMODE[10] 动态置为 "1"(STA)、"2"(AP) 或 "3"(STA+AP) 下发。',
    keyNote: '修改模式后常配合 AT+RST 或建热点/入网命令生效。',
  },
  'wifi:sap': {
    bundleId: 'wifi',
    file: 'HOST/user/WIFI/wifi.c',
    funcName: 'CMD_CWSAP',
    title: 'ESP8266 创建 AP 热点 (AT+CWSAP)',
    callChain: ['ModeSetAP()', 'CMD_CWSAP(name, pwd)', 'CMDJoint(ssid, pwd, ch=11, ecn=3)', 'AT+CIPAP'],
    summary: 'HOST 端调用 CMDJoint() 拼装 AT+CWSAP="SSID","PWD",11,3 创建热点并绑定网关 IP。',
    keyNote: '加密方式 3 = WPA2_PSK，密码长度要求 ≥ 8 字节。',
  },
  'wifi:jap': {
    bundleId: 'wifi',
    file: 'SLAVE/user/WIFI/wifi.c',
    funcName: 'CMD_CWJAP',
    title: 'ESP8266 STA 接入热点 (AT+CWJAP)',
    callChain: ['ModeSetSTA()', 'CMD_CWJAP(name, pwd)', 'AT+CWJAP="SSID","PWD"\\r\\n', 'CMD_CIPSTA(Self_IP)'],
    summary: 'SLAVE 端加入 HOST 建立的 WiFi 热点并配置固定静态 IP，随后发起 TCP CIPSTART。',
    keyNote: 'AP 热点名和密码必须与 HOST 端完全一致。',
  },
  'wifi:socket': {
    bundleId: 'wifi',
    file: 'SLAVE/user/WIFI/wifi.c',
    funcName: 'CMD_CIPSTART',
    title: 'ESP8266 TCP/UDP Socket 建链与 D6 远程控灯',
    callChain: ['CMD_CIPMUX(0|1)', 'CMD_CIPSTART("TCP", ip, port)', '接收 +IPD 数据', 'memcmp("D6=ON") -> D6_on()'],
    summary: 'SLAVE 建链成功后在接收回调里解析无线下发的 D6=ON / D6=OFF 实时控制板载 LED。',
    keyNote: '服务端开启 AT+CIPSERVER 前必须先设置 AT+CIPMUX=1。',
  },
  'wifi:light': {
    bundleId: 'wifi',
    file: 'SLAVE/user/handle/handle.c',
    funcName: 'GetGuangQiangPro',
    title: 'WiFi 实验 1.7 光照采集 (RS485 0x04 0x47)',
    callChain: ['GetGuangQiangPro()', '组装泛太 0x04 0x47 帧', 'RS485 读光照 Lux', '经 ESP8266 TCP 传回 HOST'],
    summary: '从机每周期构造采集类指令 0x04 0x47 向传感器取回光照强度，再经无线 TCP 发给主机 OLED 显示。',
    keyNote: '光照指令码：请求 0x04 0x47，响应 0x04 0x48。',
  },
  'ble:osal': {
    bundleId: 'ble',
    file: 'Central/OSAL_simpleBLECentral.c',
    funcName: 'osalInitTasks',
    title: 'CC2541 BLE OSAL 多任务表与初始化',
    callChain: ['main() -> osal_init_system()', 'osalInitTasks()', '轮询 tasksArr[] 调度各层事件'],
    summary: 'OSAL 按优先级顺序依次初始化 LL、HAL、HCI、L2CAP、GAP、GATT 及 SimpleBLECentral 应用任务。',
    keyNote: '每个任务拥有独立 16-bit 事件掩码，通过 osal_start_timerEx() 触发协作调度。',
  },
  'ble:conn': {
    bundleId: 'ble',
    file: 'Central/simpleBLECentral.c',
    funcName: 'simpleBLEStartScan',
    title: 'BLE Central 扫描发现与 GATT Char6 连接',
    callChain: ['simpleBLEStartScan()', 'GAPCentralRole_StartDiscovery()', 'simpleBLEConnect()', '开启 Char6 Notify'],
    summary: '主机扫描周边 BLE 从机并建立连接，发现服务句柄后向 Char6 CCCD 写 0x0001 开启 Notify 通知。',
    keyNote: 'g_WorkMode = 1 表示透传模式，主机串口数据直接经 Char6 写入从机。',
  },
  'ble:subpkt': {
    bundleId: 'ble',
    file: 'Central/simpleBLECentral.c',
    funcName: 'simpleBLECentralProcessGATTMsg',
    title: 'BLE 20 字节 MTU 分包重组与温湿度解析',
    callChain: ['Peripheral SubcontractDataSend()', '2B 分包头 [(total<<4)|seq, rand] + 18B 片段', 'simpleBLECentralProcessGATTMsg()', 'sersorDataHandle()'],
    summary: 'BLE 4.0 单包有效载荷上限 20 字节，而泛太温湿度帧长达 21 字节，因此必须拆包并在主机侧校验随机数与序号重组！',
    keyNote: 'BleData[0] 高4位=总包数，低4位=当前包序号；BleData[1]=分包随机数。',
  },
  'zigbee:cfg': {
    bundleId: 'zigbee',
    file: 'Lab7/f8wConfig.cfg',
    startLine: 1,
    endLine: 60,
    title: 'Z-Stack 射频信道与 PAN ID 配置 (f8wConfig.cfg)',
    callChain: ['f8wConfig.cfg 编译宏', '-DDEFAULT_CHANLIST=0x00000800 (Ch11)', '-DZDAPP_CONFIG_PAN_ID=0x1234'],
    summary: '协调器与终端必须配置一致的信道掩码与 PAN ID，节点上电后才能成功搜索并加入同一 ZigBee 网络。',
    keyNote: '信道 11 对应位掩码 1<<11 = 0x00000800，2.405 GHz。',
  },
  'zigbee:net': {
    bundleId: 'zigbee',
    file: 'Lab7/SampleApp.c',
    funcName: 'SampleApp_ProcessEvent',
    title: 'Z-Stack 入网状态回调与定时采集调度',
    callChain: ['ZDO_STATE_CHANGE', 'SampleApp_NwkState = DEV_ZB_COORD / DEV_ROUTER', '打印 "Network ok"', 'osal_start_timerEx(Temp/Humi)'],
    summary: '节点完成入网后触发 ZDO_STATE_CHANGE 消息，路由器/终端随即打印 Network ok 并启动温湿度周期采集事件。',
    keyNote: '实验 3.3 组播使用 SampleApp_Group.ID = 0x0001；广播目标短地址 0xFFFF。',
  },
  'zigbee:sensor': {
    bundleId: 'zigbee',
    file: 'Lab7/SampleApp.c',
    funcName: 'SampleApp_SendTempData',
    title: 'ZigBee 温湿度采集封装与协调器解包',
    callChain: ['SHTXX_Read_Data(&f_temp, &f_humi)', 'SampleApp_SendTempData()', 'AF_DataRequest(PERIODIC_CLUSTERID)', '协调器 SampleApp_MessageMSGCB()'],
    summary: '传感节点按泛太 0x04 帧封装 10 倍温湿度整数，协调器解包 pkt->cmd.Data[17..18] 除以 10 串口打印。',
    keyNote: '温度 0x04 0x02，湿度 0x04 0x1C；实验 3.8 声光控制见 Lab8/SampleApp_Ctrl.c。',
  },
  'zigbee:ctrl': {
    bundleId: 'zigbee',
    file: 'Lab8/SampleApp_Ctrl.c',
    funcName: 'SampleApp_MessageMSGCB',
    title: 'ZigBee 实验 3.8 声光无线控制',
    callChain: ['协调器串口指令', 'AF 无线下发至终端', 'SampleApp_MessageMSGCB()', 'SensorDataSend(0x06 声光控制)'],
    summary: '终端节点收到协调器的无线开关指令后，组包泛太 0x06 蜂鸣器/LED 控制帧驱动声光执行器。',
    keyNote: '0x01=开启声光报警，0x02=关闭。',
  },
  'lora:cfg': {
    bundleId: 'lora',
    file: 'Host/User/lora/lora.c',
    funcName: 'Lora_Init',
    title: '门思 UM402 23 字节频点配置帧 (Tab_LORA_SET)',
    callChain: ['SETA=1, SETB=1 进入配置模式', '发送 Tab_LORA_SET[23] 含 LORA_KHZ(3B)', '等待 0x24... 应答', 'SETA=0, SETB=0 切回透传'],
    summary: 'LORA_KHZ (420000~500000 kHz) 按大端拆为 3 字节写入 Tab_LORA_SET，配置完毕拉低 SETA/SETB 开始无线通信。',
    keyNote: '主从两板 LORA_KHZ 必须一致，否则 433MHz 空中无法互通！',
  },
  'lora:data': {
    bundleId: 'lora',
    file: 'Host/User/main.c',
    funcName: 'main',
    title: 'LoRa 温湿度采集主机接收与 OLED 显示',
    callChain: ['Slave 采 RS485 0x04 温湿度', 'UM402 433MHz 扩频透传', 'Host main() 校验 CRC8', 'OLED 显示 Temp/Humi'],
    summary: '主机主循环持续接收 UM402 串口帧，校验泛太帧头与 CRC8 后在 OLED 实时刷新温湿度读数。',
    keyNote: '实验 4.2 点对点与 4.4 电机控制串口指令均不可带 \\r\\n 换行符！',
  },
  'lora:motor': {
    bundleId: 'lora',
    file: 'MotorHost/User/main.c',
    funcName: 'main',
    title: 'LoRa 实验 4.4 步进电机角度无线控制',
    callChain: ['串口输入 -360~360 (无换行)', '编码 0x06 0x59 帧', 'LoraCtrolSendCmd()', 'Slave RS485 驱动 28BYJ-48'],
    summary: '解析 ASCII 角度并转换为顺时针(0x01)/逆时针(0x02)控制帧经 LoRa 无线下发给从机驱动步进电机。',
    keyNote: '角度超限或带多余回车换行将被主机拒收。',
  },
  'nbiot:at': {
    bundleId: 'nbiot',
    file: 'User/nbIoT/nbIoT.c',
    funcName: 'NbIoTStartupConnect',
    title: '移远 BC95-B5 NB-IoT 开机入网状态机',
    callChain: ['AT+CFUN=0', 'AT+NCONFIG=AUTOCONNECT,TRUE', 'AT+NRB -> AT+CFUN=1', 'AT+CEREG? -> AT+NSOCR'],
    summary: '依次完成关射频配置、自动入网参数写入、重启附着电信 Band5 核心网与创建 UDP Socket。',
    keyNote: '扰码配置 (CR_0354_0338_SCRAMBLING) 必须在 AT+CFUN=0 状态下执行再 AT+NRB 重启。',
  },
  'nbiot:coap': {
    bundleId: 'nbiot',
    file: 'User/coap/coapself.c',
    funcName: 'CoAPClientUploadData',
    title: 'NB-IoT CoAP 封包与泛太云 JSON 上传',
    callChain: ['cmd.c 采集 0x04 温湿度', 'CoAPClientUploadData() 拼 JSON', '编码 CoAP POST /upstream', 'AT+NSOST 十六进制发 UDP 5683'],
    summary: '自研轻量化 CoAP 协议栈把 JSON 封装为 CoAP Confirmable 报文，转 ASCII HEX 后经 AT+NSOST 发送上云。',
    keyNote: '下行控制由 CoapOptionObserve() 订阅 /downstream，并经 CoAPServerCtrlSensor() 回复 6000 ACK。',
  },
  'lte4g:at': {
    bundleId: 'lte4g',
    file: 'user/LTE4G/LTE4G.c',
    funcName: 'LTE_FindNet',
    title: '移远 EC20 4G 开机入网与 TCP/UDP 建链',
    callChain: ['LTE_AT_Test()', 'LTE_SIMRight (AT+CPIN?)', 'LTE_FindNet (CREG/CGREG)', 'LTE4G_QICSGP -> QIACT -> QIOPEN'],
    summary: 'EC20 依次检测 SIM 卡、注册 LTE 网络、激活 PDP 上下文并通过 AT+QIOPEN 建立 TCP/UDP 通道。',
    keyNote: 'SIM 卡未插入时 AT+CPIN? 返回 +CME ERROR: 10，导致后续入网全部中止。',
  },
  'lte4g:json': {
    bundleId: 'lte4g',
    file: 'user/handle/handle.c',
    funcName: 'TEMsensor_up',
    title: '4G 温湿度采集 JSON 上云与 Json_Sys() 下行解析',
    callChain: ['GetWenDuPro() / GetShiDuPro()', 'TEMsensor_up() 拼入 deviceID & FT_KEY', 'LTE4G_Send() 经 AT+QISEND 上传', 'Json_Sys() 解析云端下行'],
    summary: '将 RS485 采集的温湿度填入泛太云平台 JSON（含 deviceID 与 FT_KEY）经 TCP 上传，并解析云端电机控制命令。',
    keyNote: 'deviceID 与 FT_KEY 定义在 user/LTE4G/LTE4G.h 中。',
  },
}

/** 实验 ID -> 推荐对照查看的实板源码锚点列表 */
export const WIRELESS_EXPERIMENT_SOURCES: Record<string, WirelessSourceAnchor[]> = {
  'wifi-1': [{ bundleId: 'wifi', file: 'HOST/user/WIFI/wifi.c', funcName: 'CMD_ATTEST', label: 'wifi.c :: CMD_ATTEST()' }],
  'wifi-2': [
    { bundleId: 'wifi', file: 'HOST/user/WIFI/wifi.c', funcName: 'CMD_CWMODE', label: 'wifi.c :: CMD_CWMODE()' },
    { bundleId: 'wifi', file: 'HOST/user/WIFI/wifi.c', funcName: 'CMD_CWSAP', label: 'wifi.c :: CMD_CWSAP()' },
  ],
  'wifi-3': [{ bundleId: 'wifi', file: 'HOST/user/WIFI/wifi.c', funcName: 'SendCMDProcess', label: 'wifi.c :: SendCMDProcess()' }],
  'wifi-4': [{ bundleId: 'wifi', file: 'SLAVE/user/WIFI/wifi.c', funcName: 'ModeSetSTA', label: 'SLAVE/wifi.c :: ModeSetSTA()' }],
  'wifi-5': [{ bundleId: 'wifi', file: 'HOST/user/WIFI/wifi.c', funcName: 'ModeSetAP', label: 'HOST/wifi.c :: ModeSetAP()' }],
  'wifi-6': [{ bundleId: 'wifi', file: 'SLAVE/user/WIFI/wifi.c', funcName: 'CMD_CIPSTART', label: 'SLAVE/wifi.c :: CMD_CIPSTART()' }],
  'wifi-7': [
    { bundleId: 'wifi', file: 'SLAVE/user/handle/handle.c', funcName: 'GetGuangQiangPro', label: 'handle.c :: GetGuangQiangPro(04 47)' },
    { bundleId: 'wifi', file: 'SLAVE/user/WIFI/wifi.c', funcName: 'CMD_CIPSTART', label: 'SLAVE/wifi.c :: D6 远程控灯' },
  ],
  'ble-1': [{ bundleId: 'ble', file: 'Central/OSAL_simpleBLECentral.c', funcName: 'osalInitTasks', label: 'OSAL_simpleBLECentral.c :: osalInitTasks()' }],
  'ble-2': [{ bundleId: 'ble', file: 'Central/simpleBLECentral.c', funcName: 'SimpleBLECentral_Init', label: 'simpleBLECentral.c :: Init & OLED' }],
  'ble-3': [{ bundleId: 'ble', file: 'Central/simpleBLECentral.c', funcName: 'simpleBLECentral_HandleKeys', label: 'simpleBLECentral.c :: HandleKeys()' }],
  'ble-4': [{ bundleId: 'ble', file: 'Central/simpleBLECentral.c', funcName: 'SimpleBLECentral_ProcessEvent', label: 'simpleBLECentral.c :: ProcessEvent()' }],
  'ble-5': [{ bundleId: 'ble', file: 'Central/simpleBLECentral.c', funcName: 'SimpleBLECentral_ProcessEvent', label: 'simpleBLECentral.c :: OSAL 加密任务入口' }],
  'ble-6': [{ bundleId: 'ble', file: 'Central/simpleBLECentral.c', funcName: 'simpleBLEStartScan', label: 'simpleBLECentral.c :: 扫描建链透传' }],
  'ble-7': [
    { bundleId: 'ble', file: 'Central/simpleBLECentral.c', funcName: 'simpleBLECentralProcessGATTMsg', label: 'Central :: 20B 分包重组' },
    { bundleId: 'ble', file: 'Central/simpleBLECentral.c', funcName: 'sersorDataHandle', label: 'Central :: sersorDataHandle()' },
    { bundleId: 'ble', file: 'Peripheral/simpleBLEPeripheral.c', funcName: 'SubcontractDataSend', label: 'Peripheral :: SubcontractDataSend()' },
  ],
  'ble-8': [{ bundleId: 'ble', file: 'Peripheral/simpleBLEPeripheral.c', funcName: 'simpleBLE_SendData', label: 'Peripheral :: 蓝牙转 RS485 控电机' }],
  'zigbee-1': [
    { bundleId: 'zigbee', file: 'Lab7/f8wConfig.cfg', startLine: 1, endLine: 60, label: 'f8wConfig.cfg :: 信道与 PAN ID' },
    { bundleId: 'zigbee', file: 'Lab7/SampleApp.c', funcName: 'SampleApp_Init', label: 'SampleApp.c :: SampleApp_Init()' },
  ],
  'zigbee-2': [{ bundleId: 'zigbee', file: 'Lab7/SampleApp.c', funcName: 'SampleApp_ProcessEvent', label: 'SampleApp.c :: 入网回调' }],
  'zigbee-3': [{ bundleId: 'zigbee', file: 'Lab7/SampleApp.c', funcName: 'SampleApp_HandleKeys', label: 'SampleApp.c :: 组播 Group 0x0001' }],
  'zigbee-4': [{ bundleId: 'zigbee', file: 'Lab7/SampleApp.c', funcName: 'SampleApp_ProcessEvent', label: 'SampleApp.c :: ZDO 状态与拓扑' }],
  'zigbee-5': [{ bundleId: 'zigbee', file: 'Lab7/SampleApp.c', funcName: 'SampleApp_Init', label: 'SampleApp.c :: 端点与 Cluster 注册' }],
  'zigbee-6': [{ bundleId: 'zigbee', file: 'Lab7/SampleApp.c', funcName: 'SampleApp_MessageMSGCB', label: 'SampleApp.c :: 串口无线收发' }],
  'zigbee-7': [
    { bundleId: 'zigbee', file: 'Lab7/SampleApp.c', funcName: 'SampleApp_SendTempData', label: 'SampleApp.c :: SampleApp_SendTempData()' },
    { bundleId: 'zigbee', file: 'Lab7/SampleApp.c', funcName: 'SampleApp_MessageMSGCB', label: 'SampleApp.c :: 协调器温湿度解包' },
  ],
  'zigbee-8': [{ bundleId: 'zigbee', file: 'Lab8/SampleApp_Ctrl.c', funcName: 'SampleApp_MessageMSGCB', label: 'Lab8/SampleApp_Ctrl.c :: 声光控制' }],
  'lora-1': [{ bundleId: 'lora', file: 'Host/User/lora/lora.c', funcName: 'Lora_Init', label: 'lora.c :: Tab_LORA_SET & Lora_Init()' }],
  'lora-2': [{ bundleId: 'lora', file: 'Host/User/lora/lora.c', funcName: 'LoraCtrolSendCmd', label: 'lora.c :: LoraCtrolSendCmd()' }],
  'lora-3': [
    { bundleId: 'lora', file: 'Host/User/main.c', funcName: 'main', label: 'Host/main.c :: 接收温湿度与 OLED' },
    { bundleId: 'lora', file: 'Slave/User/main.c', funcName: 'main', label: 'Slave/main.c :: RS485 采集转发' },
  ],
  'lora-4': [{ bundleId: 'lora', file: 'MotorHost/User/main.c', funcName: 'main', label: 'MotorHost/main.c :: 角度控步进电机' }],
  'nbiot-1': [{ bundleId: 'nbiot', file: 'User/nbIoT/nbIoT.c', funcName: 'NbIoTSendFTCmd', label: 'nbIoT.c :: NbIoTSendFTCmd()' }],
  'nbiot-2': [{ bundleId: 'nbiot', file: 'User/nbIoT/nbIoT.c', funcName: 'NB_Config', label: 'nbIoT.c :: NB_Config()' }],
  'nbiot-3': [{ bundleId: 'nbiot', file: 'User/nbIoT/nbIoT.c', funcName: 'NbIoTStartupConnect', label: 'nbIoT.c :: CFUN/NCONFIG/NRB' }],
  'nbiot-4': [{ bundleId: 'nbiot', file: 'User/nbIoT/nbIoT.c', funcName: 'NbIoTStartupConnect', label: 'nbIoT.c :: 开机入网状态机' }],
  'nbiot-5': [{ bundleId: 'nbiot', file: 'User/nbIoT/nbIoT.c', funcName: 'UploadServerByNBIoT', label: 'nbIoT.c :: AT+NSOST 发送 UDP' }],
  'nbiot-6': [{ bundleId: 'nbiot', file: 'User/coap/coapself.c', funcName: 'CoapOptionObserve', label: 'coapself.c :: CoapOptionObserve()' }],
  'nbiot-7': [
    { bundleId: 'nbiot', file: 'User/coap/coapself.c', funcName: 'CoAPClientUploadData', label: 'coapself.c :: CoAPClientUploadData()' },
    { bundleId: 'nbiot', file: 'User/cmd/cmd.c', funcName: 'MessageUpdate', label: 'cmd.c :: RS485 温湿度帧解析' },
  ],
  'nbiot-8': [{ bundleId: 'nbiot', file: 'User/coap/coapself.c', funcName: 'CoAPServerCtrlSensor', label: 'coapself.c :: CoAPServerCtrlSensor()' }],
  'lte4g-1': [{ bundleId: 'lte4g', file: 'user/LTE4G/LTE4G.c', funcName: 'LTE_AT_Test', label: 'LTE4G.c :: LTE_AT_Test & SIMRight' }],
  'lte4g-2': [{ bundleId: 'lte4g', file: 'user/LTE4G/LTE4G.c', funcName: 'LTE_FindNet', label: 'LTE4G.c :: LTE_FindNet & QICSGP' }],
  'lte4g-3': [{ bundleId: 'lte4g', file: 'user/LTE4G/LTE4G.c', funcName: 'LTE4G_DeviceInit', label: 'LTE4G.c :: TCP QIOPEN & QISEND' }],
  'lte4g-4': [{ bundleId: 'lte4g', file: 'user/LTE4G/LTE4G.c', funcName: 'LTE4G_SendCmd', label: 'LTE4G.c :: UDP 通道发送' }],
  'lte4g-5': [
    { bundleId: 'lte4g', file: 'user/LTE4G/LTE4G.h', startLine: 1, endLine: 25, label: 'LTE4G.h :: deviceID & FT_KEY' },
    { bundleId: 'lte4g', file: 'user/handle/handle.c', funcName: 'TEMsensor_up', label: 'handle.c :: TEMsensor_up() JSON 上云' },
  ],
  'lte4g-6': [{ bundleId: 'lte4g', file: 'user/handle/handle.c', funcName: 'Json_Sys', label: 'handle.c :: Json_Sys() 云端控电机' }],
}

export function resolveWirelessSourceForAction(actionKey?: string): WirelessSourceJumpRequest | null {
  if (!actionKey) return null
  return WIRELESS_ACTION_SOURCES[actionKey] ?? null
}

export function resolveWirelessSourceForFrame(
  frame: ProtocolFrame,
  fallbackBundle: WirelessSourceBundleId,
): WirelessSourceJumpRequest {
  const key = `${toHexByte(frame.cmdCategory)}:${toHexByte(frame.cmdCode)}`
  if (key === '04:47' || key === '04:48') return { ...WIRELESS_ACTION_SOURCES['wifi:light'], frameHex: frame.hex }
  if (key === '06:59' || key === '06:5A') {
    if (fallbackBundle === 'nbiot') return { ...WIRELESS_ACTION_SOURCES['nbiot:coap'], frameHex: frame.hex }
    if (fallbackBundle === 'lte4g') return { ...WIRELESS_ACTION_SOURCES['lte4g:json'], frameHex: frame.hex }
    return { ...WIRELESS_ACTION_SOURCES['lora:motor'], frameHex: frame.hex }
  }
  if (key === '06:2D' || key === '06:2E' || key === '06:31' || key === '06:32') {
    return { ...WIRELESS_ACTION_SOURCES['zigbee:ctrl'], frameHex: frame.hex }
  }
  if (fallbackBundle === 'ble') return { ...WIRELESS_ACTION_SOURCES['ble:subpkt'], frameHex: frame.hex }
  if (fallbackBundle === 'zigbee') return { ...WIRELESS_ACTION_SOURCES['zigbee:sensor'], frameHex: frame.hex }
  if (fallbackBundle === 'lora') return { ...WIRELESS_ACTION_SOURCES['lora:data'], frameHex: frame.hex }
  if (fallbackBundle === 'nbiot') return { ...WIRELESS_ACTION_SOURCES['nbiot:coap'], frameHex: frame.hex }
  return { ...WIRELESS_ACTION_SOURCES['lte4g:json'], frameHex: frame.hex }
}

const bundleCache = new Map<WirelessSourceBundleId, Promise<WirelessSourceBundle>>()

function resolvePublicAsset(relPath: string): string {
  const env = (import.meta as unknown as { env?: { BASE_URL?: string } }).env
  const base = env?.BASE_URL ?? './'
  return `${base.endsWith('/') ? base : `${base}/`}${relPath.replace(/^\/+/, '')}`
}

export function loadWirelessSourceBundle(bundleId: WirelessSourceBundleId): Promise<WirelessSourceBundle> {
  const existing = bundleCache.get(bundleId)
  if (existing) return existing
  const promise = fetch(resolvePublicAsset(`wireless-sources/${bundleId}.json`))
    .then(async (res) => {
      if (!res.ok) throw new Error(`加载无线实板源码包失败 (${res.status})`)
      return (await res.json()) as WirelessSourceBundle
    })
    .catch((err) => {
      bundleCache.delete(bundleId)
      throw err
    })
  bundleCache.set(bundleId, promise)
  return promise
}
