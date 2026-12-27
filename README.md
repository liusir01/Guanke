# 莞课 Guanke

面向东莞理工学院学生的非官方教务助手，支持 Android、iPhone 和 iPad。在学校统一认证页登录后，可以同步学期课表和调停课，离线查看课程，查询成绩、考试和学业进度。

[**下载最新版本**](https://github.com/spark-official701/Guanke/releases/latest) · [安装与登录](#安装与登录) · [使用指南](#使用指南) · [更新日志](#更新日志) · [反馈问题](https://github.com/spark-official701/Guanke/issues)

![莞课在 iPhone 和 Android 上的周课表](docs/previews/cover.jpg)

## 安装与登录

| 平台 | 下载文件 | 安装要求 |
| --- | --- | --- |
| Android | `Guanke-版本号-android.apk` | Android 8.0 及以上。保持系统 WebView 更新，同签名可覆盖安装 |
| iPhone 和 iPad | `Guanke-版本号-ios-unsigned.ipa` | iOS 或 iPadOS 16 及以上。通用 ARM64 包，需自行签名后安装 |

1. 从 [Releases](https://github.com/spark-official701/Guanke/releases/latest) 下载对应的 APK 或 IPA。使用 iPhone 或 iPad 时，请保留 `.ipa` 后缀，用自己的有效证书和匹配的描述文件签名。升级时保持应用标识和签名身份一致。
2. 打开课表，点「登录教务」或右上角的「同步」，在学校统一认证页完成登录。请核对域名 `auth.dgut.edu.cn` 和 `jwx.dgut.edu.cn`。
3. 同步完成后核对学期、教学周和课程。**课表保存在本机，调停课需要手动同步。** 可在「我的 → 教务同步」查看上一次成功时间。

升级或更换设备前，建议从「我的」备份课表。下载不完整时请核对发布页标注的文件大小和 SHA-256。源码压缩包不包含可直接安装的应用。

## 使用指南

### 课表与日程

点周次跳转，左右滑动翻周，点日期查看当天安排。课程详情列出起止时间、教室、教师和上课周次。课表样式支持配色、间距、对齐、字号及显示内容设置。iPad 横屏可同时浏览周课表和当天安排。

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
| 学业进度与对比 | 按培养方案查看课程要求、已修、正修、未修学分和课程明细 |
| 学籍与毕业 | 学籍卡片、学籍异动、信息核对记录、毕业信息、毕业情况和已公布的毕业与学位结论 |
| 课堂与教学 | 空闲教室、课程课表、教学执行计划、授课安排、教学日历和选课结果 |

![课程分项成绩、培养方案学分对比和教学大纲适用范围](docs/previews/reminders.jpg)

在「课程成绩」点课程查看明细，点「筛选试算」调整计入范围。「成绩分析」按已查询的必修和专业选修课程统计。加权绩点以有效学分为权重，加权均分只计数字成绩。试算结果、学分统计与毕业资格以学校认定为准。

在课程详情或「教务 → 教学大纲」检索各学院公开资料，按学期、专业和班级核对适用范围。应用支持预览 PDF 和 Word 文档，部分附件需要访问学院原页。[公开资料索引](web/outline-data.js)只包含检索信息和来源，不含文档正文。

应用内查询为只读。教室占用查询不等同于预约。选退课、申请、评教和个人信息修改等操作由本人在[学校教务系统](https://jwx.dgut.edu.cn/framework/xsMainV.htmlx)办理。

## 数据与隐私

- 认证由学校完成。应用使用系统网站数据存储复用有效会话，不保存密码或验证码。学校要求重新认证时需本人登录。
- 课表、调停课、偏好和日程保存在本机。成绩和已查看的分项最多在内存中暂存 60 分钟，其他只读查询最多 15 分钟。退出学校登录会清除查询记录，已保存的课表仍可查看。
- 图片、日历和备份均为明文文件。分享或反馈前请移除个人信息，不要提交账号、凭据、成绩、证书或私钥。仓库截图使用演示数据。
- 应用更新通过 GitHub Releases 查询，和教务同步相互独立。可在「我的 → 应用更新」管理检查方式。下载后核对文件摘要，安装由用户确认。

## 构建与测试

[Android](android/app/src/main) 使用原生视图，[iOS](ios) 使用 SwiftUI 和 UIKit。[共享模块](web)负责课表规则、查询模型和导出，[学校页面适配](bridge)负责只读数据提取。学校登录窗口与本地数据处理环境相互隔离。

**Android**　使用 PowerShell 7、JDK 17、Android SDK Platform 36 和 Build Tools 36，设置 `JAVA_HOME` 与 `ANDROID_SDK_ROOT`，在项目根目录运行 `./build-android.ps1`。本地构建使用独立签名。

**iPhone 和 iPad**　在 Mac 上用 Xcode 26 或更高版本打开 [Guanke.xcodeproj](ios/Guanke.xcodeproj)。`bash ios/smoke.sh` 构建通用 IPA 并执行模拟器检查。可使用 `python3 -B tests/check_ipa.py 文件路径.ipa` 检查未签名包结构。仓库提供[手动构建工作流](.github/workflows/apple.yml)。

**测试**　需要 Node.js 22 或更新版本、JDK 17 和 Playwright Core 对应的 Chromium、WebKit。用例使用模拟页面与虚构记录，不需要学校账号。

```sh
node --test --test-concurrency=1 tests/verify.cjs tests/study.cjs tests/sync.cjs tests/planner.cjs tests/profile.cjs tests/outline.cjs tests/sports.cjs tests/reader.cjs tests/updates.cjs tests/embedded.cjs tests/academic-bridge.cjs tests/academic-ui.cjs tests/browser.cjs tests/queries.cjs tests/native.cjs tests/native-queries.cjs
```

## 数据来源与致谢

- [校历](https://yjs.dgut.edu.cn/info/1027/22486.htm) · [作息时间](https://jwdy.dgut.edu.cn/zxsj/) · [教学大纲通知](https://jwb.dgut.edu.cn/info/1101/30541.htm) · [节假日数据](https://github.com/NateScarlet/holiday-cn)。节假日标记供参考，具体上课安排请以校方通知为准。
- Android 玻璃交互参考[教务助手](https://github.com/znjhahaha/zhengfang-apk)，折射效果改编自 [Kyant Backdrop](https://github.com/Kyant0/AndroidLiquidGlass/tree/2.0.2/backdrop)（[Apache 2.0](android/Kyant-LICENSE.txt)）。
- 图标采用 [Lucide](web/Lucide-LICENSE.txt)，表格解析使用 [SheetJS CE](web/SheetJS-LICENSE.txt)。

## 更新日志

### 3.2.2

- 新增学籍与毕业查询、学业对比及个人成绩分析。
- 支持补课安排、考试提醒、空闲时段查询和课表图片预览。
- 改进 Android 玻璃动效、教学大纲检索、文档预览和成绩明细。
- 修复部分设备启动异常、切周后课表不显示及 iPad 翻页卡顿。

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
