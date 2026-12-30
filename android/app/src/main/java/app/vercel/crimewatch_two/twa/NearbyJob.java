package app.vercel.crimewatch_two.twa;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Twice a day: new texts for the areas, and watching them again. */
public final class NearbyJob extends JobService {
    @Override
    public boolean onStartJob(JobParameters params) {
        SosNotice.show(getApplicationContext());
        Nearby.run(() -> {
            try {
                Nearby.refresh(getApplicationContext());
            } finally {
                jobFinished(params, false);
            }
        });
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return false;
    }
}
