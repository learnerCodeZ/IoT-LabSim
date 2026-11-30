/**
 * 2号无线实验箱固件参数配置、可编辑宏模板与虚拟编译校验器
 * 同时支持 STM32 (Keil MDK + J-Link 20P) 与 CC2530/CC2541 (IAR 8051 + CC-Debugger 10P)
 */

import { WIRELESS_MODULES, type WirelessModuleId } from './catalog.ts'
import { toHexByte } from '../../ftable-rfid/core/protocol.ts'

export const WIRELESS_VALID_BAUDS = [9600, 19200, 38400, 57600, 115200] as const

export interface WirelessFirmwareConfig {
  baudRate: number
  rs485Addr: [number, number, number, number]
  /** WiFi 参数 */
  wifiSsid: string
  wifiPwd: string
  wifiIp: string
  wifiPort: number
  /** BLE 参数 */
  bleName: string
  bleAesKey: string
  /** ZigBee 参数 */
  zigbeePanId: number
  zigbeeChannel: number
  /** LoRa 参数 (420000 ~ 500000 kHz) */
  loraFreqKhz: number
  /** NB-IoT / 4G 云平台参数 */
  deviceId: string
  ftKey: string
  cloudIp: string
  cloudPort: number
}

export interface WirelessCompileResult {
  ok: boolean
  config: WirelessFirmwareConfig
  errors: string[]
  warnings: string[]
  binarySummary: string
}

export function createDefaultWirelessFirmwareConfig(id: WirelessModuleId): WirelessFirmwareConfig {
  const spec = WIRELESS_MODULES[id]
  return {
    baudRate: spec.defaultBaud,
    rs485Addr: [...spec.defaultAddr] as [number, number, number, number],
    wifiSsid: 'FT_ESP8266_AP',
    wifiPwd: '12345678',
    wifiIp: id === 'wifiI' ? '192.168.4.1' : '192.168.4.2',
    wifiPort: 8080,
    bleName: id === 'bleI' ? 'BLE_Central' : 'BLE_Peripheral',
    bleAesKey: '0123456789ABCDEF',
    zigbeePanId: 0x1234,
    zigbeeChannel: 11,
    loraFreqKhz: 422000,
    deviceId: id === 'nbiot' ? '865118044821357' : '866041043178331',
    ftKey: id === 'nbiot' ? 'd5d5b9faaed24fafa95b79c1b65d0993' : '6eec07d1fc8543e2a2d1f5ac067de52b',
    cloudIp: '139.196.218.156',
    cloudPort: id === 'nbiot' ? 5683 : 9001,
  }
}

