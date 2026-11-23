# IoT-LabSim

物联网与计算机系统虚拟仿真实验平台。当前版本提供 TEC-XP-II 脱机运算器、计组上位机、F-table 磁吸装配、ZigBee 组网和高频 RFID 的浏览器教学原型。实物面板尺寸、接线定义、指令编码及校内实验流程仍待实机校准。

使用 Node.js 24。在项目目录运行以下命令。

```sh
npm ci
npm run dev
```

`npm test` 运行仿真行为检查。`npm run build` 类型检查并输出可静态部署的 `dist/`。
