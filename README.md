# IoT-LabSim

物联网与计算机系统虚拟仿真实验平台，单应用一体化架构：

- **TEC-XP-II 计组实验台 (`#tec`)**：脱机运算器（ALU 接线与 16 位运算）与计组上位机指令单步执行。
- **F-table 物联网磁吸实验台 (`#ftable`)**：
  - **RFID 原理与应用（SeaIOT-FTable-02 · 3 号实验箱）**：完整复刻 125K 低频 / 13.56M 高频 (14443A & 15693) / 900M 超高频 / 2.4G 微波 / 智能条码 / 智能指纹 6 大系列 31 项官方实验，内置真实泛太 RS485 CRC8 协议帧仿真、虚拟 J-Link 固件编译烧录、实板 Keil/C51/C# 源码浏览器与 8 道源码填空/排错闯关。使用说明见 [docs/SeaIOT-FTable-02自动识别仿真平台-使用手册.pdf](docs/SeaIOT-FTable-02自动识别仿真平台-使用手册.pdf)。
  - **物联网通信技术（ZigBee 组网）** 与 **传感器原理与应用** 教学原型。

使用 Node.js 22+ / 24。在项目根目录运行以下命令：

```sh
npm ci
npm run dev
```

常用命令：

- `npm test`：运行全量仿真与实板源码索引测试（`tests/simulation.test.ts` + `tests/rfid-sim.test.ts`）。
- `npm run build`：执行 `vue-tsc --noEmit` 类型检查并输出可静态部署的 `dist/`。
- `node scripts/sync-real-sources.mjs [官方资料目录]`：按需从本地官方资料目录重新提取并生成 `public/real-sources/*.json`。
