# 莞课 Guanke

莞课是面向东莞理工学院学生的非官方教务助手，支持 Android、iPhone 和 iPad。首页显示下一节课和今天的安排，课表支持离线查看和单次调整。你可以在教务里查成绩、试算绩点、对照培养方案，在「我的」回顾整个学期。

[**官网与安装指南**](https://spark-official701.github.io/Guanke/) · [**GitHub 下载**](https://github.com/spark-official701/Guanke/releases/latest) · [**Gitee 下载**](https://gitee.com/Liu1Jiahua2/guanke-updates-test/releases) · [安装与登录](#安装与登录) · [使用指南](#使用指南) · [开源许可](#开源许可) · [更新日志](#更新日志) · [反馈问题](https://github.com/spark-official701/Guanke/issues)

![莞课的 iPhone 和 Android 首页，截图采用示例数据](docs/previews/cover.jpg)

## 安装与登录

| 平台 | 下载文件 | 安装要求 |
| --- | --- | --- |
| Android | `Guanke-版本号-android.apk` | Android 8.0 及以上。保持系统 WebView 更新，同签名可覆盖安装 |
| iPhone 和 iPad | `Guanke-版本号-ios-unsigned.ipa` | iOS 或 iPadOS 16 及以上。通用 ARM64 包，需自行签名后安装 |

已安装 3.2.5 安卓试用版的用户可直接下载正式版（构建 29）覆盖安装。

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

首次进入首页会先显示本机课表。当前学期已连接教务系统时，莞课在页面空闲时读取考试、学业进度和成绩。已修学分按已出分且通过的课程统计，毕业要求来自对应的培养方案。查询还没完成或没有可用记录时，缺失项以「—」显示。

### 课表与安排

点课表左上角的「第几周」可查看每周课量、跳转指定周或回到本周。左右滑动可以翻周。点顶部的视图图标即可在周课表和日课表间切换。iPad 横屏可同时查看整周和当天安排。课表菜单提供「添加安排」「查空闲」「调停课」「分享课表」「课表样式」。

- **添加与编辑**　点首页「添加安排」，或在课表中长按空白节次预填时间。首页「全部安排」保留课程、考试、作业和活动四类筛选，点记录旁的编辑图标即可修改或删除。
- **排版与内容**　从「课表样式」预览当前课程。可调行高、横纵间距、内边距和文字位置，分开设置课名和副文字号，选用全名或简称，按需要显示教师、教室、上课或起止时间。
- **配色与壁纸**　[查看安卓滑动实录](https://spark-official701.github.io/Guanke/previews/scroll.mp4)　可分别调整八个色位，切换圆角、分隔线和已结束课程的显示。点「课表样式 → 壁纸」直接进入全屏编辑，选择内置的「湖畔」、渐变或本机照片。拖动滑杆即可预览遮罩和课程卡片的透明度。收起调节面板可查看整周，点「应用」保存。点「恢复默认」可重置样式，删除照片请在「壁纸」里点「移除」并应用。

![iPad 横屏周课表和选中日期的课程、空闲节次及课量分布](docs/previews/tablet.jpg)

- **补课**　同步时读取调停课记录与课表备注。查看本学期教学日历时，应用也会识别明确的整日调课安排。补课显示在实际上课日，单独的调休上班标记不会改动课程。仅在班级群通知的临时变动，需要在课程详情中手动调整。
- **查空闲**　按周查看课程和日程的占用情况。选择连续空闲时段，可直接查询教室或添加日程。
- **课程与考试提醒**　两类提醒可单独设置。首次添加未来的考试时可授权通知。应用按照本机保存的安排排程，手动同步后会更新变动的课次。省电、勿扰、通知权限和系统调度可能影响送达。
- **分享和备份**　「分享课表」先显示图片预览，默认省略教师和个人备注。日历导出和本机备份放在「我的」中。已经导出的日历事件不会随课表自动修改。

![查空闲、分享课表预览与考试提醒](docs/previews/features.jpg)

### 桌面小组件

![安卓桌面小组件的浅色与深色外观](docs/previews/widgets.jpg)

- **Android**　在「我的 → 桌面小组件」点「添加到桌面」，按系统提示确认。桌面不支持此入口时，长按空白处，在小组件列表查找「莞课 · 下一项」。课表或提醒变化时，组件会随之刷新。打开组件右上角的刷新按钮也可手动更新。系统省电策略可能延迟课次交替时的刷新。
- **iPhone 与 iPad**　打开一次应用，在「我的 → 桌面小组件」查看共享状态。长按主屏幕空白处，选择「编辑 → 添加小组件」，搜索「莞课」，选好尺寸后添加。
- **苹果签名**　保留并分别签名主应用和小组件扩展，二者的描述文件需允许同一个 App Group。项目默认使用 `group.app.guanke.campus`。若更换应用标识，请相应调整共享组。没有共享权限时，组件显示学校常规作息，个人课表仍可在应用内查看。

### 教务与学业规划

「教务」会在有数据时显示平均学分绩点、加权均分、学分进度和近期事项。点「学业规划」可以查看学期趋势、试算绩点、核对学分缺口及未通过记录。毕业预检仅供参考，以学校正式审核结果为准。学校未提供的排名、考核方式和报名结果不会自行推算。

教务首页提供「课程成绩」「等级考试」「教学大纲」「学业进度」四个快捷入口。找教室、考试安排和考勤放在常用查询中，课表工具、选课与申请、学籍与毕业等服务按用途分组。

| 功能 | 可查看的内容 |
| --- | --- |
| 课程成绩 | 总评、分项得分与占比、平均学分绩点、百分制均分、学期和课程类别统计 |
| 考试与考勤 | 考试安排、随堂考试、等级考试成绩、考勤记录。时间明确的考试可加入日程 |
| 学业进度与对比 | 按培养方案查看课程要求、已修、修读中、未修学分和课程明细 |
| 学籍与毕业 | 学籍卡片、学籍异动、信息核对记录、毕业信息、毕业情况和已公布的毕业与学位结论 |
| 课堂与教学 | 空闲教室、课程课表、教学执行计划、授课安排、教学日历和选课结果 |

![分项得分、平均学分绩点和大纲适用班级](docs/previews/reminders.jpg)

「课程成绩」按类别显示彩色标签，必修用蓝色、专业选修用紫色、公共和通识选修用青绿色、限选用橙色。课程同名时可按学期或考试性质区分。点开一门课查看分项，权重明确为零的分项会隐藏，有效占比下的零分仍显示。首次查询会分批展示已读取的成绩。点「筛选试算」可选择统计范围，点「成绩分析」查看计算明细。

- **平均学分绩点**　各门课的学分乘以教务公布的绩点，合计后除以计入的总学分。有学分且纳入绩点计算的课程会保留有效零绩点。「优」「良」等等级成绩有对应绩点时参与计算。加权均分与算术均分只使用可用的百分制成绩。已撤销、未发布和仍在修读的占位记录不参与统计。
- **学期与类别**　按开课学期和教务标明的课程类别分别统计。专业选修、公共选修、限选和任选等沿用学校提供的分类。多次修读的课程请核对有效记录。试算仅供参考，正式结果以学校成绩单为准。

「学业对比」按院系、年级、专业逐级选择培养方案。「找教室」可按周次、星期和节次查询，有对应信息时可再按校区、楼栋或类型筛选。「我的 → 校园网站」汇集一网通办、图书馆、教务办事和校历等入口。

在课程详情或「教务 → 教学大纲」检索学院公开资料，按学期、专业和班级核对适用范围。可在应用内预览 PDF 和 Word 文档，滑动翻阅 PDF。部分附件需前往学院网站查看。[公开资料索引](web/outline-data.js)仅收录检索信息和来源。

应用内查询为只读。教室占用查询不等同于预约。选退课、申请、评教和个人信息修改等操作由本人在[学校教务系统](https://jwx.dgut.edu.cn/framework/xsMainV.htmlx)办理。

### 个人中心与学期报告

在「我的」查看教务账号与课表的同步状态、学期进度和计划课次。点头像可以选图案和配色，也可在本机补充个人资料。教务账号管理支持重新认证、切换账号和退出登录。

从首页的设置图标或「我的 → 全局设置」进入同一页。可以选择跟随系统、浅色或深色，指定启动页，设置首页通知和动效。首次使用时先显示登录引导。Android 的「底栏沉浸」覆盖四个主页面和壁纸预览，按需开启。从屏幕边缘滑入可临时唤出系统栏，进入学校认证时自动恢复。

点「检查更新」查看可用版本。最近三个版本的更新日志、使用帮助、反馈、隐私政策和开源项目都在「关于莞课」。

「学期报告」按本机课表和已保存的调课记录生成。切换到有数据的历史学期，可以查看每周课量、早八、时段分布和不同学期的课次对比。已过去的课次只按计划结束时间计算，不能代表实际出勤。分享匿名长图时会隐藏个人资料、课程名称和上课地点。

<img src="docs/previews/report.png" width="300" alt="学期报告的课量分布与时段统计">

## 数据与隐私

- 认证由学校完成。应用使用系统网站数据存储复用有效会话，不保存密码或验证码。学校要求重新认证时需本人登录。切换账号或退出时，会清除查询记录和手动填写的个人资料，已保存的课表和日程仍留在本机。备份课表不包含个人中心资料。
- 课表、调停课、偏好和日程保存在本机。进入「教务」后，已关联的当前学期会在空闲时预读首批成绩。成绩查全后才会用于汇总。成绩和已查看的分项在内存中最多缓存 60 分钟，其他只读查询最多缓存 15 分钟。找教室时，同一周的查询结果可在 90 秒内复用。退出学校登录会清除查询记录，已保存的课表仍可查看。
- 课表壁纸仅在本机处理。应用保存一份缩小后的图片，分享课表、桌面小组件和课表备份均不含这张照片。
- 图片、日历和备份均为明文文件。分享或反馈前请移除个人信息，不要提交账号、凭据、成绩、证书或私钥。仓库截图使用演示数据。
- 小组件使用本机保存的日期、时间、课程或日程名称与地点。添加前请确认这些内容适合在桌面显示。
- 应用每次冷启动自动检查一次新版本，优先访问 Gitee，连接失败时尝试 GitHub 和官网。发现新版会显示更新日志，也可在「我的 → 检查更新」手动检查。点下载后，莞课会在应用内下载并校验安装包。Android 还会核对包名和签名，校验通过后打开系统安装确认页。iPhone 和 iPad 通过分享菜单保存或打开未签名 IPA，需自行签名后安装。

## 构建与测试

[Android](android/app/src/main) 使用原生视图，[iOS](ios) 使用 SwiftUI 和 UIKit。[共享模块](web)负责课表规则、查询模型和导出，[学校页面适配](bridge)负责只读数据提取。学校登录窗口与本地数据处理环境相互隔离。

**Android**　使用 PowerShell 7、JDK 17、Android SDK Platform 36 和 Build Tools 36，设置 `JAVA_HOME` 与 `ANDROID_SDK_ROOT`，在项目根目录运行 `./build-android.ps1`。本地构建使用独立签名。

**iPhone 和 iPad**　在 Mac 上用 Xcode 26 或更高版本打开 [Guanke.xcodeproj](ios/Guanke.xcodeproj)。`bash ios/smoke.sh` 构建未签名通用 IPA。需要同时在模拟器上验证时，运行 `bash ios/smoke.sh --verify`。可使用 `python3 -B tests/check_ipa.py 文件路径.ipa` 检查未签名包结构。仓库提供[手动构建工作流](.github/workflows/apple.yml)。模拟器随所选 Mac 使用 arm64 或 x86_64，供安装的 IPA 始终使用 ARM64。

**测试**　需要 Node.js 22 或更新版本、JDK 17 和 Playwright Core 对应的 Chromium、WebKit。用例使用模拟页面与虚构记录，不需要学校账号。

```sh
node --test --test-concurrency=1 tests/academic-bridge.cjs tests/academic-layout.cjs tests/academic-progress.cjs tests/academic-ui.cjs tests/academics.cjs tests/academics-ui.cjs tests/android-ux.cjs tests/apple-ux.cjs tests/arrangement.cjs tests/bridge-observation.cjs tests/browser.cjs tests/centers.cjs tests/dashboard.cjs tests/dashboard-cache.cjs tests/dashboard-ui.cjs tests/embedded.cjs tests/glass-android.cjs tests/grade-analysis.cjs tests/grade-android.cjs tests/grade-layout.cjs tests/identity.cjs tests/native.cjs tests/native-queries.cjs tests/native-read-channel.cjs tests/notice-parser.cjs tests/notices.cjs tests/outline.cjs tests/planner.cjs tests/profile.cjs tests/profile-layout.cjs tests/queries.cjs tests/query-filters.cjs tests/query-latency.cjs tests/query-pages.cjs tests/reader.cjs tests/semester.cjs tests/site-previews.cjs tests/sports.cjs tests/study.cjs tests/study-speed.cjs tests/sync.cjs tests/sync-live.cjs tests/timetable-android.cjs tests/updates.cjs tests/verify.cjs tests/widget-timeline.cjs
```

## 数据来源与致谢

- [2025–2026 学年校历](https://yjs.dgut.edu.cn/info/1027/12296.htm) · [2026–2027 学年校历](https://yjs.dgut.edu.cn/info/1027/22486.htm) · [作息时间](https://jwdy.dgut.edu.cn/zxsj/) · [教学大纲通知](https://jwb.dgut.edu.cn/info/1101/30541.htm) · [学籍管理规定](https://jwb.dgut.edu.cn/info/1211/33201.htm) · [节假日数据](https://github.com/NateScarlet/holiday-cn)。节假日标记供参考，具体上课安排请以校方通知为准。
- Android 的圆角、控件层级与按压动效参考 [Mochi Compose 设计说明](https://github.com/feice11/mochi-compose/blob/main/README.zh-CN.md)，使用原生 View 实现。
- Android 玻璃交互参考[教务助手](https://github.com/znjhahaha/zhengfang-apk)，在 Android 原生视图中移植了 [Kyant Backdrop](https://github.com/Kyant0/AndroidLiquidGlass/tree/2.0.0/backdrop) 的折射、高光和弹簧动效（[Apache 2.0](android/Kyant-LICENSE.txt)）。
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

### 3.2.5

- 新增整屏壁纸预览和课程配色，点周次即可选周。
- 优化安卓底栏实时模糊、平板布局和面板高度，返回时保留上一级页面。
- 精简个人中心，新增全局设置和学期报告。
- 成绩支持预加载和分类色标，新增绩点试算、学期趋势及学分缺口分析。
- 改进桌面小组件和应用更新。

<details>
<summary>3.2.4</summary>

- 首页整合日程、课程倒计时、近期考试和校园通知。
- 新增桌面小组件、课表分享预览和教学大纲 PDF 滑动阅读。
- 优化成绩分析，支持在应用内查看新版内容。

</details>

<details>
<summary>3.2.3</summary>

- 课表先显示，调停课在后台核对。
- 统一课程、考试与日程的添加入口，支持按学期查看校历。
- 改进成绩分项、学业对比与空闲教室查询。

</details>
