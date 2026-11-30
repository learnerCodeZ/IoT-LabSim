/**
 * 从官方 2 号实验箱（04-无线通信技术）源码 ZIP 中提取精简核心 C 源码
 * 自动处理 ZIP GBK 路径、GB18030 -> UTF-8 转码与 C 函数符号提取
 * 生成按无线系列懒加载的静态 JSON 至 public/wireless-sources/<bundleId>.json
 *
 * 用法：node scripts/sync-wireless-sources.mjs <04-无线通信技术根目录>
 *       或设置环境变量 FTABLE_WIRELESS_ROOT
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')
const OUT_DIR = path.join(ROOT_DIR, 'public', 'wireless-sources')
const WIRELESS_ROOT = process.argv[2] || process.env.FTABLE_WIRELESS_ROOT

if (!WIRELESS_ROOT || !fs.existsSync(WIRELESS_ROOT)) {
  console.error('用法: node scripts/sync-wireless-sources.mjs <04-无线通信技术根目录> (或设置 FTABLE_WIRELESS_ROOT)')
  process.exit(1)
}

const utf8Fatal = new TextDecoder('utf-8', { fatal: true })
const gb18030 = new TextDecoder('gb18030')

function decodeText(buf) {
  let text
  try {
    text = utf8Fatal.decode(buf)
  } catch {
    text = gb18030.decode(buf)
  }
  return text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\t/g, '    ')
}

/** 轻量无依赖 ZIP 读取器（兼容 Windows GBK 中文文件名与 Deflate/Store 压缩） */
const zipCache = new Map()
function parseZipIndex(zipPath) {
  if (zipCache.has(zipPath)) return zipCache.get(zipPath)
  const buf = fs.readFileSync(zipPath)
  let eocdOffset = -1
  const minPos = Math.max(0, buf.length - 65557)
  for (let i = buf.length - 22; i >= minPos; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) throw new Error(`Invalid ZIP (no EOCD): ${zipPath}`)
  const cdCount = buf.readUInt16LE(eocdOffset + 10)
  const cdOffset = buf.readUInt32LE(eocdOffset + 16)
  const entries = []
  let pos = cdOffset
  for (let i = 0; i < cdCount; i++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break
    const flag = buf.readUInt16LE(pos + 8)
    const method = buf.readUInt16LE(pos + 10)
    const compSize = buf.readUInt32LE(pos + 20)
    const nameLen = buf.readUInt16LE(pos + 28)
    const extraLen = buf.readUInt16LE(pos + 30)
    const commentLen = buf.readUInt16LE(pos + 32)
    const localHeaderOffset = buf.readUInt32LE(pos + 42)
    const nameBytes = buf.subarray(pos + 46, pos + 46 + nameLen)
    const name = (flag & 0x800 ? utf8Fatal.decode(nameBytes) : gb18030.decode(nameBytes)).replace(/\\/g, '/')
    entries.push({ name, method, compSize, localHeaderOffset })
    pos += 46 + nameLen + extraLen + commentLen
  }
  const index = { buf, entries }
  zipCache.set(zipPath, index)
  return index
}

function readZipEntryBySuffix(zipPath, suffix) {
  const { buf, entries } = parseZipIndex(zipPath)
  const normalized = suffix.replace(/\\/g, '/').toLowerCase()
  const hit = entries.find((e) => e.name.toLowerCase().endsWith(normalized))
  if (!hit) {
    throw new Error(`Entry "${suffix}" not found in ${zipPath}`)
  }
  const lh = hit.localHeaderOffset
  if (buf.readUInt32LE(lh) !== 0x04034b50) {
    throw new Error(`Corrupt local header for ${hit.name}`)
  }
  const nameLen = buf.readUInt16LE(lh + 26)
  const extraLen = buf.readUInt16LE(lh + 28)
  const dataStart = lh + 30 + nameLen + extraLen
  const compressed = buf.subarray(dataStart, dataStart + hit.compSize)
  if (hit.method === 0) return Buffer.from(compressed)
  if (hit.method === 8) return zlib.inflateRawSync(compressed)
  throw new Error(`Unsupported ZIP method ${hit.method} for ${hit.name}`)
}

