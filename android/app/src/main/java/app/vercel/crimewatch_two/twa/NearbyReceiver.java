package app.vercel.crimewatch_two.twa;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.location.Location;

import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofencingEvent;

import java.util.ArrayList;
import java.util.List;

/** Woken when the phone enters an area, when the SOS button is swiped away, and after a restart or app update. */
public final class NearbyReceiver extends BroadcastReceiver {
    static final String ENTERED = "app.vercel.crimewatch_two.twa.ENTERED";
    static final String SOS_SWIPED = "app.vercel.crimewatch_two.twa.SOS_SWIPED";

    @Override
    public void onReceive(Context context, Intent intent) {
        Context c = context.getApplicationContext();
        String action = intent.getAction();
        if (ENTERED.equals(action)) {
            GeofencingEvent event = GeofencingEvent.fromIntent(intent);
            if (event == null || event.hasError() || event.getGeofenceTransition() != Geofence.GEOFENCE_TRANSITION_ENTER || event.getTriggeringGeofences() == null) return;
            List<String> slugs = new ArrayList<>();
            for (Geofence g : event.getTriggeringGeofences()) slugs.add(g.getRequestId());
            Location at = event.getTriggeringLocation();
            if (at == null) return;
            later(() -> Nearby.tell(c, slugs, at.getLatitude(), at.getLongitude()));
        } else if (SOS_SWIPED.equals(action)) {
            SosNotice.show(c);
        } else if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            SosNotice.show(c);
            later(() -> Nearby.refresh(c));
        }
    }

    /** Keeps the app awake until the work is done; the downloads give up long before Android does. */
    private void later(Runnable work) {
        PendingResult pending = goAsync();
        Nearby.run(() -> {
            try {
                work.run();
            } finally {
                pending.finish();
            }
        });
    }
}
