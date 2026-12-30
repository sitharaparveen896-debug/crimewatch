package app.vercel.crimewatch_two.twa;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * Explains nearby alerts, asks for the permissions one after the other and turns them on or off.
 * Shown at the first start, and from the site by crimewatch://nearby?lang=.
 */
public final class NearbyActivity extends Activity {
    private static final int ASK_FIRST = 1;
    private static final int ASK_ALWAYS = 2;

    private TextView status;
    private Button main;
    private Button test;
    private Button close;
    private boolean fromSite;
    private boolean busy;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.nearby);
        status = findViewById(R.id.status);
        main = findViewById(R.id.main);
        test = findViewById(R.id.test);
        close = findViewById(R.id.close);

        Uri link = getIntent().getData();
        fromSite = link != null;
        if (link != null) {
            String lang = link.getQueryParameter("lang");
            if (Nearby.isLanguage(lang)) Nearby.prefs(this).edit().putString("lang", lang).apply();
        }
        test.setOnClickListener(v -> {
            NearbyRules.Level[] levels = NearbyRules.Level.values();
            CharSequence[] names = new CharSequence[levels.length];
            for (int i = 0; i < levels.length; i++) names[i] = getString(Nearby.name(levels[i]));
            new AlertDialog.Builder(this)
                    .setTitle(R.string.nearby_test)
                    .setItems(names, (d, i) -> {
                        if (!Nearby.show(this, levels[i], "test", getString(R.string.nearby_test_title), getString(R.string.nearby_test_text), Nearby.HOST + "/alerts")) say(R.string.nearby_no_notifications);
                    })
                    .show();
        });
        close.setOnClickListener(v -> leave());
        draw();
    }

    private void draw() {
        boolean on = Nearby.isOn(this);
        status.setText(on ? R.string.nearby_on : R.string.nearby_off);
        main.setText(on ? R.string.nearby_turn_off : R.string.nearby_turn_on);
        main.setOnClickListener(v -> {
            if (busy) return;
            if (on) {
                Nearby.turnOff(getApplicationContext());
                draw();
            } else next();
        });
        test.setVisibility(on ? View.VISIBLE : View.GONE);
        close.setText(on || fromSite ? R.string.nearby_open_app : R.string.nearby_not_now);
    }

    private void say(int text) {
        status.setText(text);
    }

    /** Asks for whatever is still missing, then turns the alerts on. */
    private void next() {
        List<String> missing = new ArrayList<>();
        if (!Nearby.has(this, Manifest.permission.ACCESS_FINE_LOCATION)) {
            missing.add(Manifest.permission.ACCESS_FINE_LOCATION);
            missing.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !Nearby.has(this, Manifest.permission.POST_NOTIFICATIONS)) missing.add(Manifest.permission.POST_NOTIFICATIONS);
        if (!missing.isEmpty()) {
            requestPermissions(missing.toArray(new String[0]), ASK_FIRST);
            return;
        }
        if (!Nearby.maySend(this)) {
            settings(R.string.nearby_no_notifications);
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && !Nearby.has(this, Manifest.permission.ACCESS_BACKGROUND_LOCATION)) {
            new AlertDialog.Builder(this)
                    .setTitle(R.string.nearby_always_title)
                    .setMessage(R.string.nearby_always_text)
                    .setPositiveButton(R.string.nearby_continue, (d, w) -> requestPermissions(new String[] {Manifest.permission.ACCESS_BACKGROUND_LOCATION}, ASK_ALWAYS))
                    .setNegativeButton(R.string.nearby_not_now, null)
                    .show();
            return;
        }
        turnOn();
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (results.length == 0) return; // interrupted, for example by turning the phone
        if (!Nearby.has(this, Manifest.permission.ACCESS_FINE_LOCATION)) settings(R.string.nearby_no_location);
        else if (request == ASK_ALWAYS && !Nearby.mayWatch(this)) settings(R.string.nearby_no_always);
        else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !Nearby.has(this, Manifest.permission.POST_NOTIFICATIONS)) settings(R.string.nearby_no_notifications);
        else next();
    }

    /** Android asks only twice; after that the phone's settings are the only way. */
    private void settings(int reason) {
        say(reason);
        main.setText(R.string.nearby_settings);
        main.setOnClickListener(v -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))));
    }

    @Override
    protected void onRestart() {
        super.onRestart();
        if (!busy) draw(); // back from the settings
    }

    private void turnOn() {
        busy = true;
        say(R.string.nearby_wait);
        Context app = getApplicationContext();
        Nearby.run(() -> {
            Nearby.Result result = Nearby.turnOn(app);
            runOnUiThread(() -> {
                busy = false;
                if (isDestroyed()) return;
                draw();
                if (result == Nearby.Result.NO_NETWORK) say(R.string.nearby_no_network);
                else if (result == Nearby.Result.NO_LOCATION) say(R.string.nearby_location_off);
                else if (result == Nearby.Result.FAILED) say(R.string.nearby_failed);
            });
        });
    }

    private void leave() {
        // Opened again, so that the site learns the new choice.
        if (fromSite) startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Nearby.HOST + "/alerts"), this, MainActivity.class));
        setResult(RESULT_OK);
        finish();
    }
}
