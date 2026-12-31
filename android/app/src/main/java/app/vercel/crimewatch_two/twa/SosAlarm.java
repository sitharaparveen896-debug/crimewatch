package app.vercel.crimewatch_two.twa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.net.Uri;

import java.util.regex.Pattern;

/** Somebody pressed SOS: on the phones of staff and trusted contacts a siren that repeats until the notification is looked at. */
final class SosAlarm {
    private static final String CHANNEL = "sos_alarm";
    /** The site's tag, see pushSos in lib/push/index.ts. */
    private static final Pattern TAG = Pattern.compile("sos-[\\w-]{22}$");

    private SosAlarm() {}

    static boolean isSos(String tag) {
        return tag != null && TAG.matcher(tag).find();
    }

    /** Shows the site's notification with the siren. False when this kind is switched off. */
    static boolean show(Context c, String tag, int id, Notification from) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        NotificationChannel channel = new NotificationChannel(CHANNEL, c.getString(R.string.sos_alarm), NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription(c.getString(R.string.sos_alarm_about));
        channel.setSound(
                Uri.parse("android.resource://" + c.getPackageName() + "/raw/nearby_critical"),
                // As an alarm, so that it is heard when only the ringer is silent.
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        channel.enableVibration(true);
        channel.setVibrationPattern(new long[] {0, 600, 200, 600, 200, 1000});
        channel.enableLights(true);
        channel.setLightColor(c.getColor(R.color.sos));
        manager.createNotificationChannel(channel);
        if (!manager.areNotificationsEnabled() || manager.getNotificationChannel(CHANNEL).getImportance() == NotificationManager.IMPORTANCE_NONE) return false;

        CharSequence title = from.extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence text = from.extras.getCharSequence(Notification.EXTRA_TEXT);
        PendingIntent open = from.contentIntent != null ? from.contentIntent : PendingIntent.getActivity(c, 5, new Intent(Intent.ACTION_VIEW, Uri.parse(Nearby.HOST + "/sos"), c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(c.getColor(R.color.sos))
                .setContentTitle(title == null ? c.getString(R.string.sos_title) : title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setCategory(Notification.CATEGORY_ALARM)
                .setContentIntent(open)
                .setDeleteIntent(from.deleteIntent)
                .setAutoCancel(true)
                .build();
        n.flags |= Notification.FLAG_INSISTENT; // repeats the siren
        manager.notify(tag, id, n);
        return true;
    }
}