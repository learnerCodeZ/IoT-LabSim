/**
 * 2号无线实验箱 · 8 道实板源码通关挑战（覆盖 WiFi / BLE / ZigBee / LoRa / NB-IoT / 4G 真实固件易错点）
 */

import type { WirelessSourceAnchor } from './sourceCatalog.ts'

export interface WirelessChallengeOption {
  id: string
  label: string
  code: string
}

export interface WirelessSourceChallenge {
  id: string
  index: number
  tag: string
  difficulty: '基础' | '进阶' | '实板坑点'
  title: string
  scenario: string
  snippetTitle: string
  codeLines: string[]
  blankLineIndex: number
  options: WirelessChallengeOption[]
  correctOptionId: string
  explanation: string
  sourceAnchor: WirelessSourceAnchor
  relatedExpId: string
}

export const WIRELESS_SOURCE_CHALLENGES: WirelessSourceChallenge[] = [
  {
    id: 'wq-1-wifi-light',
    index: 1,
    tag: 'WiFi · ESP8266',
    difficulty: '基础',
    title: '实验 1.7：SLAVE 端采集光照传感器的泛太指令码',
    scenario: '在 WiFi 光照无线采集实验的 SLAVE/user/handle/handle.c 中，从机通过 RS485 向传感器采集光照强度的请求命令码是？',
    snippetTitle: 'SLAVE/user/handle/handle.c :: GetGuangQiangPro()',
    codeLines: [
      'void GetGuangQiangPro(void) {',
      '  char uart_buf[30];',
      '  uart_buf[1] = 0x04;   // 采集类指令',
      '  /* ___ 填入光照采集子指令码 ___ */',
      '  uart_buf[0] = 0x00;   // 数据长度',
      '  sensor_s_report(uart_buf);',
      '}',
    ],
    blankLineIndex: 3,
    options: [
      { id: 'a', label: 'A. 0x01（温度采集请求）', code: 'uart_buf[2] = 0x01;' },
      { id: 'b', label: 'B. 0x47（光照采集请求，响应 0x48）', code: 'uart_buf[2] = 0x47;' },
      { id: 'c', label: 'C. 0x1B（湿度采集请求）', code: 'uart_buf[2] = 0x1B;' },
      { id: 'd', label: 'D. 0x59（步进电机控制请求）', code: 'uart_buf[2] = 0x59;' },
    ],
    correctOptionId: 'b',
    explanation: '实板 handle.c 中温度为 0x04 0x01、湿度为 0x04 0x1B、光照为 0x04 0x47（应答 0x04 0x48）；0x06 0x59 属于控制类步进电机。',
    sourceAnchor: { bundleId: 'wifi', file: 'SLAVE/user/handle/handle.c', funcName: 'GetGuangQiangPro', label: '查看 GetGuangQiangPro()' },
    relatedExpId: 'wifi-7',
  },
  {
    id: 'wq-2-wifi-server',
    index: 2,
    tag: 'WiFi · TCP Server',
    difficulty: '实板坑点',
    title: 'ESP8266 开启 AT+CIPSERVER 前的强制前置条件',
    scenario: '学生在实验 1.5/1.6 直接发 AT+CIPSERVER=1,8080 收到 ERROR，查看 HOST/user/WIFI/wifi.c 后发现必须先执行哪条 AT 指令？',
    snippetTitle: 'HOST/user/WIFI/wifi.c :: TCP Server 初始化序列',
    codeLines: [
      'switch (CMD_CountNum) {',
      '  /* ___ 开启多连接模式 ___ */',
      '  case 1: CMD_CIPSERVER(1, Self_Port, &CMD_CountNum); break;',
      '}',
    ],
    blankLineIndex: 1,
    options: [
      { id: 'a', label: 'A. AT+CIPMUX=1（允许最多 5 路多连接）', code: 'case 0: CMD_CIPMUX(1, &CMD_CountNum); break;' },
      { id: 'b', label: 'B. AT+CIPMUX=0（单连接模式）', code: 'case 0: CMD_CIPMUX(0, &CMD_CountNum); break;' },
      { id: 'c', label: 'C. AT+CWLAP（扫描周边热点）', code: 'case 0: CMD_CWLAP(&CMD_CountNum); break;' },
      { id: 'd', label: 'D. AT+RESTORE（恢复出厂）', code: 'case 0: CMD_RESTORE(&CMD_CountNum); break;' },
    ],
    correctOptionId: 'a',
    explanation: 'ESP8266 规范要求仅在多连接模式 (AT+CIPMUX=1) 下才允许建立本地 TCP Server；单连接模式 (CIPMUX=0) 下发 CIPSERVER 必定返回 ERROR。',
    sourceAnchor: { bundleId: 'wifi', file: 'HOST/user/WIFI/wifi.c', funcName: 'ModeSetAP', label: '查看 HOST/wifi.c 建服务流程' },
    relatedExpId: 'wifi-5',
  },
  {
    id: 'wq-3-ble-subpkt',
    index: 3,
    tag: 'BLE · CC2541',
    difficulty: '进阶',
    title: 'BLE 4.0 单包 20 字节限制下的分包头解码',
    scenario: '一条泛太温湿度响应帧共 21 字节，超出 BLE 4.0 单包 20B MTU 上限。实板 simpleBLECentral.c 如何从 BleData[0] 解析总包数？',
    snippetTitle: 'Central/simpleBLECentral.c :: simpleBLECentralProcessGATTMsg()',
    codeLines: [
      'static uint8 total_pktN = 0;   // 分包总数',
      'static uint8 serial_pktN = 1;  // 当前分包序号',
      'if (serial_pktN == 1) {',
      '  /* ___ 取 BleData[0] 高 4 位作为分包总数 ___ */',
      '  pktRandom = BleData[1];',
      '}',
    ],
    blankLineIndex: 3,
    options: [
      { id: 'a', label: 'A. 高 4 位存总包数，低 4 位存当前包序号', code: 'total_pktN = (BleData[0] & 0xF0) >> 4;' },
      { id: 'b', label: 'B. 直接把整字节 BleData[0] 当作总字节长度', code: 'total_pktN = BleData[0];' },
      { id: 'c', label: 'C. 取低 4 位作为总包数', code: 'total_pktN = BleData[0] & 0x0F;' },
      { id: 'd', label: 'D. 与 0xFF 异或计算校验和', code: 'total_pktN = BleData[0] ^ 0xFF;' },
    ],
    correctOptionId: 'a',
    explanation: '实板将每包前 2 字节作为自定义分片头：Byte0=(total_pktN<<4)|serial_pktN，Byte1=pktRandom，剩余 18 字节传真实帧片段，重组完成后再交 sersorDataHandle() 校验 CRC8。',
    sourceAnchor: { bundleId: 'ble', file: 'Central/simpleBLECentral.c', funcName: 'simpleBLECentralProcessGATTMsg', label: '查看 BLE 分包重组源码' },
    relatedExpId: 'ble-7',
  },
  {
    id: 'wq-4-zigbee-group',
    index: 4,
    tag: 'ZigBee · Z-Stack',
    difficulty: '基础',
    title: 'ZigBee 广播 (0xFFFF) 与组播 (Group 0x0001) 的目标地址配置',
    scenario: '在实验 3.3 中，SampleApp_Flash_DstAddr 用于向加入 Group 1 的节点组播闪烁指令，其 addrMode 与 shortAddr 应配置为？',
    snippetTitle: 'Lab7/SampleApp.c :: SampleApp_Init()',
    codeLines: [
      'SampleApp_Periodic_DstAddr.addrMode = (afAddrMode_t)AddrBroadcast;',
      'SampleApp_Periodic_DstAddr.addr.shortAddr = 0xFFFF;',
      '/* ___ 配置组播模式与组号 0x0001 ___ */',
      'SampleApp_Flash_DstAddr.endPoint = SAMPLEAPP_ENDPOINT;',
    ],
    blankLineIndex: 2,
    options: [
      { id: 'a', label: 'A. afAddrGroup + SAMPLEAPP_FLASH_GROUP (0x0001)', code: 'SampleApp_Flash_DstAddr.addrMode = afAddrGroup; SampleApp_Flash_DstAddr.addr.shortAddr = 0x0001;' },
      { id: 'b', label: 'B. Addr16Bit + 0x0000（只发给协调器）', code: 'SampleApp_Flash_DstAddr.addrMode = Addr16Bit; SampleApp_Flash_DstAddr.addr.shortAddr = 0x0000;' },
      { id: 'c', label: 'C. AddrBroadcast + 0xFFFE', code: 'SampleApp_Flash_DstAddr.addrMode = AddrBroadcast; SampleApp_Flash_DstAddr.addr.shortAddr = 0xFFFE;' },
      { id: 'd', label: 'D. AddrNotPresent + 0x0001', code: 'SampleApp_Flash_DstAddr.addrMode = AddrNotPresent; SampleApp_Flash_DstAddr.addr.shortAddr = 0x0001;' },
    ],
    correctOptionId: 'a',
    explanation: 'Z-Stack 中组播必须设 addrMode=afAddrGroup 并指定组 ID (0x0001)；只有通过 aps_AddGroup() 加入该组的终端才会收到组播帧。',
    sourceAnchor: { bundleId: 'zigbee', file: 'Lab7/SampleApp.c', funcName: 'SampleApp_Init', label: '查看 SampleApp_Init()' },
    relatedExpId: 'zigbee-3',
  },
  {
    id: 'wq-5-lora-freq',
    index: 5,
    tag: 'LoRa · UM402',
    difficulty: '实板坑点',
    title: '门思 UM402 工作频点 LORA_KHZ 的 3 字节大端编码',
    scenario: '在 Host/User/lora/lora.c 中，默认频点 LORA_KHZ=422000 (0x067070) 需填入 23B 配置数组 Tab_LORA_SET，哪项编码正确？',
    snippetTitle: 'Host/User/lora/lora.c :: Tab_LORA_SET[23]',
    codeLines: [
      '#define LORA_KHZ 422000 // 420000 ~ 500000 kHz',
      'uint8_t Tab_LORA_SET[23] = {',
      '  0xFF, 0x56, 0xAE, 0x35, 0xA9, 0x55, 0x90, 0x02, ...,',
      '  /* ___ 3 字节大端频点写入配置帧 ___ */',
      '};',
    ],
    blankLineIndex: 3,
    options: [
      { id: 'a', label: 'A. 大端拆分高/中/低 3 字节 (0x06, 0x70, 0x70)', code: '((LORA_KHZ&0xFF0000)>>16), ((LORA_KHZ&0xFF00)>>8), (LORA_KHZ&0xFF)' },
      { id: 'b', label: 'B. 直接截断取低 8 位发送', code: '(LORA_KHZ & 0xFF), 0x00, 0x00' },
      { id: 'c', label: 'C. 转为 ASCII 字符串 "422000"', code: '"422000"' },
      { id: 'd', label: 'D. 除以 1000 只传 MHz 整数 422', code: '0x00, 0x01, 0xA6' },
    ],
    correctOptionId: 'a',
    explanation: '门思 UM402 要求以 kHz 为单位的 24-bit 无符号大端整数写入配置帧（422000 = 0x067070），且需先将 SETA=1、SETB=1 再发帧，收到 0x24 回码后拉低切回透传。',
    sourceAnchor: { bundleId: 'lora', file: 'Host/User/lora/lora.c', funcName: 'Lora_Init', label: '查看 lora.c :: Tab_LORA_SET' },
    relatedExpId: 'lora-1',
  },
  {
    id: 'wq-6-nbiot-scram',
    index: 6,
    tag: 'NB-IoT · BC95-B5',
    difficulty: '实板坑点',
    title: 'NB-IoT 修改 NCONFIG（扰码/自动入网）为何必须先关射频？',
    scenario: '实验 5.3/5.4 修改 CR_0354_0338_SCRAMBLING 或 AUTOCONNECT 时，BC95 固件状态机严格按哪条指令顺序执行？',
    snippetTitle: 'User/nbIoT/nbIoT.c :: NbIoTStartupConnect()',
    codeLines: [
      '/* Step 1: 关闭射频协议栈 */',
      '/* ___ 必须先执行此 AT 再改 NCONFIG ___ */',
      '/* Step 2: AT+NCONFIG=AUTOCONNECT,TRUE / SCRAMBLING */',
      '/* Step 3: AT+NRB 重启生效 -> AT+CFUN=1 入网 */',
    ],
    blankLineIndex: 1,
    options: [
      { id: 'a', label: 'A. AT+CFUN=0（最小功能模式/关射频）', code: '"AT+CFUN=0\\r\\n"' },
      { id: 'b', label: 'B. AT+NSOCR=DGRAM,17,5683,1（先建 Socket）', code: '"AT+NSOCR=DGRAM,17,5683,1\\r\\n"' },
      { id: 'c', label: 'C. AT+CSQ（只查信号即可）', code: '"AT+CSQ\\r\\n"' },
      { id: 'd', label: 'D. AT+CIMI（读 IMSI 后直接改）', code: '"AT+CIMI\\r\\n"' },
    ],
    correctOptionId: 'a',
    explanation: '移远 BC95 规定修改射频与入网 NV 参数 (AT+NCONFIG) 前必须先执行 AT+CFUN=0 关闭射频功能，并在写入后执行 AT+NRB 软重启才生效。',
    sourceAnchor: { bundleId: 'nbiot', file: 'User/nbIoT/nbIoT.c', funcName: 'NbIoTStartupConnect', label: '查看 nbIoT.c 入网序列' },
    relatedExpId: 'nbiot-3',
  },
  {
    id: 'wq-7-nbiot-coap',
    index: 7,
    tag: 'NB-IoT · CoAP',
    difficulty: '进阶',
    title: 'NB-IoT CoAP 上报 JSON 与下行 Confirmable ACK 机制',
    scenario: '在 User/coap/coapself.c 中，BC95 收到泛太云平台 CoAP 下行控制帧后，为何还要立即发送 6000... 的 UDP 回包？',
    snippetTitle: 'User/coap/coapself.c :: CoAPServerCtrlSensor()',
    codeLines: [
      '/* 收到云端 CoAP CON 下行控制帧后提取 2B Message ID (MsgIdHex) */',
      '/* ___ 向云平台发送 CoAP ACK (Type=2 -> 0x60, Code=0x00) ___ */',
      '/* 防止云端因未收到 ACK 重复重传控制指令导致电机多次误动作 */',
    ],
    blankLineIndex: 1,
    options: [
      { id: 'a', label: 'A. AT+NSOST 发送 6000 + MsgID 作为 CoAP ACK 确认', code: 'snprintf(buf, ..., "AT+NSOST=%d,%s,%s,%d,6000%s\\r\\n", sock, ip, port, 4, msgIdHex);' },
      { id: 'b', label: 'B. 直接执行 AT+NRB 重启模组清空缓冲', code: 'NbIoTSendFTCmd("AT+NRB\\r\\n");' },
      { id: 'c', label: 'C. 发送 AT+CFUN=0 断网防止重发', code: 'NbIoTSendFTCmd("AT+CFUN=0\\r\\n");' },
      { id: 'd', label: 'D. 忽略 Message ID 直接发 ASCII "OK"', code: 'NbIoTSendFTCmd("OK\\r\\n");' },
    ],
    correctOptionId: 'a',
    explanation: 'CoAP 首字节 0x60 = Ver(01) + Type(10=ACK) + TKL(0000)，Code=0x00 (Empty)，后跟原包的 2B Message ID；及时回 ACK 可避免云端重传同一条电机控制命令。',
    sourceAnchor: { bundleId: 'nbiot', file: 'User/coap/coapself.c', funcName: 'CoAPServerCtrlSensor', label: '查看 coapself.c :: CoAPServerCtrlSensor()' },
    relatedExpId: 'nbiot-8',
  },
  {
    id: 'wq-8-lte4g-json',
    index: 8,
    tag: '4G · EC20 云平台',
    difficulty: '基础',
    title: '4G 实验 6.5 上传泛太云平台 JSON 的两个关键鉴权字段',
    scenario: '在 user/handle/handle.c 的 TEMsensor_up() 中，若忘记修改 LTE4G.h 里的哪两个宏，云平台将无法识别设备归属？',
    snippetTitle: 'user/handle/handle.c :: TEMsensor_up()',
    codeLines: [
      '/* 组装泛太云平台 TCP JSON 报文 */',
      'snprintf((char*)tempData, sizeof(tempData),',
      '  /* ___ 填入含 deviceId 与 key 的标准 JSON 模板 ___ */',
      '  deviceID, localRFID, sensorIDaddr, deviceID, FT_KEY, intPart, fracPart, localRFID);',
    ],
    blankLineIndex: 2,
    options: [
      { id: 'a', label: 'A. deviceID 与 FT_KEY（connecttype="TCP", trantype="modbus"）', code: '"{\\"deviceId\\":\\"%s\\",...,\\"key\\":\\"%s\\",\\"connecttype\\":\\"TCP\\",\\"trantype\\":\\"modbus\\"}"' },
      { id: 'b', label: 'B. 只需传裸浮点数 "25.0" 不需要 JSON', code: '"%s.%s"' },
      { id: 'c', label: 'C. 只需传 SIM 卡 PIN 码 "1234"', code: '"PIN=1234"' },
      { id: 'd', label: 'D. 使用 CoAP 二进制头替代 JSON', code: '"60001234"' },
    ],
    correctOptionId: 'a',
    explanation: '泛太云平台通过 deviceId 绑定具体终端并通过 key (FT_KEY) 校验项目权限；4G 实验通过 TCP 通道上传 connecttype="TCP"，与 NB-IoT 的 connecttype="CoAP" 形成鲜明对照。',
    sourceAnchor: { bundleId: 'lte4g', file: 'user/handle/handle.c', funcName: 'TEMsensor_up', label: '查看 handle.c :: TEMsensor_up()' },
    relatedExpId: 'lte4g-5',
  },
]
