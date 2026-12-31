package app.vercel.crimewatch_two.twa;

import android.Manifest;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Opens the site. The first time, it asks about nearby alerts before that, and whether it may show
 * notifications, which the SOS button in the notification bar needs.
 */
public final class MainActivity extends LauncherActivity {
    private static final int ASK = 1;
    private static final int ASK_NOTIFICATIONS = 2;
    private static final int SETTINGS = 3;
    private Boolean immediately;

    private boolean askedNearby() {
        return Nearby.prefs(this).getBoolean("asked", false);
    }

    /** Without notifications there is no SOS button in the bar, so this comes back, but at most once a day. */
    private boolean mustAskNotifications() {
        return !getSystemService(NotificationManager.class).areNotificationsEnabled()
                && System.currentTimeMillis() - Nearby.prefs(this).getLong("asked-sos-at", 0) > 24L * 60 * 60 * 1000;
    }

    /** Links and the SOS button never wait for a question. */
    @Override
    protected boolean shouldLaunchImmediately() {
        if (immediately == null) immediately = getIntent().getData() != null || (askedNearby() && !mustAskNotifications());
        return immediately;
    }

    @Override
    @SuppressWarnings("deprecation") // the newer way needs a library this small app does without
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        SosNotice.show(getApplicationContext());
        if (isFinishing()) return;
        if (!shouldLaunchImmediately()) {
            if (state != null) return; // the question is still open
            if (askedNearby()) askNotifications();
            else startActivityForResult(new Intent(this, NearbyActivity.class), ASK);
            return;
        }
        Context app = getApplicationContext();
        Nearby.run(() -> Nearby.refresh(app));
    }

    private void askNotifications() {
        int times = Nearby.prefs(this).getInt("asked-sos-times", 0);
        Nearby.prefs(this).edit().putLong("asked-sos-at", System.currentTimeMillis()).putInt("asked-sos-times", times + 1).apply();
        // Android shows its own question only twice; after that the settings are the only way.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && times < 2 && !Nearby.has(this, Manifest.permission.POST_NOTIFICATIONS)) {
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTIFICATIONS);
            return;
        }
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert)
                .setTitle(R.string.sos_title)
                .setMessage(R.string.sos_allow)
                .setPositiveButton(R.string.nearby_settings, (d, w) -> startActivityForResult(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()), SETTINGS))
                .setNegativeButton(R.string.nearby_not_now, (d, w) -> open())
                .setOnCancelListener(d -> open())
                .show();
    }

    private void open() {
        SosNotice.show(getApplicationContext());
        launchTwa();
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == SETTINGS) open();
        if (request != ASK) return;
        Nearby.prefs(this).edit().putBoolean("asked", true).apply();
        if (mustAskNotifications()) {
            askNotifications();
            return;
        }
        open();
    }

    /** Opens the site whatever the answer was. */
    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == ASK_NOTIFICATIONS) open();
    }

    /** Tells the site that it runs in the app (components/nearby/app-state.ts). */
    @Override
    protected Uri getLaunchingUrl() {
        Uri url = super.getLaunchingUrl();
        if (!BuildConfig.SITE_HOST.equals(url.getHost()) || url.getQueryParameter("app") != null) return url;
        return url.buildUpon().appendQueryParameter("app", String.valueOf(BuildConfig.VERSION_CODE)).appendQueryParameter("nearby", Nearby.isOn(this) ? "1" : "0").build();
    }
}
