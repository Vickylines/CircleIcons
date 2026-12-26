package com.yusd.circleicons;

import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Rect;
import android.graphics.drawable.AdaptiveIconDrawable;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.InsetDrawable;

/** Promotes legacy artwork into Android's own adaptive-icon rendering pipeline. */
public final class CircleNormalizer {
    private static final int SIZE = LauncherPlan.SIZE;

    public static Drawable adapt(Drawable original) {
        if (original instanceof AdaptiveIconDrawable || DrawableRasterizer.isDynamic(original)) return original;

        Bitmap image = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);
        int width = original.getIntrinsicWidth();
        int height = original.getIntrinsicHeight();
        float aspect = width > 0 && height > 0 ? (float) width / height : 1f;
        int drawWidth = aspect > 1 ? SIZE : Math.round(SIZE * aspect);
        int drawHeight = aspect > 1 ? Math.round(SIZE / aspect) : SIZE;
        DrawableRasterizer.draw(original, new Canvas(image),
                new Rect((SIZE - drawWidth) / 2, (SIZE - drawHeight) / 2,
                        (SIZE + drawWidth) / 2, (SIZE + drawHeight) / 2));

        int[] pixels = new int[SIZE * SIZE];
        image.getPixels(pixels, 0, SIZE, 0, 0, SIZE, SIZE);
        LauncherPlan plan = LauncherPlan.prepare(pixels);
        if (plan == null) {
            image.recycle();
            return original;
        }

        Drawable background = plan.gradient() ? gradient(plan) : new ColorDrawable(plan.base);
        if (plan.widthFraction == 0) {
            image.recycle();
            return new AdaptiveIconDrawable(background, new ColorDrawable(Color.TRANSPARENT));
        }
        if (plan.plate) image.setPixels(pixels, 0, SIZE, 0, 0, SIZE, SIZE);
        Bitmap cropped = Bitmap.createBitmap(image, plan.left, plan.top, plan.width, plan.height);
        if (cropped != image) image.recycle();
        BitmapDrawable foreground = new BitmapDrawable(Resources.getSystem(), cropped);
        float layerExpansion = 1f + 2f * AdaptiveIconDrawable.getExtraInsetFraction();
        float insetX = (1f - plan.widthFraction / layerExpansion) / 2f;
        float insetY = (1f - plan.heightFraction / layerExpansion) / 2f;
        return new AdaptiveIconDrawable(background,
                new InsetDrawable(foreground, insetX, insetY, insetX, insetY));
    }

    private static Drawable gradient(LauncherPlan plan) {
        int n = 64;
        int[] ramp = plan.ramp(n, AdaptiveIconDrawable.getExtraInsetFraction());
        Bitmap image = Bitmap.createBitmap(ramp, n, n, Bitmap.Config.ARGB_8888);
        return new BitmapDrawable(Resources.getSystem(), image);
    }
}
