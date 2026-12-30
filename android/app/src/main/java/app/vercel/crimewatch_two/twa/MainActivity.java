package app.vercel.crimewatch_two.twa;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Opens the site. The first time, it asks about nearby alerts before that. */
public final class MainActivity extends LauncherActivity {
    private static final int ASK = 1;
    private Boolean immediately;

    @Override
    protected boolean shouldLaunchImmediately() {
        if (immediately == null) immediately = getIntent().getData() != null || Nearby.prefs(this).getBoolean("asked", false);
        return immediately;
    }

    @Override
    @SuppressWarnings("deprecation") // the newer way needs a library this small app does without
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (isFinishing()) return;
        if (!shouldLaunchImmediately()) {
            if (state == null) startActivityForResult(new Intent(this, NearbyActivity.class), ASK);
            return;
        }
        Context app = getApplicationContext();
        Nearby.run(() -> Nearby.refresh(app));
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != ASK) return;
        Nearby.prefs(this).edit().putBoolean("asked", true).apply();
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
