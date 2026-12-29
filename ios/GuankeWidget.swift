import Foundation
import SwiftUI
import WidgetKit

// Only the current Beijing day may contribute personal information to a
// snapshot. The public bell schedule is independent of App Group access.
private struct CampusDay {
    static let hours = [
        "08:30-09:15","09:25-10:10","10:25-11:10","11:15-12:00",
        "14:30-15:15","15:25-16:10","16:25-17:10","17:20-18:05",
        "19:30-20:15","20:25-21:10","21:15-22:00"
    ]
    struct Slot {
        let start:Date
        let end:Date
        let time:String
        let title:String
        let room:String
    }
    let dateLabel:String
    let tomorrow:Date
    let personal:Bool
    let slots:[Slot]

    private static func minute(_ value:String)->Int? {
        let digits=Array(value.utf8)
        guard digits.count==5, digits[2]==58,
              [digits[0],digits[1],digits[3],digits[4]].allSatisfy({ (48...57).contains($0) })
        else { return nil }
        let hour=Int(digits[0]-48)*10+Int(digits[1]-48)
        let minutes=Int(digits[3]-48)*10+Int(digits[4]-48)
        guard hour<24, minutes<60 else { return nil }
        return 60*hour+minutes
    }

    init(date:Date, rows:[[String]]) {
        var calendar=Calendar(identifier:.gregorian)
        calendar.timeZone=TimeZone(secondsFromGMT:8*3600)!
        let midnight=calendar.startOfDay(for:date)
        tomorrow=midnight.addingTimeInterval(86400)
        let year=calendar.component(.year,from:date)
        let month=calendar.component(.month,from:date)
        let day=calendar.component(.day,from:date)
        let weekday=["日","一","二","三","四","五","六"][calendar.component(.weekday,from:date)-1]
        let key=String(format:"%04d-%02d-%02d",year,month,day)
        dateLabel="\(month)月\(day)日 周\(weekday)"
        func make(_ start:String,_ end:String,_ title:String,_ room:String)->Slot? {
            guard let a=CampusDay.minute(start), let b=CampusDay.minute(end), a<b else { return nil }
            let name=title.trimmingCharacters(in:.whitespacesAndNewlines)
            guard !name.isEmpty else { return nil }
            return Slot(start:midnight.addingTimeInterval(Double(a*60)),
                        end:midnight.addingTimeInterval(Double(b*60)),
                        time:start+" – "+end,title:String(name.prefix(80)),
                        room:String(room.trimmingCharacters(in:.whitespacesAndNewlines).prefix(60)))
        }
        let records=rows.compactMap { row -> Slot? in
            guard row.count==6, row[0]==key else { return nil }
            return make(row[1],row[2],row[3],row[4])
        }.sorted { lhs,rhs in
            lhs.start == rhs.start ? lhs.end < rhs.end : lhs.start < rhs.start
        }
        personal = !records.isEmpty
        if records.isEmpty {
            slots=Self.hours.enumerated().compactMap { index,hour in
                let parts=hour.components(separatedBy:"-")
                guard parts.count==2 else { return nil }
                return make(parts[0],parts[1],"第 \(index+1) 节","")
            }
        } else { slots=records }
    }

    func remaining(at date:Date)->[Slot] {
        Array(slots.lazy.filter { $0.end>date }.prefix(5))
    }

    func timeline(from date:Date)->[Date] {
        // A day with many overlapping user events still has a bounded
        // timeline. WidgetKit requests the next batch at the last entry.
        var points:Set<Date>=[tomorrow]
        for slot in slots {
            if slot.start>date { points.insert(slot.start) }
            if slot.end>date { points.insert(slot.end) }
        }
        return [date]+Array(points.sorted().prefix(25))
    }
}

private struct TodaySnapshot: TimelineEntry {
    let date:Date
    let label:String
    let personal:Bool
    let slots:[CampusDay.Slot]

    init(_ date:Date,_ day:CampusDay) {
        self.date=date
        label=day.dateLabel
        personal=day.personal
        slots=day.remaining(at:date)
    }
}

private struct TodayProvider: TimelineProvider {
    private func readRows()->[[String]] {
        guard let identifier=Bundle.main.bundleIdentifier,
              let last=identifier.lastIndex(of:"."), last>identifier.startIndex else { return [] }
        let group="group."+String(identifier[..<last])
        guard let root=FileManager.default.containerURL(forSecurityApplicationGroupIdentifier:group),
              let file=try? FileHandle(forReadingFrom:root.appendingPathComponent("Today.json")) else { return [] }
        defer { try? file.close() }
        let limit=1_048_576
        guard let data=try? file.read(upToCount:limit+1), data.count<=limit,
              let rows=try? JSONDecoder().decode([[String]].self,from:data) else { return [] }
        return rows
    }
    func placeholder(in context:Context)->TodaySnapshot {
        let now=Date()
        return TodaySnapshot(now,CampusDay(date:now,rows:[]))
    }
    func getSnapshot(in context:Context,completion:@escaping (TodaySnapshot)->Void) {
        let now=Date()
        completion(TodaySnapshot(now,CampusDay(date:now,rows:context.isPreview ? []:readRows())))
    }
    func getTimeline(in context:Context,completion:@escaping (Timeline<TodaySnapshot>)->Void) {
        let now=Date()
        let rows=readRows()
        let current=CampusDay(date:now,rows:rows)
        let entries=current.timeline(from:now).map { instant in
            // A delayed reload must never leave yesterday's lesson at midnight.
            let day = instant>=current.tomorrow ? CampusDay(date:instant,rows:rows):current
            return TodaySnapshot(instant,day)
        }
        completion(Timeline(entries:entries,policy:.atEnd))
    }
}

