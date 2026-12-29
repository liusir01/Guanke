package app.guanke.campus;

import java.util.List;

/** Decisions shared by the phone and tablet dashboards. Widths are in dp. */
final class DashboardRules {
    private DashboardRules() {}

    static boolean split(float width, float scale) {
        return width >= 754 && width >= 600 * scale;
    }

    static boolean besideDock(boolean topDock, float lane, float scale) {
        return topDock && lane >= 140 * scale;
    }

    static int columns(float room, boolean shortcuts) {
        if (room >= (shortcuts ? 282 : 232)) return 4;
        return room >= (shortcuts ? 158 : 119) ? 2 : 1;
    }

    static boolean hintsOnly(List<String> values, List<String> details) {
        if (values.isEmpty() || values.size() != details.size()) return false;
        for (int i = 0; i < values.size(); ++i) {
            String value = values.get(i);
            if (details.get(i).isEmpty() || (!value.isEmpty() && !"—".equals(value))) return false;
        }
        return true;
    }

    static String spokenValue(String value) {
        if (value.isEmpty() || "— / —".equals(value)) return "待查询";
        return value.replace("—", "待查询");
    }

    static boolean queriesOnly(List<String> values, String action, String hint, double progress) {
        if (values.size() != 3 || action.isEmpty() || hint.isEmpty() || !(progress < 0)) return false;
        for (int i = 0; i < 3; ++i) {
            if (!"待查询".equals(spokenValue(values.get(i)))) return false;
        }
        return true;
    }

    static float chartColumn(float viewport, float minimum, int count) {
        int visible = Math.max(1, Math.min(count, (int)(viewport / minimum)));
        return Math.max(minimum, viewport / visible);
    }

    static float barHeight(double share, float range) {
        if (!(share > 0) || Double.isInfinite(share) || range <= 0) return 0;
        return Math.min(range, Math.max(1f, (float)(share * range)));
    }

    static int load(double n) {
        return n >= 0 && n <= Integer.MAX_VALUE && n == (int)n ? (int)n : -1;
    }
}
