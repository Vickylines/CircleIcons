package com.yusd.circleicons;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;

import com.yusd.circleicons.IconAsset.Density;
import com.yusd.circleicons.lab.R;

import java.util.function.Consumer;

/** One selector per Android density. A line marks a difference, a tick marks an applied fix. */
final class DensityPicker extends LinearLayout {
    private final Step[] buttons = new Step[Density.values().length];

    public DensityPicker(Context context) {
        super(context);
        setId(R.id.densities);
        setOrientation(HORIZONTAL);
        setLayoutDirection(LAYOUT_DIRECTION_LTR);
        setBaselineAligned(false);
        setBackgroundResource(R.drawable.density_track);
        for (Density d : Density.values()) {
            Step button = buttons[d.ordinal()] = new Step(context, d);
            addView(button, new LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f));
        }
    }

    void onSelect(Consumer<Density> select) {
        for (Density d : Density.values()) buttons[d.ordinal()].setOnClickListener(v -> select.accept(d));
    }

    void update(IconReview review, NotificationChoices choices, boolean busy) {
        for (Density d : Density.values()) {
            Step button = buttons[d.ordinal()];
            GlyphProof proof = review.notifications.get(d).proof;
            boolean used = choices.used(d);
            button.difference = !proof.before.intact();
            button.used = used;
            button.setSelected(choices.current == d);
            button.setEnabled(!busy);
            int caption = used ? R.string.applied : proof.improved() ? R.string.suggestion
                    : button.difference ? R.string.difference : R.string.consistent;
            button.setContentDescription(getResources().getString(R.string.density_status,
                    d.side, d.directory, getResources().getString(caption)));
            button.invalidate();
        }
    }

    private static final class Step extends Button {
        private final float unit;
        private final Paint marker = new Paint(Paint.ANTI_ALIAS_FLAG);
        boolean difference, used;

        Step(Context context, Density d) {
            super(context, null, android.R.attr.borderlessButtonStyle);
            unit = getResources().getDisplayMetrics().density;
            setBackgroundResource(R.drawable.density_step);
            setTextColor(context.getColorStateList(R.color.density_text));
            setAllCaps(false);
            int label = getResources().getConfiguration().fontScale > 1.35f
                    ? R.string.short_width : R.string.pixel_width;
            setText(getResources().getString(label, d.side));
            setTextSize(13);
            setGravity(Gravity.CENTER);
            setPadding(0, 0, 0, 0);
            setMinHeight(Math.round(48 * unit));
            setMinimumHeight(Math.round(48 * unit));
            setStateListAnimator(null);
            marker.setStrokeCap(Paint.Cap.ROUND);
            marker.setStrokeWidth(2 * unit);
        }

        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            if (!difference) return;
            marker.setColor(isSelected() || used ? getCurrentTextColor() : getContext().getColor(R.color.attention));
            float x = getWidth() / 2f, y = getHeight() - 7 * unit;
            if (used) {
                canvas.drawLine(x - 4 * unit, y, x - unit, y + 2 * unit, marker);
                canvas.drawLine(x - unit, y + 2 * unit, x + 4 * unit, y - 3 * unit, marker);
            } else {
                canvas.drawLine(x - 6 * unit, y, x + 6 * unit, y, marker);
            }
        }
    }
}
