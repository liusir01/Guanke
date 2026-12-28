# 莞课 Guanke

莞课是面向东莞理工学院学生的非官方教务助手，支持 Android、iPhone 和 iPad。打开首页就能看到下一节课的时间、地点和倒计时，也能查考试、看学分进度和平均学分绩点。课表保存在本机，离线也能查看。

[**官网与安装指南**](https://spark-official701.github.io/Guanke/) · [**GitHub 下载**](https://github.com/spark-official701/Guanke/releases/latest) · [**Gitee 下载**](https://gitee.com/Liu1Jiahua2/guanke-updates-test/releases) · [安装与登录](#安装与登录) · [使用指南](#使用指南) · [开源许可](#开源许可) · [更新日志](#更新日志) · [反馈问题](https://github.com/spark-official701/Guanke/issues)

![莞课的 iPhone 和 Android 首页，截图采用示例数据](docs/previews/cover.jpg)

## 安装与登录

| 平台 | 下载文件 | 安装要求 |
| --- | --- | --- |
| Android | `Guanke-版本号-android.apk` | Android 8.0 及以上。保持系统 WebView 更新，同签名可覆盖安装 |
| iPhone 和 iPad | `Guanke-版本号-ios-unsigned.ipa` | iOS 或 iPadOS 16 及以上。通用 ARM64 包，需自行签名后安装 |

1. 从[官网](https://spark-official701.github.io/Guanke/#install)、[GitHub Releases](https://github.com/spark-official701/Guanke/releases/latest) 或 [Gitee 发行版](https://gitee.com/Liu1Jiahua2/guanke-updates-test/releases) 下载对应的 APK 或 IPA。使用 iPhone 或 iPad 时，请保留 `.ipa` 后缀，用自己的有效证书和匹配的描述文件签名。升级时保持应用标识和签名身份一致。
2. 首次打开时，点首页「登录教务」，在学校统一认证页完成登录。认证域名为 `auth.dgut.edu.cn`，教务系统域名为 `jwx.dgut.edu.cn`。
3. 课表读完即可查看，调停课随后在后台核对。之后点首页上方的同步状态，或在课表右上角点「同步」，手动更新学校课表。

升级或更换设备前，建议从「我的」备份课表。下载不完整时请核对发布页标注的文件大小和 SHA-256。源码压缩包不包含可直接安装的应用。

## 使用指南

### 今天的课

点首页顶部的通知，可以按「学校」或「教务」筛选公开消息。列表会在后台更新，网络不畅时仍可查看最近缓存的标题。通知正文按需读取，附件与完整内容以官网为准。

首页显示日期、教学周和同步状态。上课前显示距上课的时间，上课后切换为下课倒计时。当天没有课或已经下课时，若本学期还有排课，首页会标明下一次上课的日期。

| 首页入口 | 可以查看 |
| --- | --- |
| 课程卡和时间轴 | 课程详情、任课教师、上课时间和地点。点「单次调整」可以记录临时变动 |
| 今日课程 | 当天的日课表。点「完整课表」回到本周 |
| 最近考试 | 加入日程的考试或查询到的考试安排 |
| 已修学分 | 学业进度和毕业要求 |
| 当前绩点 | 课程成绩及计算明细 |

首次进入首页会先显示本机课表。当前学期已连接教务系统时，莞课在页面空闲时读取考试、学业进度和成绩。学分使用学校给出的合计，绩点根据完整成绩计算。缺少数据时显示「—」，点相应入口可以查询。

### 课表与安排

点周次跳转，左右滑动翻周。点顶部的视图图标即可在周课表和日课表间切换。iPad 横屏可同时查看整周和当天安排。课表菜单提供「添加安排」「查空闲」「调停课」「分享课表」「课表样式」。

- **添加与编辑**　点首页「添加安排」，或在课表中长按空白节次预填时间。首页「全部安排」保留课程、考试、作业和活动四类筛选，点记录旁的编辑图标即可修改或删除。
- **课表样式**　选择紧凑、标准或舒展，或分别调整横纵间距、内边距、字号、对齐、配色以及教师、地点和时间的显示。

![iPad 横屏周课表和选中日期的课程、空闲节次及课量分布](docs/previews/tablet.jpg)

- **补课**　同步时读取调停课记录与课表备注。查看本学期教学日历时，应用也会识别明确的整日调课安排。补课显示在实际上课日，单独的调休上班标记不会改动课程。仅在班级群通知的临时变动，需要在课程详情中手动调整。
- **查空闲**　按周查看课程和日程的占用情况。选择连续空闲时段，可直接查询教室或添加日程。
- **课程与考试提醒**　两类提醒可单独设置。首次添加未来的考试时可授权通知。应用按照本机保存的安排排程，手动同步后会更新变动的课次。省电、勿扰、通知权限和系统调度可能影响送达。
- **分享和备份**　「分享课表」先显示图片预览，默认省略教师和个人备注。日历导出和本机备份放在「我的」中。已经导出的日历事件不会随课表自动修改。

![查空闲、分享课表预览与考试提醒](docs/previews/features.jpg)

### 桌面小组件

![安卓桌面小组件的浅色与深色外观](docs/previews/widgets.jpg)

- **Android**　在「我的 → 桌面小组件」点「添加到桌面」，按系统提示确认。桌面不支持此入口时，长按空白处，在小组件列表查找「莞课 · 下一项」。空间充足时会显示未来七天，有安排的日期下方带圆点。
- **iPhone 与 iPad**　打开一次应用，在「我的 → 桌面小组件」查看共享状态。长按主屏幕空白处，选择「编辑 → 添加小组件」，搜索「莞课」，选好尺寸后添加。
- **苹果签名**　保留并分别签名主应用和小组件扩展，二者的描述文件需允许同一个 App Group。项目默认使用 `group.app.guanke.campus`。若更换应用标识，请相应调整共享组。没有共享权限时，组件显示学校常规作息，个人课表仍可在应用内查看。

### 教务查询

教务首页提供「课程成绩」「等级考试」「教学大纲」「学业进度」四个快捷入口。找教室、考试安排和考勤放在常用查询中，课表工具、选课与申请、学籍与毕业等服务按用途分组。

| 功能 | 可查看的内容 |
| --- | --- |
| 课程成绩 | 总评、分项得分与占比、平均学分绩点、百分制均分、学期和课程类别统计 |
| 考试与考勤 | 考试安排、随堂考试、等级考试成绩、考勤记录。时间明确的考试可加入日程 |
| 学业进度与对比 | 按培养方案查看课程要求、已修、修读中、未修学分和课程明细 |
| 学籍与毕业 | 学籍卡片、学籍异动、信息核对记录、毕业信息、毕业情况和已公布的毕业与学位结论 |
| 课堂与教学 | 空闲教室、课程课表、教学执行计划、授课安排、教学日历和选课结果 |

![分项得分、平均学分绩点和大纲适用班级](docs/previews/reminders.jpg)

在「课程成绩」中点开课程可看分项，明确占比为零的分项自动隐藏，有效占比下的零分正常显示。首次查询会分批展示已读取的成绩。点「筛选试算」可选择统计范围，点「成绩分析」查看计算明细。

- **平均学分绩点**　各门课的学分乘以教务公布的绩点，合计后除以计入的总学分。零绩点也计入。「优」「良」等等级成绩有对应绩点时参与计算，均分只使用百分制成绩。
- **学期与类别**　按开课学期和教务标明的课程类别分别统计。专业选修、公共选修、限选和任选等沿用学校提供的分类。多次修读的课程请核对有效记录。试算仅供参考，正式结果以学校成绩单为准。

「学业对比」按院系、年级、专业逐级选择培养方案。「找教室」可按周次、星期和节次查询，有对应信息时可再按校区、楼栋或类型筛选。「我的 → 校园网站」汇集一网通办、图书馆、教务办事和校历等入口。

在课程详情或「教务 → 教学大纲」检索学院公开资料，按学期、专业和班级核对适用范围。可在应用内预览 PDF 和 Word 文档，滑动翻阅 PDF。部分附件需前往学院网站查看。[公开资料索引](web/outline-data.js)仅收录检索信息和来源。

应用内查询为只读。教室占用查询不等同于预约。选退课、申请、评教和个人信息修改等操作由本人在[学校教务系统](https://jwx.dgut.edu.cn/framework/xsMainV.htmlx)办理。

## 数据与隐私

- 认证由学校完成。应用使用系统网站数据存储复用有效会话，不保存密码或验证码。学校要求重新认证时需本人登录。换号前请先断开教务同步，遇到同学期资料确认时，选择「这是另一个账号」会另存课表，原有安排保留在「我的学期」。
- 课表、调停课、偏好和日程保存在本机。成绩和已查看的分项最多在内存中暂存 60 分钟，空闲教室结果最多 90 秒，其他只读查询最多 15 分钟。退出学校登录会清除查询记录，已保存的课表仍可查看。
- 图片、日历和备份均为明文文件。分享或反馈前请移除个人信息，不要提交账号、凭据、成绩、证书或私钥。仓库截图使用演示数据。
- 小组件使用本机保存的日期、时间、课程或日程名称与地点。添加前请确认这些内容适合在桌面显示。
- 应用每次冷启动自动检查一次新版本，优先访问 Gitee，连接失败时尝试 GitHub 和官网。发现新版会显示更新日志，也可在「我的 → 应用更新」手动检查。点下载后，莞课会在应用内下载并校验安装包。Android 还会核对包名和签名，校验通过后打开系统安装确认页。iPhone 和 iPad 通过分享菜单保存或打开未签名 IPA，需自行签名后安装。

## 构建与测试

[Android](android/app/src/main) 使用原生视图，[iOS](ios) 使用 SwiftUI 和 UIKit。[共享模块](web)负责课表规则、查询模型和导出，[学校页面适配](bridge)负责只读数据提取。学校登录窗口与本地数据处理环境相互隔离。

**Android**　使用 PowerShell 7、JDK 17、Android SDK Platform 36 和 Build Tools 36，设置 `JAVA_HOME` 与 `ANDROID_SDK_ROOT`，在项目根目录运行 `./build-android.ps1`。本地构建使用独立签名。

**iPhone 和 iPad**　在 Mac 上用 Xcode 26 或更高版本打开 [Guanke.xcodeproj](ios/Guanke.xcodeproj)。`bash ios/smoke.sh` 构建通用 IPA 并执行模拟器检查。可使用 `python3 -B tests/check_ipa.py 文件路径.ipa` 检查未签名包结构。仓库提供[手动构建工作流](.github/workflows/apple.yml)。

**测试**　需要 Node.js 22 或更新版本、JDK 17 和 Playwright Core 对应的 Chromium、WebKit。用例使用模拟页面与虚构记录，不需要学校账号。

```sh
node --test --test-concurrency=1 tests/academic-bridge.cjs tests/academic-progress.cjs tests/academic-ui.cjs tests/android-ux.cjs tests/apple-ux.cjs tests/arrangement.cjs tests/bridge-observation.cjs tests/browser.cjs tests/dashboard.cjs tests/dashboard-ui.cjs tests/dashboard-cache.cjs tests/embedded.cjs tests/grade-analysis.cjs tests/grade-layout.cjs tests/identity.cjs tests/native.cjs tests/native-queries.cjs tests/native-read-channel.cjs tests/notice-parser.cjs tests/notices.cjs tests/outline.cjs tests/planner.cjs tests/profile.cjs tests/queries.cjs tests/query-filters.cjs tests/query-latency.cjs tests/reader.cjs tests/site-previews.cjs tests/sports.cjs tests/study.cjs tests/study-speed.cjs tests/sync.cjs tests/sync-live.cjs tests/updates.cjs tests/verify.cjs tests/widget-timeline.cjs
```

## 数据来源与致谢

- [2025–2026 学年校历](https://yjs.dgut.edu.cn/info/1027/12296.htm) · [2026–2027 学年校历](https://yjs.dgut.edu.cn/info/1027/22486.htm) · [作息时间](https://jwdy.dgut.edu.cn/zxsj/) · [教学大纲通知](https://jwb.dgut.edu.cn/info/1101/30541.htm) · [学籍管理规定](https://jwb.dgut.edu.cn/info/1211/33201.htm) · [节假日数据](https://github.com/NateScarlet/holiday-cn)。节假日标记供参考，具体上课安排请以校方通知为准。
- Android 玻璃交互参考[教务助手](https://github.com/znjhahaha/zhengfang-apk)，在 Android 原生视图中移植了 [Kyant Backdrop 2.0.2](https://github.com/Kyant0/AndroidLiquidGlass/tree/2.0.2/backdrop) 的折射和高光效果（[Apache 2.0](android/Kyant-LICENSE.txt)）。
- 图标采用 [Lucide](web/Lucide-LICENSE.txt)，表格解析使用 [SheetJS CE](web/SheetJS-LICENSE.txt)。

- 首页的公开信息来自[学校公告](https://www.dgut.edu.cn/index/tzgg.htm)和[教务部通知](https://jwb.dgut.edu.cn/tzgg/jwtz.htm)。标题与日期保存在本机，正文摘录按需加载。

## 开源许可

莞课的原创代码采用 [Apache License 2.0](LICENSE)，版权及第三方组件说明见 [NOTICE](NOTICE)。允许按许可使用、修改及商业分发。再分发时请附上许可证，保留适用的版权与署名声明，并在修改过的文件中标明改动。

| 组件 | 用途 | 许可与说明 |
| --- | --- | --- |
| [Kyant Backdrop](https://github.com/Kyant0/AndroidLiquidGlass/tree/2.0.2/backdrop) | 安卓玻璃折射与高光，适配原生 View | [Apache-2.0](android/Kyant-LICENSE.txt) |
| [SheetJS CE](https://sheetjs.com/) | 本地表格解析 | [Apache-2.0](web/SheetJS-LICENSE.txt) |
| [Lucide](https://lucide.dev/) 和部分源自 Feather 的图标 | 页面图标 | [ISC 与 MIT](web/Lucide-LICENSE.txt) |

学校名称、标志、公告、教学大纲及第三方资料的权利归相应权利人所有。莞课是独立开发的非官方项目。开源许可不授予学校系统访问权限，也不涵盖用户个人数据。

### 参与开发

欢迎通过 [Issues](https://github.com/spark-official701/Guanke/issues) 提交建议或复现步骤。请标明系统、设备类型、应用版本及预期结果，截图先遮盖个人信息。提交代码前，请运行相关测试并说明受影响的平台。涉及账号安全的问题请勿附上 Cookie、令牌或真实教务数据。

## 更新日志

### 3.2.4

- 新增个人首页，显示下一节课、上下课倒计时和今日课程时间轴，平板横屏采用双栏布局。
- 首页同步学校和教务部的公开通知，支持按来源筛选和查看正文摘录。
- 日程并入首页，在「全部安排」中查看和编辑课程、考试、作业与活动。
- 首页可查看近期考试、已修学分和平均学分绩点。成绩分析支持按学期、课程类别查看计算明细。
- 支持桌面小组件。Android 可在应用内发起添加，iPhone 和 iPad 提供三种尺寸。
- 优化课表切换和分享预览，修复部分苹果设备无法编辑日程的问题。教学大纲支持滑动翻阅 PDF。
- 优化教务查询与安卓玻璃动效。启动时优先通过 Gitee 检查更新，发现新版时展示更新内容。

<details>
<summary>3.2.3</summary>

- 课表同步完成后即可查看，调停课在后台核对。支持按学年和学期查看校历。
- 课程、考试与日程共用新增入口。改进手机和平板的课表翻页、日期切换和间距设置。
- 优化课程成绩分项和绩点统计，成绩分批显示，减少重复加载。
- 改进学业进度展示，修复学业对比选项联动，查询空闲教室时可快速切回近期查看过的周次。
- 优化安卓导航栏的实时模糊和切换动画，新增校园网站入口、更新备用线路与换号提示。

</details>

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