export function generateWirelessFirmwareSource(id: WirelessModuleId, cfg: WirelessFirmwareConfig): string {
  const spec = WIRELESS_MODULES[id]
  const addrHex = cfg.rs485Addr.map((b) => `0x${toHexByte(b)}`).join(', ')
  const header = [
    `/* ==================================================================`,
    ` * SeaIOT-FTable-02 · ${spec.name} (${spec.roleLabel})`,
    ` * MCU / 芯片: ${spec.mcu} | 无线: ${spec.radioChip}`,
    ` * 调试接口: ${spec.debuggerType}`,
    ` * 修改下方宏参数后点击【编译并烧录】将实时生效于底座仿真模块！`,
    ` * ================================================================== */`,
    `#define USART1_BAUDRATE      ${cfg.baudRate}`,
    `#define LOCAL_RS485_ADDR     { ${addrHex} }`,
  ]

  if (id === 'wifiI' || id === 'wifiII') {
    return [
      ...header,
      `#define WIFI_SSID            "${cfg.wifiSsid}"`,
      `#define WIFI_PASSWORD        "${cfg.wifiPwd}"`,
      `#define WIFI_SELF_IP         "${cfg.wifiIp}"`,
      `#define WIFI_TCP_PORT        ${cfg.wifiPort}`,
      ``,
      `void WiFi_AppInit(void) {`,
      `    Usart1_Init(USART1_BAUDRATE);   // 底座调试/RS485 串口`,
      `    ESP8266_Usart2_Init(115200);    // 固定 115200 对接 ESP8266`,
      id === 'wifiI'
        ? `    ModeSetAP(WIFI_SSID, WIFI_PASSWORD, WIFI_SELF_IP, WIFI_TCP_PORT);`
        : `    ModeSetSTA(WIFI_SSID, WIFI_PASSWORD, WIFI_SELF_IP);`,
      `}`,
    ].join('\n')
  }

  if (id === 'bleI' || id === 'bleII') {
    return [
      ...header,
      `#define BLE_DEVICE_NAME      "${cfg.bleName}"`,
      `#define BLE_AES128_KEY       "${cfg.bleAesKey}"`,
      `#define BLE_MTU_MAX_BYTES    20   // 单包 2B 分包头 + 18B 载荷`,
      ``,
      `void SimpleBLE_Init(uint8 task_id) {`,
      `    HalUART_Init(USART1_BAUDRATE);  // CC2541 UART0`,
      `    GAPRole_SetParameter(GAP_DEVICENAME, BLE_DEVICE_NAME);`,
      `    osal_start_timerEx(task_id, START_DEVICE_EVT, 100);`,
      `}`,
    ].join('\n')
  }

  if (id === 'zigbeeCoord' || id === 'cc2530SensorI' || id === 'cc2530SensorII') {
    return [
      ...header,
      `#define ZDAPP_CONFIG_PAN_ID  0x${cfg.zigbeePanId.toString(16).toUpperCase().padStart(4, '0')}`,
      `#define ZIGBEE_RF_CHANNEL    ${cfg.zigbeeChannel}    // 合法范围 11 ~ 26 (2.4GHz)`,
      `#define SAMPLEAPP_GROUP_ID   0x0001`,
      ``,
      `void SampleApp_Init(uint8 task_id) {`,
      `    MT_UartInit(USART1_BAUDRATE);`,
      `    ZDApp_SetPanIdAndChannel(ZDAPP_CONFIG_PAN_ID, ZIGBEE_RF_CHANNEL);`,
      `    afRegister(&SampleApp_epDesc);`,
      `}`,
    ].join('\n')
  }

  if (id === 'loraI' || id === 'loraII') {
    const f = cfg.loraFreqKhz
    const b0 = `0x${toHexByte((f >> 16) & 0xff)}`
    const b1 = `0x${toHexByte((f >> 8) & 0xff)}`
    const b2 = `0x${toHexByte(f & 0xff)}`
    return [
      ...header,
      `#define LORA_KHZ             ${f}   // 门思 UM402 频点: 420000 ~ 500000 kHz`,
      ``,
      `/* 上电 SETA=1, SETB=1 发送 23B 配置帧 Tab_LORA_SET */`,
      `const uint8_t Tab_LORA_SET_FREQ[3] = { ${b0}, ${b1}, ${b2} };`,
      ``,
      `void Lora_Init(void) {`,
      `    SETA_HIGH(); SETB_HIGH();`,
      `    Lora_SendConfig23B(LORA_KHZ);   // 收到 0x24... 应答即配置成功`,
      `    SETA_LOW();  SETB_LOW();        // 切回正常无线透传模式`,
      `}`,
    ].join('\n')
  }

  if (id === 'nbiot') {
    return [
      ...header,
      `#define NBIOT_DEVICE_ID      "${cfg.deviceId}"`,
      `#define NBIOT_FT_KEY         "${cfg.ftKey}"`,
      `#define NBIOT_CLOUD_IP       "${cfg.cloudIp}"`,
      `#define NBIOT_CLOUD_PORT     ${cfg.cloudPort}   // CoAP UDP 默认 5683`,
      ``,
      `void NbIoT_Main(void) {`,
      `    NB_PowerEnable();               // PA5 拉低给 BC95-B5 供电`,
      `    BC95_Usart2_Init(9600);         // BC95 固定 9600 bps`,
      `    NbIoTStartupConnect(NBIOT_CLOUD_IP, NBIOT_CLOUD_PORT);`,
      `}`,
    ].join('\n')
  }

  if (id === 'lte4g') {
    return [
      ...header,
      `#define deviceID             "${cfg.deviceId}"`,
      `#define FT_KEY               "${cfg.ftKey}"`,
      `#define SERVER_IP            "${cfg.cloudIp}"`,
      `#define SERVER_PORT          ${cfg.cloudPort}`,
      ``,
      `void LTE4G_Main(void) {`,
      `    EC20_Usart2_Init(115200);       // EC20 AT 口 115200 bps`,
      `    LTE4G_ConnectNetwork();         // CPIN -> CREG -> QIACT -> QIOPEN`,
      `}`,
    ].join('\n')
  }

  return [
    ...header,
    `#define MOTOR_STEPS_PER_REV  4096   // 28BYJ-48 半步模式一圈步数`,
    ``,
    `void Stepper_Main(void) {`,
    `    Usart1_Init(USART1_BAUDRATE);`,
    `    ULN2003_Init();                 // 等待 RS485 0x06 0x59 角度帧`,
    `}`,
  ].join('\n')
}

