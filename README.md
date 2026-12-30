# Telemetry 管理台

管理台提供项目概览、异常排查、版本与工具链分布、反馈处理和按日使用洞察。管理员可模拟灰度开关、发布签名版本通道、回滚配置和查看审计记录。只读成员只能访问分配给自己的项目。

管理员可在桌面异常详情查看设备名和发生时关联的员工。关联来自设备自报，不能证明是谁操作。无可靠记录时显示未知。已通过构建和浏览器回归，隔离联调覆盖换人、名册重导、只读权限及设备筛选与跳转。未接入生产名册。

[服务端](https://github.com/linlay/error-hub-server) · [接口文档](https://github.com/linlay/error-hub-server/blob/main/plans/02-api.md) · [使用洞察](https://github.com/linlay/error-hub-server/blob/main/plans/preview-usage.png) · [灰度模拟](https://github.com/linlay/error-hub-server/blob/main/plans/preview-rollout.png)

管理员在「项目管理 → 接入说明 → 灰度测试」核对公钥指纹，点击「下载 rollout.json」导出当前签名公钥。首次发布时将文件放到独立的 HTTPS 静态地址。换钥期间需保留仍在使用的旧公钥，不能直接用单钥文件覆盖线上公钥集。

管理员在「管理 → 桌面公告」预览纯文本并保存草稿。先填登录服务验证的账号标识试发，请测试者在 15 分钟内启动或登录。发布可排期，全量须再次确认。持续前台可能错过公告，撤回只能阻止后续下发。展示和确认分别按回报安装数统计。

## 交互原型

下载并用浏览器打开[部门活跃度与个人月历](prototypes/department-activity.html)。从成员列表点击姓名进入个人月历，点击日期查看设备与功能次数。示例组织和使用记录均为模拟数据。原型独立运行，不调用管理台接口，也不进入生产构建。

## 开发

使用 Node.js 22.12 或更高版本。将两个仓库分别放在 `telemetry/telemetry-server` 和 `telemetry/telemetry-website`。请配套使用升级后的服务端，旧版项目、账号及异常协议的差异见[升级提示](https://github.com/linlay/error-hub-server#第一次使用)。

在相邻的 `telemetry-server` 目录执行 `go run ./cmd/error-hub`，然后在本仓库运行以下命令。Vite 将 API 请求代理至本机 8188 端口。

```sh
npm ci
npm run dev
```

## 构建和验证

- 本仓库执行 `npm run build` 可独立完成类型检查并输出 `dist/`。
- 在相邻的 `telemetry-server` 目录执行 `make check` 可构建内嵌管理台的 Go 程序，并在独立的临时数据库上跑浏览器回归。
- 已构建 `../telemetry-server/bin/telemetry` 时，本仓库执行 `npm test`。测试会读取服务端仓库的 `projects.yml` 及 `contracts/v1/` 示例，使用本机 Chrome 或 Playwright Chromium。
