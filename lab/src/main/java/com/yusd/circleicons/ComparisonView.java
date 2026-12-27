package com.yusd.circleicons;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.View;
import com.yusd.circleicons.lab.R;

/** Draws both versions at the same scale. The labels live in the native layout. */
final class ComparisonView extends View {
    static final int[] BACKGROUNDS = {0xff1c2a30, 0xfffafbf8, 0xff48447b};
    static final int[] FOREGROUNDS = {0xfff5fff9, 0xff112524, 0xffffd998};

    private final float unit;
    private boolean launcher;
    private final Paint art = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF bounds = new RectF();
    private Bitmap before, after, originalSmall;
    private int tone;
    private boolean review;
    private final Paint pixels = new Paint();
    private Paint filter;

    public ComparisonView(Context context) {
        super(context);
        unit = getResources().getDisplayMetrics().density;
        pixels.setFilterBitmap(false);
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeCap(Paint.Cap.ROUND);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    void setLauncher() {
        launcher = true;
    }

    void show(Bitmap first, Bitmap second, int theme, boolean checking) {
        before = first;
        after = second;
        review = checking;
        tone = theme;
        filter = IconPreview.tint(FOREGROUNDS[theme]);
        invalidate();
    }

    void showDetail(NotificationTile value) {
        originalSmall = value.original;
        show(value.marked, value.suggested, 0, true);
    }

    @Override protected void onDraw(Canvas canvas) {
        if (before == null) return;
        float width = getWidth(), y = getHeight() / 2f;
        float left = width * .25f, right = width * .75f;
        float side = Math.min(width * .32f, getHeight() * (launcher ? .76f : .54f));
        line.setColor(launcher ? getContext().getColor(R.color.primary) : FOREGROUNDS[tone]);
        if (review && !launcher) {
            // Integer nearest-neighbour zoom above the exact exported size.
            int small = originalSmall.getWidth();
            int space = Math.round(getHeight() - small - 10 * unit);
            int factor = Math.max(1, (int) (Math.min(width * .38f, space - 4 * unit) / small));
            side = factor * small;
            y = Math.round(space / 2f);
            float baseline = getHeight() - small / 2f - Math.round(3 * unit);
            draw(canvas, before, Math.round(left), y, side);
            draw(canvas, after, Math.round(right), y, side);
            draw(canvas, originalSmall, Math.round(left), baseline, small);
            draw(canvas, after, Math.round(right), baseline, small);
            return;
        }
        if (launcher && !review) {
            // The construction lines make transparent margins and the mask boundary visible.
            line.setAlpha(33);
            line.setStrokeWidth(unit);
            for (int sideIndex = 0; sideIndex < 2; sideIndex++) {
                float x = sideIndex == 0 ? left : right;
                canvas.drawCircle(x, y, side * .565f, line);
                canvas.drawLine(x - side * .63f, y, x + side * .63f, y, line);
                canvas.drawLine(x, y - side * .63f, x, y + side * .63f, line);
            }
        }
        line.setAlpha(156);
        line.setStrokeWidth(1.6f * unit);
        float x = width * .5f;
        canvas.drawLine(x - 9 * unit, y, x + 8 * unit, y, line);
        canvas.drawLine(x + 2 * unit, y - 6 * unit, x + 8 * unit, y, line);
        canvas.drawLine(x + 2 * unit, y + 6 * unit, x + 8 * unit, y, line);
        draw(canvas, before, left, y, side);
        draw(canvas, after, right, y, side);
    }

    private void draw(Canvas canvas, Bitmap image, float x, float y, float side) {
        bounds.set(x - side / 2, y - side / 2, x + side / 2, y + side / 2);
        canvas.drawBitmap(image, null, bounds, launcher ? art : review ? pixels : filter);
    }
}