private struct TodayView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.dynamicTypeSize) private var typeSize
    let entry:TodaySnapshot
    private var small:Bool { family == .systemSmall }
    private var large:Bool { family == .systemLarge }
    private var tint:Color { entry.personal ? .blue:.teal }

    var body:some View {
        if #available(iOS 17.0, *) {
            contents.containerBackground(for:.widget) { Color(uiColor:.systemBackground) }
        } else {
            contents.padding(14).background(Color(uiColor:.systemBackground))
        }
    }
    private var contents:some View {
        VStack(alignment:.leading,spacing:large ? 12:7) {
            header
            if small {
                Text(entry.label).font(.caption).foregroundStyle(.secondary)
                    .lineLimit(1).minimumScaleFactor(0.72)
            }
            if let first=entry.slots.first {
                ViewThatFits(in:.vertical) {
                    VStack(alignment:.leading,spacing:large ? 12:6) {
                        featured(first,compact:false)
                        if large && entry.slots.count>1 {
                            following
                        }
                    }.fixedSize(horizontal:false,vertical:true)
                    featured(first,compact:true)
                }
                .privacySensitive(entry.personal)
            } else {
                Text(entry.personal ? "今天的安排已结束":"今日作息已结束")
                    .font(.headline).lineLimit(2).minimumScaleFactor(0.8)
                    .privacySensitive(entry.personal)
                Text(entry.personal ? "轻点查看课表":"常规第一节 08:30 开始")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Spacer(minLength:0)
        }
        .frame(maxWidth:.infinity,maxHeight:.infinity,alignment:.topLeading)
    }
    private var header:some View {
        let name=entry.personal ? "今日安排":"常规作息"
        return HStack(spacing:5) {
            Image(systemName:entry.personal ? "calendar":"clock")
                .accessibilityHidden(true)
            Text(name)
            Spacer(minLength:0)
            if !small { Text(entry.label).foregroundStyle(.secondary) }
        }
        .font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.75)
        .foregroundStyle(tint).widgetAccentable()
    }
    private func featured(_ slot:CampusDay.Slot,compact:Bool)->some View {
        let live=slot.start<=entry.date
        return VStack(alignment:.leading,spacing:compact ? 2:5) {
            HStack(alignment:.firstTextBaseline,spacing:6) {
                Text(slot.title).font(compact ? .headline:.title3.bold())
                    .lineLimit(small && !compact ? 2:1).minimumScaleFactor(0.78)
                if !small {
                    Spacer(minLength:3)
                    Text(live ? "进行中":"接下来").font(.caption.weight(.medium))
                        .foregroundStyle(tint).layoutPriority(1)
                }
            }
            Text(slot.time).font(.subheadline.weight(.medium)).monospacedDigit()
                .lineLimit(1).minimumScaleFactor(0.72)
            if !slot.room.isEmpty {
                Label(slot.room,systemImage:"mappin").font(.caption).foregroundStyle(.secondary)
                    .lineLimit(1).minimumScaleFactor(0.75)
            } else if !entry.personal && !small && !compact {
                Text("轻点查看个人课表").font(.caption).foregroundStyle(.secondary)
            }
            if live && !compact {
                ProgressView(timerInterval:slot.start...slot.end,countsDown:false)
                    .progressViewStyle(.linear).labelsHidden().tint(tint).accessibilityHidden(true)
            }
        }.frame(maxWidth:.infinity,alignment:.leading)
    }
    private var following:some View {
        let limit=typeSize.isAccessibilitySize ? 1:typeSize >= .xLarge ? 2:3
        return VStack(alignment:.leading,spacing:9) {
            Divider()
            ForEach(entry.slots.indices.dropFirst().prefix(limit),id:\.self) { i in
                let slot=entry.slots[i]
                HStack(spacing:8) {
                    RoundedRectangle(cornerRadius:2).fill(tint).frame(width:3,height:28)
                    VStack(alignment:.leading,spacing:2) {
                        Text(slot.title).font(.subheadline.weight(.semibold))
                        if !slot.room.isEmpty {
                            Text(slot.room).font(.caption).foregroundStyle(.secondary)
                        }
                    }
                    Spacer(minLength:2)
                    Text(slot.time).font(.caption).monospacedDigit().foregroundStyle(.secondary)
                        .layoutPriority(1)
                }.lineLimit(1).minimumScaleFactor(0.8).accessibilityElement(children:.combine)
            }
        }
    }
}

@main
struct GuankeWidget:Widget {
    var body:some WidgetConfiguration {
        StaticConfiguration(kind:"app.guanke.campus.today",provider:TodayProvider()) { entry in
            TodayView(entry:entry)
        }
        .configurationDisplayName("i莞大 · 今日安排")
        .description("查看今天的安排和地点。没有可用课表时显示学校常规作息。")
        .supportedFamilies([.systemSmall,.systemMedium,.systemLarge])
    }
}
