# 决策转盘（微信小程序 · 纯前端）

好玩的选择困难终结者：自定义选项、权重、淘汰模式、多转盘、转动记录，全部本地存储。
设计与技术细节见 [DESIGN.md](./DESIGN.md)。

## 运行

1. 安装并打开「微信开发者工具」（使用较新的稳定版）。
2. 导入项目 → 选择本目录 `wheel-mp`。
3. AppID：
   - 仅本地体验：保持 `touristappid`（游客模式）即可。
   - 真机预览 / 上传：改成你自己的小程序 AppID（`project.config.json` 的 `appid`，或导入时填写）。
4. 点「编译」，在模拟器查看；用「预览」扫码在真机验证（震动、清晰度必须真机看）。

## 验证核心算法（可选）

```bash
node tests/wheel.test.js
```

## 发布流程

1. 在 mp.weixin.qq.com 注册小程序账号（个人主体即可），拿到 AppID。
2. 后台填写《用户隐私保护指引》（本项目不收集个人信息）、选择服务类目、完成备案等上线前置步骤（以后台指引为准）。
3. 开发者工具「上传」→ 后台「版本管理」提交审核 → 通过后发布。
4. 审核文案/简介避免出现「抽奖、赌博、中奖」，使用「决策、选择」。

## 常见改动入口

| 想改什么 | 改哪里 |
|---|---|
| 转盘配色 | `utils/wheel.js` 的 `THEMES` |
| 内置模板 | `utils/templates.js` |
| 选项数量/权重上限 | `utils/wheel.js` 的 `MAX_OPTIONS` / `MAX_WEIGHT` |
| 转动时长与圈数 | `utils/wheel.js` 的 `planSpin` |
| 转盘外观（外圈、指针、中心按钮） | `utils/draw.js` |
| 主题色 | 各页面 `.wxss` 中的 `#FF5A3C` / `#2B2D42` |

## 已知取舍

- 内置本地转动与完成音效；音效、震动和深色模式均可在主页切换，设置保存在本机。
- 分享仅分享小程序入口，不携带转盘内容（避免超长路径参数的兼容问题）。
- tabBar 使用本地图标，并随深色模式切换普通态图标。

## 折叠屏适配（iPhone Duo）

依据微信官方 [折叠屏适配指南](https://developers.weixin.qq.com/miniprogram/dev/framework/FoldableScreenAdaptation.html)（页面更新日期：2026-12-04）、[大屏适配指南](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/adapt.html) 和 [getWindowInfo](https://developers.weixin.qq.com/miniprogram/dev/api/base/system/wx.getWindowInfo.html)。新增折叠屏能力要求基础库 **3.18.2+**；iPhone Duo 使用 **微信 8.0.81+**。开发者工具中选择对应或更新的基础库。

- 开启 `resizable`、自动横竖屏；保留原生导航和 tabBar，由微信切换横栏/竖栏。保持默认不延伸到侧边栏下方，侧边栏配色跟随深浅色设置。
- 四页在 `onShow`、`onResize` 重新读取窗口；按可用窗口宽度布局，不按机型名或 `foldState` 猜测尺寸。未使用需要注册/注销的折叠姿态监听。
- 原 750rpx 设计使用共享 `--rpx` 比例，480px 以上停止放大控件；正文最大宽度 960px，模板在 720px 以上显示三列。这两个断点是本项目的布局选择，不是设备物理尺寸。
- 四边安全区保留 CSS `env()` 回退；上下安全边距使用 `safeArea` 与 `screenTop` 转换为窗口内距离，避免重复预留原生导航栏。未写死指南中特定场景的 82px，也未另加固定 tabBar 高度。
- Canvas 在布局完成后重新测量并按 DPR 重建位图；忽略过期、零尺寸和卸载后的回调。调整尺寸保留当前角度、转动计划、淘汰状态以及编辑页未保存输入。

自动检查：

```bash
node tests/wheel.test.js
node tests/viewport.test.js
```

真机验收（仍需执行；普通浏览器预览不能替代微信运行环境）：

1. 外屏、展开内屏、内屏横屏、半折叠与分屏往返，检查四页没有横向溢出；测试冷启动、后台恢复及 tab 返回。
2. 转动中连续折叠/展开，检查清晰度、动画连续性与落点，最终只写入一条记录。
3. 在编辑页输入未保存标题、选项和批量文本，切换屏幕及旋转后确认内容保留；打开键盘，确认保存按钮可用且不遮挡输入。
4. 深浅色分别检查侧边栏文字、原生悬浮 tabBar、结果弹窗和保存条；重点检查顶部状态栏、左右安全区与底部最后一项是否可见、可点。
5. 在旧客户端、普通手机和缺少 `getWindowInfo` 的模拟环境下检查回退；新增导航外观以支持版本的微信真机为准。
