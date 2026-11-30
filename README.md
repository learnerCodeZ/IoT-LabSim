# IoT-LabSim

物联网与计算机系统虚拟仿真实验平台，单应用一体化架构：

- **TEC-XP-II 计组实验台 (`#tec`)**：
  - **完整自由连线实验台（清华大学 TEC-XP-Ⅱ 1:1 实板仿真）**：支持四值逻辑自由连线（`0/1/Z/X`、单线叠插与 4P/8P/20P 彩虹排线、短路与三态总线冲突检测）、4×`AM2901` 16位运算器、`AM2910` + `LC4256V`（微程序/硬布线/独立8位ALU三合一 + 在线 ABEL 编译烧录与大实验指令扩展）、`HM6116` RAM / `HN58C65` EEPROM 扩展、`M82C51A` 串口、`LFEC3E` FPGA 第二 CPU、3×40P ZIF 锁紧座（14 种 74LS/SRAM 芯片）、`WinPc-Ec16` 监控终端与虚拟逻辑分析仪，全覆盖实验 1–9 + 课程大实验 + 自由设计。
  - 保留原精简教学原型（实验箱 / 上位机）供快速切换对比。
- **F-table 物联网磁吸实验台 (`#ftable`)**：
  - **RFID 原理与应用（SeaIOT-FTable-02 · 3 号实验箱）**：完整复刻 125K 低频 / 13.56M 高频 (14443A & 15693) / 900M 超高频 / 2.4G 微波 / 智能条码 / 智能指纹 6 大系列 31 项官方实验，内置真实泛太 RS485 CRC8 协议帧仿真、虚拟 J-Link 固件编译烧录、实板 Keil/C51/C# 源码浏览器与 8 道源码填空/排错闯关。
  - **物联网通信技术（ZigBee 组网）** 与 **传感器原理与应用** 教学原型。

## 配套技术资料

精选原厂硬件原理图、芯片/模组数据手册、通信协议速查与平台使用手册均已整理归档于 [`docs/`](docs/README.md)：

- [配套技术资料总目录 (`docs/README.md`)](docs/README.md)
- [SeaIOT-FTable-02 通信协议与硬件基线速查](docs/protocol-reference.md)
- [SeaIOT-FTable-02 仿真平台使用手册 (PDF)](docs/manuals/SeaIOT-FTable-02-仿真平台使用手册.pdf)
- 硬件原理图 (`docs/schematics/` · 8 份) · 芯片与模组数据手册 (`docs/datasheets/` · 6 份) · 课程习题与题库 (`docs/study/` · 3 份)

## 快速启动

使用 Node.js 22+ / 24。在项目根目录运行以下命令：

```sh
npm ci
npm run dev
```

常用命令：

- `npm test`：运行全量仿真与实板源码索引测试（`tests/simulation.test.ts` + `tests/rfid-sim.test.ts` + `tests/tec-xp-sim.test.ts`）。
- `npm run build`：执行 `vue-tsc --noEmit` 类型检查并输出可静态部署的 `dist/`。
- `node scripts/sync-real-sources.mjs [官方资料目录]`：按需从本地官方资料目录重新提取并生成 `public/real-sources/*.json`。

## 贡献者

感谢参与项目建设的贡献者（完整提交统计见 [Insights → Contributors](https://github.com/learnerCodeZ/IoT-LabSim/graphs/contributors)）：

<table>
  <tr>
    <td align="center">
      <a href="https://github.com/learnerCodeZ">
        <img src="https://github.com/learnerCodeZ.png?size=64" width="64" height="64" alt="learnerCodeZ" /><br />
        <sub><b>learnerCodeZ</b></sub>
      </a>
    </td>
    <td align="center">
      <a href="https://github.com/mingmingmingming587">
        <img src="https://github.com/mingmingmingming587.png?size=64" width="64" height="64" alt="mingmingmingming587" /><br />
        <sub><b>mingmingmingming587</b></sub>
      </a>
    </td>
  </tr>
</table>
