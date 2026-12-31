package app.vercel.crimewatch_two.twa;

import android.annotation.SuppressLint;
import android.app.Notification;

import com.google.androidbrowserhelper.locationdelegation.LocationDelegationExtraCommandHandler;
import com.google.androidbrowserhelper.trusted.DelegationService;

/** Shows the site's notifications as this app's own, and lets the site use the app's location permission. */
public final class SiteService extends DelegationService {
    @Override
    public void onCreate() {
        super.onCreate();
        registerExtraCommandHandler(new LocationDelegationExtraCommandHandler());
        // Notifications may have been allowed on the site a moment ago.
        SosNotice.show(getApplicationContext());
    }

    /** An SOS gets a siren. Notifications about an area get the colour and sound of its concern level; all others stay as they are. */
    @SuppressLint("MissingPermission") // the library checks that notifications are allowed
    @Override
    public boolean onNotifyNotificationWithChannel(String platformTag, int platformId, Notification notification, String channelName) {
        if (SosAlarm.isSos(platformTag) && SosAlarm.show(getApplicationContext(), platformTag, platformId, notification)) return true;
        return Nearby.tellFromSite(getApplicationContext(), platformTag) || super.onNotifyNotificationWithChannel(platformTag, platformId, notification, channelName);
    }
}
