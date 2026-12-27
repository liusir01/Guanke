# 莞课 Guanke

面向东莞理工学院学生的非官方教务助手，支持 Android、iPhone 和 iPad。在学校统一认证页登录后，可以同步学期课表和调停课，离线查看课程，查询成绩、考试和学业进度。

[**官网与备用下载**](https://spark-official701.github.io/Guanke/) · [**下载最新版本**](https://github.com/spark-official701/Guanke/releases/latest) · [**Gitee 备用下载**](https://gitee.com/Liu1Jiahua2/guanke-updates-test/releases) · [安装与登录](#安装与登录) · [使用指南](#使用指南) · [更新日志](#更新日志) · [反馈问题](https://github.com/spark-official701/Guanke/issues)

![莞课在 iPhone 和 Android 上的周课表](docs/previews/cover.jpg)

## 安装与登录

| 平台 | 下载文件 | 安装要求 |
| --- | --- | --- |
| Android | `Guanke-版本号-android.apk` | Android 8.0 及以上。保持系统 WebView 更新，同签名可覆盖安装 |
| iPhone 和 iPad | `Guanke-版本号-ios-unsigned.ipa` | iOS 或 iPadOS 16 及以上。通用 ARM64 包，需自行签名后安装 |

1. 从[官网](https://spark-official701.github.io/Guanke/#install)、[GitHub Releases](https://github.com/spark-official701/Guanke/releases/latest) 或 [Gitee 发行版](https://gitee.com/Liu1Jiahua2/guanke-updates-test/releases) 下载对应的 APK 或 IPA。使用 iPhone 或 iPad 时，请保留 `.ipa` 后缀，用自己的有效证书和匹配的描述文件签名。升级时保持应用标识和签名身份一致。
2. 首次打开时选择「登录教务」，在学校统一认证页登录。请核对域名 `auth.dgut.edu.cn` 和 `jwx.dgut.edu.cn`。选择「先看示例」可离线体验课表。
3. 课表读完就会显示，调停课随后在后台核对。**后续更新由你手动发起**，点课表右上角「同步」即可。最近成功时间和核对状态在「我的 → 教务同步」中查看。

升级或更换设备前，建议从「我的」备份课表。下载不完整时请核对发布页标注的文件大小和 SHA-256。源码压缩包不包含可直接安装的应用。

## 使用指南

### 课表与日程

点周次跳转，左右滑动翻周，点日期查看当天安排。iPad 横屏可同时浏览周课表和当天安排。课表菜单提供「添加安排」「查空闲」「调停课」「课表图片」「课表样式」。

- **添加安排**　选「课程」后设置星期、节次和上课周次，其他类型按日期和时间填写。长按课表空白节次可预填时间。
- **课表样式**　选择紧凑、标准或舒展，或分别调整横纵间距、内边距、字号、对齐、配色以及教师、地点和时间的显示。

![iPad 横屏周课表和选中日期的课程、空闲节次及课量分布](docs/previews/tablet.jpg)

- **补课**　同步时读取调停课记录与课表备注。查看本学期教学日历时，应用也会识别明确的整日调课安排。补课显示在实际上课日，单独的调休上班标记不会改动课程。
- **查空闲**　按周查看课程和日程的占用情况。选择连续空闲时段，可直接查询教室或添加日程。
- **课程与考试提醒**　两类提醒可单独设置。首次添加未来的考试时可授权通知。应用按照本机保存的安排排程，手动同步后会更新变动的课次。省电、勿扰、通知权限和系统调度可能影响送达。
- **分享和备份**　课表图片可先放大预览，默认省略教师和个人备注。可另行导出日历或备份文件。系统日历里的已导出事件不会随教务变动自动修改。

![空闲时段、课表图片预览与考试提醒设置](docs/previews/features.jpg)

### 教务查询

| 功能 | 可查看的内容 |
| --- | --- |
| 课程成绩 | 总评、校方公布的分项得分与占比、学期筛选、绩点试算和个人成绩分析 |
| 考试与考勤 | 考试安排、随堂考试、等级考试成绩、考勤记录。时间明确的考试可加入日程 |
| 学业进度与对比 | 按培养方案查看课程要求、已修、修读中、未修学分和课程明细 |
| 学籍与毕业 | 学籍卡片、学籍异动、信息核对记录、毕业信息、毕业情况和已公布的毕业与学位结论 |
| 课堂与教学 | 空闲教室、课程课表、教学执行计划、授课安排、教学日历和选课结果 |

![课程分项成绩、分类修读进度和教学大纲适用范围](docs/previews/reminders.jpg)

在「课程成绩」中点课程查看明细，点「筛选试算」调整计入范围。「成绩分析」支持全部课程、必修、专业选修和两类合计。成绩为「优」「良」等等级时，按学校公布的绩点和学分加权，均分仅计算数字成绩。明确占比为零的分项会隐藏，有效占比下的零分仍显示。首次查询时可先看已读取的成绩。成绩分析使用完整结果，刷新时会保留上次查到的成绩。统计仅供参考，毕业资格和成绩以学校认定为准。

「学业对比」按院系、年级、专业逐级选择培养方案。「找教室」可按周次、星期和节次查询，有对应信息时可再按校区、楼栋或类型筛选。「我的 → 校园网站」汇集一网通办、图书馆、教务办事和校历等入口。

在课程详情或「教务 → 教学大纲」检索各学院公开资料，按学期、专业和班级核对适用范围。应用支持预览 PDF 和 Word 文档，部分附件需要访问学院原页。[公开资料索引](web/outline-data.js)只包含检索信息和来源，不含文档正文。

应用内查询为只读。教室占用查询不等同于预约。选退课、申请、评教和个人信息修改等操作由本人在[学校教务系统](https://jwx.dgut.edu.cn/framework/xsMainV.htmlx)办理。

## 数据与隐私

- 认证由学校完成。应用使用系统网站数据存储复用有效会话，不保存密码或验证码。学校要求重新认证时需本人登录。换号前请先断开教务同步，遇到同学期资料确认时，选择「这是另一个账号」会另存课表，原有安排保留在「我的学期」。
- 课表、调停课、偏好和日程保存在本机。成绩和已查看的分项最多在内存中暂存 60 分钟，空闲教室结果最多 90 秒，其他只读查询最多 15 分钟。退出学校登录会清除查询记录，已保存的课表仍可查看。
- 图片、日历和备份均为明文文件。分享或反馈前请移除个人信息，不要提交账号、凭据、成绩、证书或私钥。仓库截图使用演示数据。
- 应用更新使用 GitHub Releases，官网和仓库的公开清单提供备用查询路径，官网和 Gitee 发行页提供手动备用下载。可在「我的 → 应用更新」管理检查方式。安装包按版本、大小和摘要校验，Android 还会核对应用包名与签名。安装仍需用户确认。

## 构建与测试

[Android](android/app/src/main) 使用原生视图，[iOS](ios) 使用 SwiftUI 和 UIKit。[共享模块](web)负责课表规则、查询模型和导出，[学校页面适配](bridge)负责只读数据提取。学校登录窗口与本地数据处理环境相互隔离。

**Android**　使用 PowerShell 7、JDK 17、Android SDK Platform 36 和 Build Tools 36，设置 `JAVA_HOME` 与 `ANDROID_SDK_ROOT`，在项目根目录运行 `./build-android.ps1`。本地构建使用独立签名。

**iPhone 和 iPad**　在 Mac 上用 Xcode 26 或更高版本打开 [Guanke.xcodeproj](ios/Guanke.xcodeproj)。`bash ios/smoke.sh` 构建通用 IPA 并执行模拟器检查。可使用 `python3 -B tests/check_ipa.py 文件路径.ipa` 检查未签名包结构。仓库提供[手动构建工作流](.github/workflows/apple.yml)。

**测试**　需要 Node.js 22 或更新版本、JDK 17 和 Playwright Core 对应的 Chromium、WebKit。用例使用模拟页面与虚构记录，不需要学校账号。

```sh
node --test --test-concurrency=1 tests/verify.cjs tests/study.cjs tests/sync.cjs tests/planner.cjs tests/profile.cjs tests/outline.cjs tests/sports.cjs tests/reader.cjs tests/updates.cjs tests/embedded.cjs tests/academic-bridge.cjs tests/academic-ui.cjs tests/browser.cjs tests/queries.cjs tests/native.cjs tests/native-queries.cjs tests/academic-progress.cjs tests/arrangement.cjs tests/sync-live.cjs tests/grade-layout.cjs tests/query-filters.cjs tests/identity.cjs tests/native-read-channel.cjs tests/study-speed.cjs tests/bridge-observation.cjs
```

## 数据来源与致谢

- [2025–2026 学年校历](https://yjs.dgut.edu.cn/info/1027/12296.htm) · [2026–2027 学年校历](https://yjs.dgut.edu.cn/info/1027/22486.htm) · [作息时间](https://jwdy.dgut.edu.cn/zxsj/) · [教学大纲通知](https://jwb.dgut.edu.cn/info/1101/30541.htm) · [节假日数据](https://github.com/NateScarlet/holiday-cn)。节假日标记供参考，具体上课安排请以校方通知为准。
- Android 玻璃交互参考[教务助手](https://github.com/znjhahaha/zhengfang-apk)，折射效果改编自 [Kyant Backdrop](https://github.com/Kyant0/AndroidLiquidGlass/tree/2.0.2/backdrop)（[Apache 2.0](android/Kyant-LICENSE.txt)）。
- 图标采用 [Lucide](web/Lucide-LICENSE.txt)，表格解析使用 [SheetJS CE](web/SheetJS-LICENSE.txt)。

## 更新日志

### 3.2.3

- 课表同步完成后即可查看，调停课在后台核对。支持按学年和学期查看校历。
- 课程、考试与日程共用新增入口。改进手机和平板的课表翻页、日期切换和间距设置。
- 优化课程成绩分项和绩点统计，成绩分批显示，减少重复加载。
- 改进学业进度展示，修复学业对比选项联动，查询空闲教室时可快速切回近期查看过的周次。
- 优化安卓导航栏的实时模糊和切换动画，新增校园网站入口、更新备用线路与换号提示。

<details>
<summary>3.2.2</summary>

- 新增学籍与毕业查询、学业对比及个人成绩分析。
- 支持补课安排、考试提醒、空闲时段查询和课表图片预览。
- 改进 Android 玻璃动效、教学大纲检索、文档预览和成绩明细。
- 修复部分设备启动异常、切周后课表不显示及 iPad 翻页卡顿。

</details>

<details>
<summary>3.2.1</summary>

- 新增上课提醒、校历与节假日标记。
- 改进登录回跳和应用更新检查，提升安装包兼容性。

</details>

<details>
<summary>3.2.0</summary>

- 新增课表样式设置、日程分类和教学大纲检索。
- 改进文档预览与深浅色适配。

</details>

<details>
<summary>3.1.1</summary>

- 优化平板横屏布局、成绩查询和应用更新。
- 扩充教学计划、选课结果与考试查询。

</details>

<details>
<summary>3.0.0</summary>

- 推出原生课表与日程界面，支持手动同步课表和调停课。
- 新增课程分项成绩查询。

</details>

<details>
<summary>2.2.0</summary>

- 新增成绩、考试、考勤、学业进度和教室占用查询。
- 改进学校登录与版本检查。

</details>
