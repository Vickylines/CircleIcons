package com.yusd.circleicons.probe;

import android.app.Activity;
import android.app.Instrumentation;
import android.app.Notification;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.AdaptiveIconDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Bundle;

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
        result.putString("resources", "PASS");
        finish(Activity.RESULT_OK, result);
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
