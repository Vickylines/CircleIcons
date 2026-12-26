package com.yusd.circleicons.probe;

import android.app.Activity;
import android.app.Instrumentation;
import android.app.Notification;
import android.content.Context;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.drawable.AdaptiveIconDrawable;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Bundle;
import java.io.IOException;
import java.io.InputStream;

/** Exercises the downloaded resources as an independent application, without posting a notification. */
public final class PackCheck extends Instrumentation {
    @Override public void onCreate(Bundle options) {
        super.onCreate(options);
        start();
    }

    @Override public void onStart() {
        Context context = getTargetContext();
        Bundle result = new Bundle();
        Drawable launcher = context.getDrawable(R.mipmap.ic_ci_launcher);
        result.putInt("launcher", coverage(launcher, "launcher", 35, 100));
        if (Build.VERSION.SDK_INT >= 26) {
            AdaptiveIconDrawable layers = (AdaptiveIconDrawable) launcher;
            result.putInt("background", coverage(layers.getBackground(), "background", 100, 100));
            result.putInt("foreground", coverage(layers.getForeground(), "foreground", 1, 85));
            if (Build.VERSION.SDK_INT >= 33)
                result.putInt("monochrome", coverage(layers.getMonochrome(), "monochrome", 1, 85));
        }
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(context, "icons") : new Notification.Builder(context);
        Notification notification = builder.setSmallIcon(R.drawable.ic_ci_notification).build();
        Drawable status = notification.getSmallIcon().loadDrawable(context);
        result.putInt("notification", coverage(status, "notification", 1, 80));
        result.putInt("matchedAlphaPixels", checkDensities(context));
        result.putString("resources", "PASS");
        finish(Activity.RESULT_OK, result);
    }

    // AAPT can transcode PNGs. Compare decoded pixels after real resource selection
    // with the exact files from the download, held as assets only by this probe.
    private static int checkDensities(Context context) {
        int matched = 0;
        int density = 160;
        for (String label : new String[]{"mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"}) {
            Configuration config = new Configuration(context.getResources().getConfiguration());
            config.densityDpi = density;
            Resources resources = context.createConfigurationContext(config).getResources();
            Bitmap actual = ((BitmapDrawable) resources.getDrawable(R.drawable.ic_ci_notification, null)).getBitmap();
            String path = "res/drawable-" + label + "/ic_ci_notification.png";
            try (InputStream file = context.getAssets().open(path)) {
                Bitmap expected = BitmapFactory.decodeStream(file);
                int side = 24 * density / 160;
                if (expected.getWidth() != side || expected.getHeight() != side
                        || actual.getWidth() != side || actual.getHeight() != side)
                    throw new AssertionError(label + " density mismatch, loaded " + actual.getWidth());
                for (int y = 0; y < side; y++) {
                    for (int x = 0; x < side; x++) {
                        if ((actual.getPixel(x, y) >>> 24) != (expected.getPixel(x, y) >>> 24))
                            throw new AssertionError(label + " alpha mismatch at " + x + "," + y);
                        matched++;
                    }
                }
                expected.recycle();
            } catch (IOException error) {
                throw new AssertionError(error);
            }
            density += density < 320 ? 80 : 160;
        }
        return matched;
    }

    private static int coverage(Drawable icon, String label, int lower, int upper) {
        int size = 192;
        Bitmap image = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        icon.setBounds(0, 0, size, size);
        icon.draw(new Canvas(image));
        int[] colors = new int[size * size];
        image.getPixels(colors, 0, size, 0, 0, size, size);
        image.recycle();
        long total = 0;
        for (int color : colors) total += color >>> 24;
        int percent = Math.round(100f * total / (255 * colors.length));
        if (percent < lower || percent > upper)
            throw new AssertionError(label + " coverage was " + percent + "%");
        return percent;
    }
}
