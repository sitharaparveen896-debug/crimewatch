-- Optional map pin chosen by the reporter, rounded to about 100 m by the app.
ALTER TABLE "Report" ADD COLUMN "pinLat" DOUBLE PRECISION,
ADD COLUMN "pinLng" DOUBLE PRECISION;
