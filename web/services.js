/* 学校公开服务与本人可见的学生端菜单。 */
window.GKLinks={
  "portal": [
    "莞工教务 · 完整系统",
    "https://jwx.dgut.edu.cn/framework/xsMainV.htmlx",
    "graduation-cap",
    0
  ],
  "classes": [
    "课表综合查询",
    "https://classroom.dgut.edu.cn/",
    "calendar-search",
    5
  ],
  "print": [
    "自助打印",
    "https://jwdy.dgut.edu.cn/",
    "file-down",
    6
  ],
  "news": [
    "教务通知",
    "https://jwb.dgut.edu.cn/tzgg/jwtz.htm",
    "bell",
    2
  ],
  "calendar": [
    "2026–27 校历",
    "https://yjs.dgut.edu.cn/info/1027/22486.htm",
    "calendar-days",
    1
  ],
  "bells": [
    "作息时间",
    "https://jwdy.dgut.edu.cn/zxsj/",
    "clock",
    3
  ],
  "guide": [
    "办事指南",
    "https://jwb.dgut.edu.cn/bszn/jwk.htm",
    "clipboard-list",
    0
  ],
  "change": [
    "学籍与成绩单",
    "https://jwb.dgut.edu.cn/info/1161/31251.htm",
    "file-text",
    1
  ],
  "resources": [
    "表格下载",
    "https://jwb.dgut.edu.cn/xzzq/jwk.htm",
    "download",
    5
  ],
  "credit": [
    "知行课程",
    "https://zxs.dgut.edu.cn/pc/activity",
    "activity",
    4
  ],
  "vpn": [
    "校外访问",
    "https://webvpn.dgut.edu.cn/",
    "lock-keyhole",
    3
  ],
  "timetable": [
    "学期理论课表",
    "https://jwx.dgut.edu.cn/xskb/xskb_list.do",
    "calendar-range",
    0
  ],
  "campus": [
    "学校主页",
    "https://www.dgut.edu.cn/",
    "school",
    0
  ],
  "desk": [
    "一网通办",
    "https://ywtb.dgut.edu.cn/",
    "layout-grid",
    1
  ],
  "library": [
    "图书馆",
    "https://lib.dgut.edu.cn/",
    "book-open",
    3
  ],
  "dean": [
    "教务部",
    "https://jwb.dgut.edu.cn/",
    "university",
    4
  ],
  "career": [
    "就业信息网",
    "https://job.dgut.edu.cn/",
    "graduation-cap",
    2
  ],
  "calendarPrevious": [
    "2025–26 校历",
    "https://yjs.dgut.edu.cn/info/1027/12296.htm",
    "calendar-range",
    0
  ]
};
window.GKCampusGroups=[
  ["常用服务",["desk","library","campus","vpn","credit","career"]],
  ["教务办理",["dean","news","guide","resources","print","change"]],
  ["教学安排",["classes","bells","calendar","calendarPrevious"]]
];
// The original service paths remain available to the school navigator.
// Search also recognises the short titles used in the app.
window.GKServiceAliases={
 grade:'GPA 绩点 均分 总评 分项 学分绩点 成绩分析 挂科 分数',level:'四六级 英语四级 英语六级 CET4 CET6 计算机等级 普通话',
 exam:'考场 座位 考试时间 期末考',inclass:'随堂考 测验',attendance:'点名 签到 旷课 缺勤 迟到 请假',
 classroom:'空教室 找教室 自习室 自习',cal:'校历 周次 开学 放假 假期 教学日历',completion:'学分 学业进度 剩余学分 毕业要求',
 comparison:'培养方案 对比 学业差距 学业对比',plan:'培养计划',schedule:'个人课表',reschedule:'调课 停课 补课',
 record:'学籍卡 学院 班级 年级',profile:'资料 姓名 联系方式',password:'改密',enroll:'抢课 选修 报名',
 eval:'评教 教评 教师评价',evalNow:'过程评教',delay:'延期考试',repeat:'补考 重读',docs:'文件',home:'教务系统 官网',
 outline:'课程大纲 考核方式 课程要求',free:'空闲节次 没课',syncPanel:'同步课表 更新课表',
 calendarInfo:'放假 节假日 寒假 暑假',changes:'调停课',find:'查课 搜课',addExam:'添加考试 日程'
};
window.GKServices=[
  ["home","我的桌面","","个人中心","panels-top-left",0],
  ["profile","我的桌面","个人信息","修改个人信息","contact",0],
  ["password","我的桌面","个人信息","修改登录密码","lock-keyhole",0],
  ["docs","我的桌面","文档管理","文档内容管理","folder-open",1],
  ["cal","我的桌面","教学日历","教学日历查询","calendar-days",5],
  ["plan","培养服务","培养方案","教学执行计划","book-open-check",1],
  ["schedule","培养服务","我的课表","学期理论课表","calendar-days",0],
  ["list","培养服务","我的课表","课表列表查询","list",0],
  ["enroll","培养服务","选课管理","学生选课中心","book-open",1],
  ["result","培养服务","选课管理","选课结果确认","clipboard-check",1],
  ["attendance","培养服务","日常管理","学生考勤查询","calendar-check",2],
  ["teach","培养服务","日常管理","授课安排查询","presentation",2],
  ["classroom","培养服务","日常管理","教室使用情况","school",5],
  ["reschedule","培养服务","日常管理","调停课查询","calendar-clock",5],
  ["exam","考试成绩","我的考试","考试安排查询","calendar-clock",2],
  ["inclass","考试成绩","我的考试","随堂考试查询","clipboard-check",2],
  ["grade","考试成绩","我的成绩","课程成绩查询","chart-column",3],
  ["level","考试成绩","我的成绩","等级考试成绩","medal",3],
  ["delay","考试成绩","我的申请","学生缓考申请","clock",4],
  ["exempt","考试成绩","我的申请","学生免听申请","clipboard-list",4],
  ["identify","考试成绩","我的申请","成绩认定申请","award",4],
  ["repeat","考试成绩","补重管理","重修报名选课","rotate-ccw",6],
  ["record","学籍毕业","学籍管理","学籍卡片查看","contact",5],
  ["verify","学籍毕业","学籍管理","学生信息核对","clipboard-check",5],
  ["status","学籍毕业","学籍管理","学籍异动信息","refresh-cw",5],
  ["completion","学籍毕业","学业达成情况","学业完成情况","goal",0],
  ["comparison","学籍毕业","学业达成情况","对比学业情况","columns-3",0],
  ["graduation","学籍毕业","毕业管理","毕业生信息核对","clipboard-check",1],
  ["conclusion","学籍毕业","毕业管理","毕业结论查看","award",1],
  ["progress","学籍毕业","毕业管理","毕业情况查询","graduation-cap",1],
  ["eval","教学评价","教学评价","学生评价管理","clipboard-pen-line",4],
  ["evalNow","教学评价","教学评价","学生过程评价","clipboard-check",4],
  ["survey","教学评价","教学评价","满意度网上调查","messages-square",4],
  ["project","实践实验","创新创业","项目管理","briefcase-business",3],
  ["members","实践实验","创新创业","成员变更管理","users-round",3],
  ["update","实践实验","创新创业","项目变更管理","refresh-cw",3],
  ["contract","实践实验","创新创业","合同书提交","file-up",3],
  ["minor","辅修管理","辅修管理","辅修报名管理","book-copy",1],
  ["minorPlan","辅修管理","辅修管理","辅修培养方案","book-open",1],
  ["micro","微专业管理","微专业管理","微专业报名管理","clipboard-list",5],
  ["microScore","微专业管理","微专业管理","微专业成绩查询","chart-column",5]
];
