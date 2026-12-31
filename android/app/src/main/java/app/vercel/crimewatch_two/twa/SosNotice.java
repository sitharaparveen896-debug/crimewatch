package app.vercel.crimewatch_two.twa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

/**
 * The SOS button that stays in the notification bar, also on the lock screen. It makes no sound.
 * One press opens the site with ?sos=1, which sends the alert by itself after 3 seconds.
 * From Android 14 on a person can swipe any notification away; then it is put back at once. It can be
 * switched off in the phone's settings, under the notifications of this app.
 */
final class SosNotice {
    private static final String CHANNEL = "sos";
    private static final int ID = 112;

    private SosNotice() {}

    /** Safe to call at any time: an existing one is only renewed. */
    static void show(Context c) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        // Default importance keeps it among the main notifications, not in the folded "silent" group.
        NotificationChannel channel = new NotificationChannel(CHANNEL, c.getString(R.string.sos_channel), NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription(c.getString(R.string.sos_channel_about));
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setShowBadge(false);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
        if (!manager.areNotificationsEnabled()) return;

        PendingIntent sos = open(c, 1, "/?sos=1");
        PendingIntent call = PendingIntent.getActivity(c, 2, new Intent(Intent.ACTION_DIAL, Uri.parse("tel:112")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        RemoteViews small = new RemoteViews(c.getPackageName(), R.layout.sos_small);
        small.setOnClickPendingIntent(R.id.sos, sos);
        RemoteViews big = new RemoteViews(c.getPackageName(), R.layout.sos_big);
        big.setOnClickPendingIntent(R.id.sos, sos);
        big.setOnClickPendingIntent(R.id.call, call);
        big.setOnClickPendingIntent(R.id.walk, open(c, 3, "/walk"));

        Intent again = new Intent(c, NearbyReceiver.class).setAction(NearbyReceiver.SOS_SWIPED);
        Notification n = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(c.getColor(R.color.sos))
                .setContentTitle(c.getString(R.string.sos_title))
                .setContentText(c.getString(R.string.sos_text))
                .setStyle(new Notification.DecoratedCustomViewStyle())
                .setCustomContentView(small)
                .setCustomBigContentView(big)
                .setCategory(Notification.CATEGORY_SERVICE)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setGroup(CHANNEL) // never folded together with the area alerts
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setContentIntent(sos)
                .setDeleteIntent(PendingIntent.getBroadcast(c, 4, again, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
                .build();
        manager.notify(ID, n);
    }

    private static PendingIntent open(Context c, int request, String path) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(Nearby.HOST + path), c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, request, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
