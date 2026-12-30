package app.vercel.crimewatch_two.twa;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofenceStatusCodes;
import com.google.android.gms.location.GeofencingClient;
import com.google.android.gms.location.GeofencingRequest;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.tasks.Tasks;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * Nearby alerts: Android watches the areas and wakes the app when the phone enters one, also when
 * the app is closed. The texts of all areas are downloaded, so the location never leaves the phone.
 */
final class Nearby {
    static final String HOST = "https://" + BuildConfig.SITE_HOST;
    private static final String TAG = "Nearby";
    /** Up to version 1.2.0 there was one kind for all levels. */
    private static final String OLD_CHANNEL = "nearby";
    private static final int JOB = 1;
    private static final int LIMIT_BYTES = 512 * 1024;
    /** One at a time, so turning on, turning off and refreshing never overlap. */
    private static final ExecutorService WORK = Executors.newSingleThreadExecutor();

    enum Result { OK, NO_NETWORK, NO_LOCATION, FAILED }

    private Nearby() {}

    static void run(Runnable work) {
        WORK.execute(work);
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("nearby", Context.MODE_PRIVATE);
    }

    private static SharedPreferences told(Context c) {
        return c.getSharedPreferences("nearby-told", Context.MODE_PRIVATE);
    }

    static boolean has(Context c, String permission) {
        return c.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean mayWatch(Context c) {
        return has(c, Manifest.permission.ACCESS_FINE_LOCATION)
                && (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || has(c, Manifest.permission.ACCESS_BACKGROUND_LOCATION));
    }

    static boolean isOn(Context c) {
        return prefs(c).getBoolean("on", false) && mayWatch(c);
    }

    /** The language chosen on the site, else the phone's. */
    static String lang(Context c) {
        String l = prefs(c).getString("lang", Locale.getDefault().getLanguage());
        return isLanguage(l) ? l : "en";
    }

    static boolean isLanguage(String l) {
        return "en".equals(l) || "ml".equals(l) || "ta".equals(l) || "hi".equals(l);
    }

    /* ---- Area list ---- */

    /** Newest list from the site, or null without a connection. */
    private static List<NearbyRules.Area> download(Context c) {
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(HOST + "/api/nearby?lang=" + lang(c)).openConnection();
            con.setConnectTimeout(4000);
            con.setReadTimeout(4000);
            if (con.getResponseCode() != 200) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = con.getInputStream()) {
                byte[] buffer = new byte[8192];
                for (int n; (n = in.read(buffer)) > 0; ) {
                    out.write(buffer, 0, n);
                    if (out.size() > LIMIT_BYTES) return null;
                }
            }
            String json = new String(out.toByteArray(), StandardCharsets.UTF_8);
            List<NearbyRules.Area> areas = parse(json);
            if (areas.isEmpty()) return null;
            prefs(c).edit().putString("areas", json).apply();
            return areas;
        } catch (IOException | JSONException e) {
            return null;
        } finally {
            if (con != null) con.disconnect();
        }
    }

    private static List<NearbyRules.Area> saved(Context c) {
        try {
            return parse(prefs(c).getString("areas", "{\"areas\":[]}"));
        } catch (JSONException e) {
            return new ArrayList<>();
        }
    }

    private static List<NearbyRules.Area> parse(String json) throws JSONException {
        JSONArray rows = new JSONObject(json).getJSONArray("areas");
        List<NearbyRules.Area> out = new ArrayList<>();
        for (int i = 0; i < rows.length(); i++) {
            JSONObject a = rows.getJSONObject(i);
            String slug = a.getString("slug");
            float radius = (float) a.getDouble("radius");
            if (!slug.matches("[a-z0-9-]{1,60}") || radius <= 0) continue;
            out.add(new NearbyRules.Area(slug, a.getDouble("lat"), a.getDouble("lng"), radius, a.getBoolean("worth"), NearbyRules.Level.of(a.optString("level")), a.getString("mark"), a.getString("title"), a.getString("text")));
        }
        return out;
    }

    /* ---- Watching ---- */

    private static PendingIntent entered(Context c) {
        // Google Play services adds the area to this intent, so it has to be changeable. It names our own receiver.
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0);
        return PendingIntent.getBroadcast(c, 0, new Intent(c, NearbyReceiver.class).setAction(NearbyReceiver.ENTERED), flags);
    }

    @SuppressLint("MissingPermission") // mayWatch() is checked first
    private static Result watch(Context c, List<NearbyRules.Area> areas, boolean tellIfInside) {
        if (!mayWatch(c)) return Result.NO_LOCATION;
        List<Geofence> fences = new ArrayList<>();
        for (NearbyRules.Area a : NearbyRules.watchable(areas)) {
            fences.add(new Geofence.Builder()
                    .setRequestId(a.slug)
                    .setCircularRegion(a.lat, a.lng, a.radius)
                    .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER)
                    .setExpirationDuration(Geofence.NEVER_EXPIRE)
                    .setNotificationResponsiveness(30_000)
                    .build());
        }
        GeofencingRequest request = new GeofencingRequest.Builder()
                .setInitialTrigger(tellIfInside ? GeofencingRequest.INITIAL_TRIGGER_ENTER : 0)
                .addGeofences(fences)
                .build();
        try {
            GeofencingClient client = LocationServices.getGeofencingClient(c);
            Tasks.await(client.removeGeofences(entered(c)), 10, TimeUnit.SECONDS); // areas that were taken off the site
            Tasks.await(client.addGeofences(request, entered(c)), 10, TimeUnit.SECONDS);
            return Result.OK;
        } catch (ExecutionException e) {
            Log.w(TAG, "Could not watch the areas", e);
            boolean off = e.getCause() instanceof ApiException && ((ApiException) e.getCause()).getStatusCode() == GeofenceStatusCodes.GEOFENCE_NOT_AVAILABLE;
            return off ? Result.NO_LOCATION : Result.FAILED;
        } catch (TimeoutException e) {
            return Result.FAILED;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Result.FAILED;
        }
    }

    /** Not on the main thread. */
    static Result turnOn(Context c) {
        List<NearbyRules.Area> areas = download(c);
        if (areas == null) return Result.NO_NETWORK;
        told(c).edit().clear().apply();
        prefs(c).edit().putBoolean("on", true).apply(); // before watching: the first area can be reported at once
        Result result = watch(c, areas, true);
        if (result != Result.OK) prefs(c).edit().putBoolean("on", false).apply();
        else schedule(c);
        return result;
    }

    static void turnOff(Context c) {
        prefs(c).edit().putBoolean("on", false).apply();
        c.getSystemService(JobScheduler.class).cancel(JOB);
        LocationServices.getGeofencingClient(c).removeGeofences(entered(c));
    }

    /** New texts, and watching again: Android forgets the areas after a restart or when location was off. */
    static void refresh(Context c) {
        if (!isOn(c)) return;
        List<NearbyRules.Area> areas = download(c);
        if (areas == null) areas = saved(c);
        if (!areas.isEmpty()) watch(c, areas, false);
        schedule(c);
    }

    private static void schedule(Context c) {
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        if (jobs.getPendingJob(JOB) != null) return;
        jobs.schedule(new JobInfo.Builder(JOB, new ComponentName(c, NearbyJob.class))
                .setPeriodic(12L * 60 * 60 * 1000)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build());
    }

    /* ---- Telling ---- */

    /** The phone came near these areas. Not on the main thread. */
    static void tell(Context c, List<String> slugs, double lat, double lng) {
        if (!isOn(c)) return;
        List<NearbyRules.Area> areas = download(c);
        if (areas == null) areas = saved(c);
        java.util.Map<String, String> before = new java.util.HashMap<>();
        for (NearbyRules.Area a : areas) before.put(a.slug, told(c).getString(a.slug, null));
        long now = System.currentTimeMillis();
        NearbyRules.Area a = NearbyRules.choose(areas, slugs, lat, lng, before, now);
        if (a == null) return;
        if (show(c, a.level, a.slug, a.title, a.text, HOST + "/areas/" + a.slug)) told(c).edit().putString(a.slug, NearbyRules.told(a, now)).apply();
    }

    /** The open site noticed an area. False when the notification is not about an area. */
    static boolean tellFromSite(Context c, String tag) {
        String slug = NearbyRules.areaOf(tag);
        if (slug == null || !isOn(c)) return false;
        for (NearbyRules.Area a : saved(c)) {
            if (!a.slug.equals(slug)) continue;
            run(() -> {
                long now = System.currentTimeMillis();
                if (NearbyRules.toldThisMoment(told(c).getString(slug, null), now)) return;
                if (show(c, a.level, a.slug, a.title, a.text, HOST + "/areas/" + a.slug)) told(c).edit().putString(a.slug, NearbyRules.told(a, now)).apply();
            });
            return true;
        }
        return false;
    }

    static int name(NearbyRules.Level level) {
        switch (level) {
            case CRITICAL: return R.string.nearby_level_critical;
            case HIGH: return R.string.nearby_level_high;
            case MODERATE: return R.string.nearby_level_moderate;
            default: return R.string.nearby_level_low;
        }
    }

    /** One kind of notification for each level, because Android ties the sound to the kind. */
    static void createChannels(Context c) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        manager.deleteNotificationChannel(OLD_CHANNEL);
        for (NearbyRules.Level level : NearbyRules.Level.values()) {
            NotificationChannel channel = new NotificationChannel(level.id(), c.getString(R.string.nearby_title) + ": " + c.getString(name(level)), NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription(c.getString(R.string.nearby_channel));
            channel.setSound(
                    // By name, because the number of a resource can change between versions.
                    Uri.parse("android.resource://" + c.getPackageName() + "/raw/" + level.id()),
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            channel.enableVibration(true);
            channel.setVibrationPattern(level.pattern());
            channel.enableLights(true);
            channel.setLightColor(level.colour);
            manager.createNotificationChannel(channel);
        }
    }

    /** False when notifications are switched off for the app. */
    static boolean maySend(Context c) {
        createChannels(c);
        return c.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    private static boolean maySend(Context c, NearbyRules.Level level) {
        if (!maySend(c)) return false;
        NotificationChannel channel = c.getSystemService(NotificationManager.class).getNotificationChannel(level.id());
        return channel != null && channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    /** A round sign in the colour of the level, beside the text. */
    private static Bitmap sign(NearbyRules.Level level) {
        int size = 192;
        Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(level.colour);
        canvas.drawCircle(size / 2f, size / 2f, size / 2f, p);
        p.setColor(0xFF06141D);
        canvas.drawRoundRect(84, 40, 108, 116, 12, 12, p);
        canvas.drawCircle(size / 2f, 142, 14, p);
        return b;
    }

    static boolean show(Context c, NearbyRules.Level level, String tag, String title, String text, String url) {
        if (!maySend(c, level)) return false;
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(url), c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Notification n = new Notification.Builder(c, level.id())
                .setSmallIcon(R.drawable.ic_notification)
                .setLargeIcon(sign(level))
                .setColor(level.colour)
                .setContentTitle(title)
                .setContentText(text.replace("\n", " · "))
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setSubText(c.getString(name(level)))
                .setCategory(Notification.CATEGORY_RECOMMENDATION)
                .setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, tag.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
                .build();
        c.getSystemService(NotificationManager.class).notify(tag, 1, n);
        return true;
    }
}
