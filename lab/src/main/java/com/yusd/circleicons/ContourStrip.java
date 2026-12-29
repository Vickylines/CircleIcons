package com.yusd.circleicons;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.Drawable;

/** Two patterned bands behind a standard SeekBar. The rows span levels 1 to 255. */
final class ContourStrip extends Drawable {
    private final ContourScale scale;
    private final Paint paint = new Paint();
    private final int unit;
    private int opacity = 255;

    ContourStrip(ContourScale scale, LabViews ui) {
        this.scale = scale;
        unit = ui.dp(2);
    }

    @Override public void draw(Canvas canvas) {
        Rect bounds = getBounds();
        int center = bounds.centerY();
        band(canvas, scale.before, bounds.top, center - unit);
        band(canvas, scale.after, center + unit, bounds.bottom);
    }

    private void band(Canvas canvas, ContourScale.Layer image, int top, int bottom) {
        Rect bounds = getBounds();
        int first = 1;
        while (first <= ContourScale.LAST) {
            boolean match = image.matches(scale.master, first);
            int end = first + 1;
            while (end <= ContourScale.LAST && image.matches(scale.master, end) == match) end++;
            int left = bounds.left + (first - 1) * bounds.width() / ContourScale.LAST;
            int right = bounds.left + (end - 1) * bounds.width() / ContourScale.LAST;
            paint.setColor(match ? 0xff187165 : 0xfff3c58d);
            paint.setAlpha(opacity);
            canvas.drawRect(left, top, right, bottom, paint);
            if (!match) {
                canvas.save();
                canvas.clipRect(left, top, right, bottom);
                paint.setColor(0xff8a4718);
                paint.setAlpha(opacity);
                paint.setStrokeWidth(unit * .55f);
                for (int x = left; x < right + bottom - top; x += 4 * unit)
                    canvas.drawLine(x, top, x - (bottom - top), bottom, paint);
                canvas.restore();
            }
            first = end;
        }
    }

    @Override public void setAlpha(int alpha) { opacity = alpha; }
    @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }

    /** A thin marker keeps the two adjacent ranges visible at a transition. */
    static Bitmap marker(LabViews ui) {
        Bitmap bitmap = Bitmap.createBitmap(ui.dp(24), ui.dp(44), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        float x = bitmap.getWidth() / 2f;
        for (int layer = 0; layer < 2; layer++) {
            paint.setColor(layer == 0 ? Color.WHITE : 0xff14292d);
            paint.setStrokeWidth(ui.dp(layer == 0 ? 5 : 2));
            canvas.drawLine(x, ui.dp(8), x, bitmap.getHeight() - ui.dp(2), paint);
            canvas.drawCircle(x, ui.dp(8), ui.dp(layer == 0 ? 8 : 6), paint);
        }
        return bitmap;
    }
}
