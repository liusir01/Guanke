package app.guanke.campus;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Unit-independent layout and input rules used by the Compose service rows. */
final class ServiceRowRules {
    private ServiceRowRules() {}

    /** Maxima must be computed independently above and below each baseline. */
    static final class Band {
        private int above, below;
        int baseline;
        void include(int height, int firstBaseline) {
            above = Math.max(above, firstBaseline);
            below = Math.max(below, height - firstBaseline);
        }
        void minimum(int height) {
            int add = Math.max(0, height - above - below);
            above += add / 2;
            below += add - add / 2;
        }
        int place(int cursor, int gap) {
            if (above + below == 0) return cursor;
            baseline = cursor + gap + above;
            return baseline + below;
        }
        int center(int height) { return baseline + (below - above - height) / 2; }
    }

    static int gradeColumns(float width, float scale) {
        return width >= Math.max(248f, 236f * Math.max(1f, scale)) ? 2 : 1;
    }

    static int textWidth(int cell, int inset, int touch) {
        return Math.max(1, cell - inset - Math.max(inset, touch));
    }

    /** Content width excludes gutters. First keep all values unbroken.
     * Give a longer caption room only if its neighbours still fit. */
    static int[] statWidths(int width, int[] minimum, int[] preferred) {
        long required = 0, ideal = 0;
        for (int i = 0; i < minimum.length; i++) {
            required += minimum[i];
            ideal += preferred[i];
        }
        if (required > width) return new int[0];
        int[] floor = ideal <= width ? preferred : minimum;
        int[] result = new int[floor.length];
        int remaining = floor.length;
        while (remaining > 0) {
            int largest = -1;
            for (int i = 0; i < floor.length; i++) {
                if (result[i] == 0 && (largest < 0 || floor[i] > floor[largest])) largest = i;
            }
            int cell = Math.max(floor[largest], width / remaining);
            result[largest] = cell;
            width -= cell;
            remaining--;
        }
        return result;
    }

    static boolean paired(int width, int gap, int side, int text) {
        return width >= gap + 2L * (text + side * 2);
    }

    static boolean validEdits(int count, List<String> actions) {
        if (count < 1 || count > 3 || count != actions.size()) return false;
        for (int i = 0; i < count; ++i) {
            if (!("compareEdit:" + i).equals(actions.get(i))) return false;
        }
        return true;
    }

    static String family(String action) {
        int pos = action.lastIndexOf(':');
        return pos <= 0 || pos == action.length() - 1 ? "" : action.substring(0, pos);
    }

    // A shared prefix does not mean mutual exclusion. In particular Apply
    // and Cancel in the wallpaper editor must remain independent commands.
    static boolean group(List<String> keys) {
        if (keys.size() < 2 || keys.size() > 8) return false;
        String family = family(keys.get(0));
        switch (family) {
            case "theme": case "startAt": case "motion": case "bulletin": case "launch":
            case "days": case "size": case "view": case "filter": case "noticeFilter":
            case "calendarYear": case "semester": case "studyStatus": case "graduateGroup":
            case "remind:lead": case "remind:examLead": case "grid:section":
            case "grid:preset": case "grid:wall": case "grid:spacing":
                break;
            default:
                return false;
        }
        Set<String> distinct = new HashSet<>();
        for (String key : keys) {
            if (!family.equals(family(key)) || !distinct.add(key)) return false;
        }
        return true;
    }

    static boolean fits(int count, int selected, float width, float preferred, float scale) {
        return count >= 2 && count <= 8 && selected >= 0 && selected < count &&
            preferred > 0 && scale <= 1.25f && width >= count * Math.max(48f, preferred);
    }

    static int columns(int count, int capacity, float width) {
        int fit = Math.max(1, (int)((width + 6) / 54f)); // 48dp touch + 6dp gutter
        int n = Math.min(count, Math.min(capacity, fit));
        if (count == 6 && n == 4) return 3;
        if (count == 4 && n == 3) return 2;
        return n;
    }

    /** Mochi owns selection, drawing, and motion. This observer vetoes only
     * out-of-bounds releases, multi-touch and gestures intended for scrolling. */
    static final class Gesture {
        private float x, y;
        private boolean allowed = true;
        void start(float x, float y) { this.x = x; this.y = y; allowed = true; }
        void observe(float x, float y, int pointers, int width, int height, float slop) {
            float vertical = Math.abs(y - this.y);
            if (pointers != 1 || x < 0 || x >= width || y < 0 || y >= height ||
                    (vertical > slop && vertical > Math.abs(x - this.x))) allowed = false;
        }
        boolean allowed() { return allowed; }
        void finish() { allowed = true; }
    }
}
