# 小账本 · Pocket Ledger

一个轻量、离线优先、可安装到主流平台的个人收支记账 PWA。纯静态文件、无第三方运行依赖，适合在不同电脑和 AI agent 之间迁移项目源码。

## 当前 MVP

- 记录收入/支出：金额、分类、日期、备注。
- 月度收入、支出、结余与笔数汇总。
- 按月份、类型筛选；按分类/备注搜索。
- 编辑、删除记录。
- 导出 JSON 备份、导入 JSON 备份、导出 CSV。
- 本地浏览器存储；不登录、不上传、不接入银行账户。
- PWA 离线壳：首次在线打开后，可在同一浏览器设备离线启动。

## 快速启动

需要 Node.js 22+（仅跑测试）和 Python 3（静态开发服务器）：

```bash
npm test
npm start
```

然后打开 <http://localhost:4173>。

## 安装到设备

需要用 `localhost` 或 HTTPS 打开；普通 HTTP 远程地址不能注册 Service Worker。

- **Android：** Chrome 打开部署地址，选“安装应用”或“添加到主屏幕”。
- **iPhone/iPad：** Safari 打开 HTTPS 地址，分享菜单 → “添加到主屏幕”。iOS 不提供与 Android 完全相同的自动安装提示。
- **Windows / macOS：** Chrome 或 Edge 打开地址，从地址栏安装图标或浏览器菜单安装。
- 项目目前是可安装的 PWA，不是 App Store / Google Play 原生包；如需上架商店，后续再加原生壳、签名和商店配置。

## 数据与迁移

账目保存在当前浏览器的 `localStorage`，**不会自动在不同设备/浏览器同步**。迁移步骤：旧设备“导出备份” → 把 JSON 文件安全地传到新设备 → 新设备打开应用并“导入备份”。CSV 适合表格分析，但 JSON 才是可完整恢复的备份格式。

备份 JSON 是明文文件。请安全保存，不要把它提交到 Git 仓库。浏览器清除站点数据前先导出备份。

## 项目结构

- `index.html`, `styles.css`, `app.js` — 安装式前端与交互。
- `src/ledger.js` — 金额、校验、汇总、筛选和备份/CSV 逻辑。
- `src/storage.js` — 本地保存适配器。
- `service-worker.js`, `manifest.webmanifest` — PWA 离线壳和安装元数据。
- `test/` — Node 内置测试，无 npm 依赖。
- `README.md`, `MIGRATION.md` — 跨 agent 项目说明、平台安装与数据迁移指引。

## 边界与后续方向

MVP 暂不包含预算、周期账单、账户/钱包、多币种、云同步、多人共享或银行导入。后续优先可加：分类统计图、账单附件、加密备份，以及用户明确选择的同步后端。