/** 轻量 C 函数定义扫描器（兼容 STM32 HAL/StdPeriph、CC2530 Z-Stack 与 CC2541 BLE OSAL 类型名） */
function extractSymbols(content) {
  const lines = content.split('\n')
  const symbols = []
  const skipKeywords = new Set([
    'if', 'else', 'for', 'while', 'switch', 'catch', 'sizeof', 'return', 'case', 'do', 'typeof', 'defined',
  ])
  const funcRegex =
    /^\s*(?:(?:static|inline|extern|unsigned|signed|const|volatile|void|int|char|short|long|float|double|u8|u16|u32|s8|s16|s32|uint8|uint16|uint32|int8|int16|int32|UINT8|UINT16|UINT32|uint8_t|uint16_t|uint32_t|int8_t|int16_t|int32_t|bStatus_t|ZStatus_t|bool|BOOL)\s+\*?\s*)+([A-Za-z_][A-Za-z0-9_]*)\s*\([^;]*\)\s*\{?\s*$/

  let inBlockComment = false
  let braceDepth = 0
  let currentFn = null

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    let clean = ''
    let j = 0
    while (j < raw.length) {
      if (inBlockComment) {
        if (raw[j] === '*' && raw[j + 1] === '/') {
          inBlockComment = false
          j += 2
        } else j++
      } else if (raw[j] === '/' && raw[j + 1] === '*') {
        inBlockComment = true
        j += 2
      } else if (raw[j] === '/' && raw[j + 1] === '/') {
        break
      } else {
        clean += raw[j]
        j++
      }
    }

    const trimmed = clean.trim()
    if (!currentFn && braceDepth === 0) {
      const m = trimmed.match(funcRegex)
      if (m && !skipKeywords.has(m[1]) && !trimmed.endsWith(';')) {
        let hasBrace = clean.includes('{')
        if (!hasBrace) {
          for (let k = i + 1; k < Math.min(i + 4, lines.length); k++) {
            const nextTrim = lines[k].replace(/\/\/.*$/, '').trim()
            if (!nextTrim) continue
            if (nextTrim.startsWith('{')) hasBrace = true
            break
          }
        }
        if (hasBrace) {
          currentFn = {
            name: m[1],
            startLine: i + 1,
            endLine: i + 1,
            signature: trimmed.replace(/\s*\{.*$/, '').slice(0, 96),
            openDepth: 0,
            entered: false,
          }
        }
      }
    }

    for (const ch of clean) {
      if (ch === '{') {
        braceDepth++
        if (currentFn && !currentFn.entered && braceDepth > currentFn.openDepth) {
          currentFn.entered = true
        }
      } else if (ch === '}') {
        braceDepth = Math.max(0, braceDepth - 1)
        if (currentFn && currentFn.entered && braceDepth === currentFn.openDepth) {
          currentFn.endLine = i + 1
          symbols.push({
            name: currentFn.name,
            startLine: currentFn.startLine,
            endLine: currentFn.endLine,
            signature: currentFn.signature,
          })
          currentFn = null
        }
      }
    }
  }
  return symbols
}

const BUNDLE_MANIFEST = {
  wifi: {
    projectName: '实验7 WIFI光照无线采集与控制实验 (HOST + SLAVE).uvprojx',
    mcu: 'STM32F103CBT6 + ESP8266 (USART2 115200 bps)',
    archNote: 'HOST 作为 AP+TCP Server、SLAVE 作为 STA+TCP Client；SLAVE 经 RS485 采集光照传感器 (0x04 0x47) 经 ESP8266 无线发送至 HOST OLED 显示，HOST 下发 D6=ON/OFF 远程控灯。',
    files: [
      { id: 'HOST/user/main.c', zip: '01 短距离无线通信-WiFi\\04 源码\\实验7 WIFI光照无线采集与控制实验 20230630.zip', entry: 'HOST/user/main.c', role: 'HOST 主控循环：WiFi AP/Server 建链与 OLED 光照刷新' },
      { id: 'HOST/user/WIFI/wifi.h', zip: '01 短距离无线通信-WiFi\\04 源码\\实验7 WIFI光照无线采集与控制实验 20230630.zip', entry: 'HOST/user/WIFI/wifi.h', role: 'ESP8266 状态机枚举、AT 指令缓冲与 SSID/IP 宏定义' },
      { id: 'HOST/user/WIFI/wifi.c', zip: '01 短距离无线通信-WiFi\\04 源码\\实验7 WIFI光照无线采集与控制实验 20230630.zip', entry: 'HOST/user/WIFI/wifi.c', role: 'ESP8266 AT 指令序列 (CWMODE/CWSAP/CIPMUX/CIPSERVER/CIPSEND) 与状态机' },
      { id: 'SLAVE/user/handle/handle.c', zip: '01 短距离无线通信-WiFi\\04 源码\\实验7 WIFI光照无线采集与控制实验 20230630.zip', entry: 'SLAVE/user/handle/handle.c', role: 'SLAVE 泛太 RS485 协议：GetGuangQiangPro() 发送 0x04 0x47 采集光照' },
      { id: 'SLAVE/user/WIFI/wifi.c', zip: '01 短距离无线通信-WiFi\\04 源码\\实验7 WIFI光照无线采集与控制实验 20230630.zip', entry: 'SLAVE/user/WIFI/wifi.c', role: 'SLAVE 客户端入网与解析无线指令 D6=ON / D6=OFF 控灯' },
    ],
  },
  ble: {
    projectName: '实验7 基于BLE的温湿度无线采集实验 (Central + Peripheral · IAR 8051)',
    mcu: 'TI CC2541 (8051 内核 + BLE 4.0 SoC · OSAL 协议栈)',
    archNote: 'CC2541 运行 TI BLE-Stack OSAL 多任务调度；Central 扫描连接 Peripheral 并启用 Char6 Notify，采用 20 字节分包头 [(total<<4)|seq, rand] 透明传输泛太 RS485 温湿度帧 (0x04 0x01/0x1B)。',
    files: [
      { id: 'Central/simpleBLECentral.c', zip: '02 短距离无线通信-蓝牙\\04 源码\\实验7 基于BLE的温湿度无线采集实验.zip', entry: 'host/Projects/ble/SimpleBLECentral/Source/simpleBLECentral.c', role: 'BLE 主机核心：扫描建链、Char6 Notify 重组 20B 分包与温湿度解析 sersorDataHandle()' },
      { id: 'Central/OSAL_simpleBLECentral.c', zip: '02 短距离无线通信-蓝牙\\04 源码\\实验7 基于BLE的温湿度无线采集实验.zip', entry: 'host/Projects/ble/SimpleBLECentral/Source/OSAL_simpleBLECentral.c', role: 'OSAL 任务表 tasksArr[] 与 osalInitTasks() 多任务调度初始化' },
      { id: 'Peripheral/simpleBLEPeripheral.c', zip: '02 短距离无线通信-蓝牙\\04 源码\\实验7 基于BLE的温湿度无线采集实验.zip', entry: 'slave/Projects/ble/SimpleBLEPeripheral/Source/simpleBLEPeripheral.c', role: 'BLE 从机核心：周期采 RS485 传感器并分包 Notify 发送至主机' },
      { id: 'Central/crc.c', zip: '02 短距离无线通信-蓝牙\\04 源码\\实验7 基于BLE的温湿度无线采集实验.zip', entry: 'host/Projects/ble/SimpleBLECentral/Source/crc/crc.c', role: 'CC2541 端 Dallas/Maxim CRC8 查表校验' },
    ],
  },
  zigbee: {
    projectName: '实验7/8 ZigBee 温湿度采集与声光控制 (Z-Stack · IAR 8051)',
    mcu: 'TI CC2530 (8051 内核 + IEEE 802.15.4 2.4GHz SoC · Z-Stack)',
    archNote: '协调器建立 PAN 网络（默认信道 11、PANID 0x1234），CC2530 传感器节点作为 Router/EndDevice 入网后定时通过 AF_DataRequest() 无线回传温湿度帧，实验 8 支持无线广播/单播控制声光执行器。',
    files: [
      { id: 'Lab7/SampleApp.h', zip: '03 短距离无线通信-zigbee\\04 源码\\实验7 ZigBee温湿度无线采集实验.zip', entry: 'Source/SampleApp.h', role: '端点、ClusterID、定时采集事件与组播组号 (0x0001) 定义' },
      { id: 'Lab7/SampleApp.c', zip: '03 短距离无线通信-zigbee\\04 源码\\实验7 ZigBee温湿度无线采集实验.zip', entry: 'Source/SampleApp.c', role: 'Z-Stack 应用核心：入网回调、温湿度定时采集 SampleApp_SendTempData() 与协调器解包显示' },
      { id: 'Lab7/f8wConfig.cfg', zip: '03 短距离无线通信-zigbee\\04 源码\\实验7 ZigBee温湿度无线采集实验.zip', entry: 'Tools/CC2530DB/f8wConfig.cfg', role: 'ZigBee 射频信道 DEFAULT_CHANLIST 与 ZDAPP_CONFIG_PAN_ID 配置文件' },
      { id: 'Lab8/SampleApp_Ctrl.c', zip: '03 短距离无线通信-zigbee\\04 源码\\实验8 ZigBee声光无线控制实验.zip', entry: 'Source/SampleApp.c', role: '实验 8 声光无线控制：串口接收控制指令并经 AF 无线下发控制蜂鸣器/LED' },
    ],
  },
  lora: {
    projectName: '实验3/4 LoRa 温湿度采集与步进电机无线控制 (STM32 + UM402)',
    mcu: 'STM32F103CBT6 + 门思 UM402 433MHz 扩频模组 (SETA=PA4, SETB=PA6)',
    archNote: '上电先置 SETA=1, SETB=1 发送 23 字节 Tab_LORA_SET 配置频率 (LORA_KHZ, 默认 422000 kHz)，收到 0x24 应答后切回 SETA=0, SETB=0 正常透传模式，收发泛太 RS485 温湿度或步进电机指令。',
    files: [
      { id: 'Host/User/lora/lora.c', zip: '04 长距离无线通信-Lora\\04 源码\\实验3 Lora 温湿度无线采集实验.zip', entry: 'host/User/lora/lora.c', role: 'UM402 23B 配置帧 Tab_LORA_SET、LORA_KHZ 编码与 SETA/SETB 模式切换' },
      { id: 'Host/User/main.c', zip: '04 长距离无线通信-Lora\\04 源码\\实验3 Lora 温湿度无线采集实验.zip', entry: 'host/User/main.c', role: 'LoRa 主机主循环：轮询接收远端温湿度并刷新 OLED 与串口输出' },
      { id: 'Slave/User/main.c', zip: '04 长距离无线通信-Lora\\04 源码\\实验3 Lora 温湿度无线采集实验.zip', entry: 'slave/User/main.c', role: 'LoRa 从机主循环：通过 RS485 采集温湿度传感器后经 LoRa 无线回传' },
      { id: 'MotorHost/User/main.c', zip: '04 长距离无线通信-Lora\\04 源码\\实验4 Lora 步进电机无线控制实验20221026.zip', entry: 'host/User/main.c', role: '实验 4 主机：解析串口无换行角度 (-360~360) 封装 0x06 0x59 经 LoRa 无线下发' },
    ],
  },
  nbiot: {
    projectName: '实验7 NB-IoT 温湿度采集上云 (STM32 + Quectel BC95-B5 CoAP)',
    mcu: 'STM32F103CBT6 + 移远 Quectel BC95-B5 (USART2 9600 bps · 电信 Band5)',
    archNote: 'STM32 驱动 BC95-B5 执行 CFUN/NCONFIG/NRB/CEREG 入网并创建 UDP Socket (NSOCR)，通过自研轻量化 CoAP 协议栈经 AT+NSOST 发送 JSON 至泛太云平台 /upstream/{deviceId} 并监听 /downstream 下行控制。',
    files: [
      { id: 'User/main.c', zip: '05 长距离无线通信-NB-IoT\\04 源码\\实验7 NB-IoT温湿度采集实验.zip', entry: 'User/main.c', role: '主函数：BC95 上电、NB 入网状态机、定时采温湿度与 CoAP 上云调度' },
      { id: 'User/nbIoT/nbIoT.h', zip: '05 长距离无线通信-NB-IoT\\04 源码\\实验7 NB-IoT温湿度采集实验.zip', entry: 'User/nbIoT/nbIoT.h', role: 'NB-IoT AT 指令枚举、设备号/云端 IP 与端口定义' },
      { id: 'User/nbIoT/nbIoT.c', zip: '05 长距离无线通信-NB-IoT\\04 源码\\实验7 NB-IoT温湿度采集实验.zip', entry: 'User/nbIoT/nbIoT.c', role: 'BC95 AT 状态机：AT+CFUN/NCONFIG/NRB/CEREG/NSOCR/NSOST/NSORF 完整实现' },
      { id: 'User/coap/coapself.c', zip: '05 长距离无线通信-NB-IoT\\04 源码\\实验7 NB-IoT温湿度采集实验.zip', entry: 'User/coap/coapself.c', role: 'CoAP 封包与泛太云 JSON 组装 (/upstream & /downstream 订阅与 ACK 回复)' },
      { id: 'User/cmd/cmd.c', zip: '05 长距离无线通信-NB-IoT\\04 源码\\实验7 NB-IoT温湿度采集实验.zip', entry: 'User/cmd/cmd.c', role: '泛太 RS485 温湿度采集帧 (0x04 0x01 / 0x04 0x1B) 组帧与解析' },
    ],
  },
  lte4g: {
    projectName: '实验5 4G 温湿度采集上云 (STM32 + Quectel EC20 R2.1 TCP/UDP)',
    mcu: 'STM32F103CBT6 + 移远 Quectel EC20 R2.1 (USART2 115200 bps · 4G LTE)',
    archNote: 'STM32 经 AT+CPIN?/CREG?/CGREG?/QICSGP/QIACT 完成 4G 附着与 PDP 激活，通过 AT+QIOPEN 建立 TCP/UDP 通道，经 AT+QISEND 上传带 deviceId 与 FT-KEY 的 JSON 遥测并由 Json_Sys() 解析云端下行指令。',
    files: [
      { id: 'user/main.c', zip: '05 长距离无线通信-4G\\04 源码\\实验5 4G温湿度采集实验.zip', entry: 'user/main.c', role: '4G 主控循环：EC20 开机入网、周期采温湿度与心跳上报' },
      { id: 'user/LTE4G/LTE4G.h', zip: '05 长距离无线通信-4G\\04 源码\\实验5 4G温湿度采集实验.zip', entry: 'user/LTE4G/LTE4G.h', role: '云平台鉴权宏定义 deviceID 与 FT_KEY' },
      { id: 'user/LTE4G/LTE4G.c', zip: '05 长距离无线通信-4G\\04 源码\\实验5 4G温湿度采集实验.zip', entry: 'user/LTE4G/LTE4G.c', role: 'EC20 AT 驱动：CPIN/CREG/QIACT/QIOPEN TCP/UDP 建链与 AT+QISEND 发送' },
      { id: 'user/handle/handle.c', zip: '05 长距离无线通信-4G\\04 源码\\实验5 4G温湿度采集实验.zip', entry: 'user/handle/handle.c', role: 'RS485 采温湿度 (0x04 0x01/0x1B)、组装泛太云 JSON 与 Json_Sys() 下行解析' },
    ],
  },
}

fs.mkdirSync(OUT_DIR, { recursive: true })

let totalBytes = 0
for (const [bundleId, meta] of Object.entries(BUNDLE_MANIFEST)) {
  const filesOut = []
  for (const f of meta.files) {
    const zipAbs = path.join(WIRELESS_ROOT, f.zip)
    if (!fs.existsSync(zipAbs)) {
      throw new Error(`Missing source ZIP: ${zipAbs}`)
    }
    const rawBuf = readZipEntryBySuffix(zipAbs, f.entry)
    const content = decodeText(rawBuf)
    if (content.includes('\uFFFD')) {
      console.warn(`[WARN] Replacement char U+FFFD found in ${bundleId}/${f.id}`)
    }
    const symbols = extractSymbols(content)
    filesOut.push({
      id: f.id,
      lang: 'c',
      role: f.role,
      lineCount: content.split('\n').length,
      symbols,
      content,
    })
  }
  const bundle = {
    moduleId: bundleId,
    projectName: meta.projectName,
    mcu: meta.mcu,
    archNote: meta.archNote,
    files: filesOut,
  }
  const jsonText = JSON.stringify(bundle)
  const outPath = path.join(OUT_DIR, `${bundleId}.json`)
  fs.writeFileSync(outPath, jsonText, 'utf-8')
  totalBytes += Buffer.byteLength(jsonText, 'utf-8')
  console.log(
    `[OK] ${bundleId.padEnd(8)} -> ${filesOut.length} files, ${(Buffer.byteLength(jsonText) / 1024).toFixed(1)} KB, symbols: ${filesOut.reduce((s, x) => s + x.symbols.length, 0)}`,
  )
}
console.log(`Total generated: ${(totalBytes / 1024).toFixed(1)} KB in ${OUT_DIR}`)
