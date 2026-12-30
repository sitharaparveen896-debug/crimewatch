package app.vercel.crimewatch_two.twa;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;

/** Which area to tell about. Plain Java without Android, so it can be tested on a computer. */
final class NearbyRules {
    /** The same area is not repeated within this time, unless a new alert started there. */
    static final long QUIET_MS = 12L * 60 * 60 * 1000;

    private NearbyRules() {}

    static final class Area {
        final String slug, mark, title, text;
        final double lat, lng;
        final float radius;
        final boolean worth;

        Area(String slug, double lat, double lng, float radius, boolean worth, String mark, String title, String text) {
            this.slug = slug;
            this.lat = lat;
            this.lng = lng;
            this.radius = radius;
            this.worth = worth;
            this.mark = mark;
            this.title = title;
            this.text = text;
        }
    }

    static double metres(double lat1, double lng1, double lat2, double lng2) {
        double x = Math.toRadians(lng2 - lng1) * Math.cos(Math.toRadians((lat1 + lat2) / 2));
        double y = Math.toRadians(lat2 - lat1);
        return Math.hypot(x, y) * 6_371_000;
    }

    /** What is remembered after telling about an area: the time and its alerts. */
    static String told(Area a, long now) {
        return now + "|" + a.mark;
    }

    static boolean recentlyTold(Area a, String told, long now) {
        if (told == null) return false;
        int cut = told.indexOf('|');
        if (cut < 0) return false;
        try {
            long age = now - Long.parseLong(told.substring(0, cut));
            // A clock that was set back must not silence an area for long.
            return age >= 0 && age < QUIET_MS && told.substring(cut + 1).equals(a.mark);
        } catch (NumberFormatException e) {
            return false;
        }
    }

    /** The closest entered area that has something to tell, or null. One at a time, because areas overlap. */
    static Area choose(List<Area> areas, Collection<String> entered, double lat, double lng, Map<String, String> told, long now) {
        Area best = null;
        double bestMetres = Double.MAX_VALUE;
        for (Area a : areas) {
            if (!a.worth || !entered.contains(a.slug)) continue;
            double m = metres(lat, lng, a.lat, a.lng);
            if (m < bestMetres) {
                best = a;
                bestMetres = m;
            }
        }
        return best == null || recentlyTold(best, told.get(best.slug), now) ? null : best;
    }

    /** Android allows 100 areas for one app; the first ones are watched. */
    static List<Area> watchable(List<Area> areas) {
        return new ArrayList<>(areas.subList(0, Math.min(areas.size(), 95)));
    }
}