export function compileWirelessFirmware(id: WirelessModuleId, code: string): WirelessCompileResult {
  const cfg = createDefaultWirelessFirmwareConfig(id)
  const errors: string[] = []
  const warnings: string[] = []

  const baudMatch = code.match(/#define\s+USART1_BAUDRATE\s+(\d+)/)
  if (!baudMatch) {
    errors.push('缺少 #define USART1_BAUDRATE 宏定义')
  } else {
    const b = Number.parseInt(baudMatch[1], 10)
    if (!WIRELESS_VALID_BAUDS.includes(b as (typeof WIRELESS_VALID_BAUDS)[number])) {
      errors.push(`USART1_BAUDRATE=${b} 非法，允许值：${WIRELESS_VALID_BAUDS.join(' / ')}`)
    } else {
      cfg.baudRate = b
      if (b !== 57600) {
        warnings.push(`当前串口波特率为 ${b} bps（实验台默认 57600），上位机需同步修改波特率否则通信乱码。`)
      }
    }
  }

  const addrMatch = code.match(
    /#define\s+LOCAL_RS485_ADDR\s+\{\s*0x([0-9a-fA-F]{1,2})\s*,\s*0x([0-9a-fA-F]{1,2})\s*,\s*0x([0-9a-fA-F]{1,2})\s*,\s*0x([0-9a-fA-F]{1,2})\s*\}/,
  )
  if (addrMatch) {
    cfg.rs485Addr = [
      Number.parseInt(addrMatch[1], 16),
      Number.parseInt(addrMatch[2], 16),
      Number.parseInt(addrMatch[3], 16),
      Number.parseInt(addrMatch[4], 16),
    ]
  }

  if (id === 'wifiI' || id === 'wifiII') {
    const ssid = code.match(/#define\s+WIFI_SSID\s+"([^"]{1,32})"/)
    const pwd = code.match(/#define\s+WIFI_PASSWORD\s+"([^"]{8,32})"/)
    const ip = code.match(/#define\s+WIFI_SELF_IP\s+"(\d+\.\d+\.\d+\.\d+)"/)
    const port = code.match(/#define\s+WIFI_TCP_PORT\s+(\d+)/)
    if (ssid) cfg.wifiSsid = ssid[1]
    else errors.push('WIFI_SSID 需为 1~32 字符非空字符串')
    if (pwd) cfg.wifiPwd = pwd[1]
    else errors.push('WIFI_PASSWORD 至少 8 位（WPA2_PSK 要求）')
    if (ip) cfg.wifiIp = ip[1]
    if (port) {
      const p = Number.parseInt(port[1], 10)
      if (p < 1 || p > 65535) errors.push('WIFI_TCP_PORT 需在 1~65535 之间')
      else cfg.wifiPort = p
    }
  }

  if (id === 'bleI' || id === 'bleII') {
    const name = code.match(/#define\s+BLE_DEVICE_NAME\s+"([^"]{1,20})"/)
    const key = code.match(/#define\s+BLE_AES128_KEY\s+"([^"]+)"/)
    if (name) cfg.bleName = name[1]
    if (key) {
      if (key[1].length !== 16) errors.push(`BLE_AES128_KEY 必须严格 16 字节（当前 ${key[1].length} 字节）`)
      else cfg.bleAesKey = key[1]
    }
  }

  if (id === 'zigbeeCoord' || id === 'cc2530SensorI' || id === 'cc2530SensorII') {
    const pan = code.match(/#define\s+ZDAPP_CONFIG_PAN_ID\s+0x([0-9a-fA-F]{1,4})/)
    const ch = code.match(/#define\s+ZIGBEE_RF_CHANNEL\s+(\d+)/)
    if (pan) {
      cfg.zigbeePanId = Number.parseInt(pan[1], 16) & 0xffff
    } else {
      errors.push('缺少合法的十六进制 ZDAPP_CONFIG_PAN_ID（如 0x1234）')
    }
    if (ch) {
      const c = Number.parseInt(ch[1], 10)
      if (c < 11 || c > 26) errors.push(`ZIGBEE_RF_CHANNEL=${c} 超出 IEEE 802.15.4 合法信道 11~26`)
      else cfg.zigbeeChannel = c
    } else {
      errors.push('缺少 ZIGBEE_RF_CHANNEL 定义')
    }
  }

  if (id === 'loraI' || id === 'loraII') {
    const freq = code.match(/#define\s+LORA_KHZ\s+(\d+)/)
    if (!freq) {
      errors.push('缺少 #define LORA_KHZ 宏定义')
    } else {
      const f = Number.parseInt(freq[1], 10)
      if (f < 420000 || f > 500000) {
        errors.push(`LORA_KHZ=${f} 超出门思 UM402 433MHz 频段范围 (420000 ~ 500000 kHz)`)
      } else {
        cfg.loraFreqKhz = f
      }
    }
  }

  if (id === 'nbiot') {
    const dev = code.match(/#define\s+NBIOT_DEVICE_ID\s+"([0-9A-Za-z_-]{6,32})"/)
    const key = code.match(/#define\s+NBIOT_FT_KEY\s+"([0-9A-Za-z]{8,64})"/)
    const ip = code.match(/#define\s+NBIOT_CLOUD_IP\s+"(\d+\.\d+\.\d+\.\d+)"/)
    const port = code.match(/#define\s+NBIOT_CLOUD_PORT\s+(\d+)/)
    if (dev) cfg.deviceId = dev[1]
    else errors.push('NBIOT_DEVICE_ID 格式不合法')
    if (key) cfg.ftKey = key[1]
    if (ip) cfg.cloudIp = ip[1]
    if (port) cfg.cloudPort = Number.parseInt(port[1], 10)
  }

  if (id === 'lte4g') {
    const dev = code.match(/#define\s+deviceID\s+"([0-9A-Za-z_-]{6,32})"/)
    const key = code.match(/#define\s+FT_KEY\s+"([0-9A-Za-z]{8,64})"/)
    const ip = code.match(/#define\s+SERVER_IP\s+"(\d+\.\d+\.\d+\.\d+)"/)
    const port = code.match(/#define\s+SERVER_PORT\s+(\d+)/)
    if (dev) cfg.deviceId = dev[1]
    else errors.push('deviceID 格式不合法')
    if (key) cfg.ftKey = key[1]
    else errors.push('FT_KEY 鉴权密钥缺失')
    if (ip) cfg.cloudIp = ip[1]
    if (port) cfg.cloudPort = Number.parseInt(port[1], 10)
  }

  const spec = WIRELESS_MODULES[id]
  const toolchain = spec.debuggerType === 'CC-Debugger 10P' ? 'IAR EW8051 v8.10' : 'ARMCC V5.06 (Keil MDK)'
  const binarySummary =
    errors.length === 0
      ? `${toolchain} · 0 Error(s), ${warnings.length} Warning(s) · Flash Image Ready (${spec.shortName}.hex)`
      : `${toolchain} · ${errors.length} Error(s) · Build Aborted`

  return { ok: errors.length === 0, config: cfg, errors, warnings, binarySummary }
}
