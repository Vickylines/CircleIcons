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
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Exercises the downloaded resources as an independent application, without posting a notification. */
public final class PackCheck extends Instrumentation {
    private final List<String> coverageIssues = new ArrayList<>();

    @Override public void onCreate(Bundle options) {
        super.onCreate(options);
        start();
    }

    static final class Icon {
        final String stem;
        final int launcher;
        final int notification;

        Icon(String stem, int launcher, int notification) {
            this.stem = stem;
            this.launcher = launcher;
            this.notification = notification;
        }
    }

    @Override public void onStart() {
        Context context = getTargetContext();
        int alphaPixels = 0, layerPixels = 0;
        for (Icon icon : BuildConfig.ICONS) {
            layerPixels += checkLauncher(context, icon);
            alphaPixels += checkNotification(context, icon);
        }
        Bundle result = new Bundle();
        result.putInt("icons", BuildConfig.ICONS.length);
        result.putInt("matchedAlphaPixels", alphaPixels);
        result.putInt("matchedLayerPixels", layerPixels);
        if (coverageIssues.isEmpty()) {
            result.putString("resources", "PASS");
            finish(Activity.RESULT_OK, result);
        } else {
            result.putString("resources", "COVERAGE");
            result.putString("coverage", android.text.TextUtils.join(", ", coverageIssues));
            finish(Activity.RESULT_CANCELED, result);
        }
    }

    private int checkLauncher(Context context, Icon icon) {
        Drawable launcher = context.getDrawable(icon.launcher);
        coverage(launcher, icon.stem + " launcher", 35, 100);
        if (Build.VERSION.SDK_INT < 26) return 0;
        AdaptiveIconDrawable layers = (AdaptiveIconDrawable) launcher;
        String prefix = "res/drawable-nodpi/" + icon.stem;
        int matched = compare(context, layers.getBackground(), prefix + "_background.png", 432, false)
                + compare(context, layers.getForeground(), prefix + "_foreground.png", 432, false);
        coverage(layers.getBackground(), icon.stem + " background", 100, 100);
        coverage(layers.getForeground(), icon.stem + " foreground", 1, 85);
        if (Build.VERSION.SDK_INT >= 33) {
            matched += compare(context, layers.getMonochrome(), prefix + "_themed.png", 432, false);
            coverage(layers.getMonochrome(), icon.stem + " monochrome", 1, 85);
        }
        return matched;
    }

    private int checkNotification(Context context, Icon icon) {
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(context, "icons") : new Notification.Builder(context);
        Notification notification = builder.setSmallIcon(icon.notification).build();
        Drawable status = notification.getSmallIcon().loadDrawable(context);
        coverage(status, icon.stem + " notification", 1, 80);

        int matched = 0;
        int density = 160;
        for (String label : new String[]{"mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"}) {
            Configuration config = new Configuration(context.getResources().getConfiguration());
            config.densityDpi = density;
            Resources resources = context.createConfigurationContext(config).getResources();
            String path = "res/drawable-" + label + "/ic_" + icon.stem + "_notification.png";
            matched += compare(context, resources.getDrawable(icon.notification, null), path, 24 * density / 160, true);
            density += density < 320 ? 80 : 160;
        }
        return matched;
    }

    // AAPT may re-encode PNGs. Read the selected ARGB pixels in bulk, then
    // compare with the original PNGs kept as assets only by this test application.
    private static int compare(Context context, Drawable selected, String path, int side, boolean alphaOnly) {
        Bitmap actual = ((BitmapDrawable) selected).getBitmap();
        try (InputStream file = context.getAssets().open(path)) {
            Bitmap source = BitmapFactory.decodeStream(file);
            if (source.getWidth() != side || source.getHeight() != side
                    || actual.getWidth() != side || actual.getHeight() != side)
                throw new AssertionError(path + " size mismatch: " + actual.getWidth());
            int[] packed = new int[side * side];
            int[] original = new int[side * side];
            source.getPixels(original, 0, side, 0, 0, side, side);
            actual.getPixels(packed, 0, side, 0, 0, side, side);
            source.recycle();
            int channels = alphaOnly ? 0xff000000 : 0xffffffff;
            for (int i = 0; i < original.length; i++) {
                if (((packed[i] ^ original[i]) & channels) != 0)
                    throw new AssertionError(path + " pixel mismatch at " + (i % side) + "," + (i / side));
            }
            return original.length;
        } catch (IOException error) {
            throw new AssertionError(error);
        }
    }

    private void coverage(Drawable icon, String label, int lower, int upper) {
        int size = 192;
        Bitmap image = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        icon.setBounds(0, 0, size, size);
        icon.draw(new Canvas(image));
        int[] colors = new int[size * size];
        image.getPixels(colors, 0, size, 0, 0, size, size);
        image.recycle();
        long total = 0;
        for (int color : colors) total += color >>> 24;
        float percentage = 100f * total / (255 * colors.length);
        int rounded = Math.round(percentage);
        if (rounded < lower || rounded > upper) {
            coverageIssues.add(String.format(Locale.ROOT, "%s %.3f%% (rounded target %d..%d%%)",
                    label, percentage, lower, upper));
        }
    }
}
