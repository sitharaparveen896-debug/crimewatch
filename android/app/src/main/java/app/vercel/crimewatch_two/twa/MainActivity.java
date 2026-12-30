package app.vercel.crimewatch_two.twa;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Opens the site. The first time, it asks about nearby alerts before that, and once whether it may
 * show notifications, which the SOS button in the notification bar needs.
 */
public final class MainActivity extends LauncherActivity {
    private static final int ASK = 1;
    private static final int ASK_NOTIFICATIONS = 2;
    private Boolean immediately;

    private boolean askedNearby() {
        return Nearby.prefs(this).getBoolean("asked", false);
    }

    private boolean mustAskNotifications() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && !Nearby.has(this, Manifest.permission.POST_NOTIFICATIONS)
                && !Nearby.prefs(this).getBoolean("asked-sos", false);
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
        Nearby.prefs(this).edit().putBoolean("asked-sos", true).apply();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTIFICATIONS);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != ASK) return;
        Nearby.prefs(this).edit().putBoolean("asked", true).apply();
        if (mustAskNotifications()) {
            askNotifications();
            return;
        }
        SosNotice.show(getApplicationContext());
        launchTwa();
    }

    /** Opens the site whatever the answer was. */
    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request != ASK_NOTIFICATIONS) return;
        SosNotice.show(getApplicationContext());
        launchTwa();
    }

    /** Tells the site that it runs in the app (components/nearby/app-state.ts). */
    @Override
    protected Uri getLaunchingUrl() {
        Uri url = super.getLaunchingUrl();
        if (!BuildConfig.SITE_HOST.equals(url.getHost()) || url.getQueryParameter("app") != null) return url;
        return url.buildUpon().appendQueryParameter("app", String.valueOf(BuildConfig.VERSION_CODE)).appendQueryParameter("nearby", Nearby.isOn(this) ? "1" : "0").build();
    }
}
