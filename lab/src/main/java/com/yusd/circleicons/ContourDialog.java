package com.yusd.circleicons;

import android.app.Dialog;
import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.ColorDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.TextView;

import com.yusd.circleicons.lab.R;

import static android.view.ViewGroup.LayoutParams.MATCH_PARENT;
import static android.view.ViewGroup.LayoutParams.WRAP_CONTENT;

/** The preview moves independently of the chosen notification asset. */
final class ContourDialog extends Dialog {
    private final Context owner;
    private final LabViews ui;
    private final LinearLayout panel;
    private final TextView status;
    private final Button export;
    private final boolean wide;
    private int threshold;

    ContourDialog(Context owner, int side, int threshold, Runnable download) {
        super(owner);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        this.owner = owner;
        this.threshold = threshold;
        ui = new LabViews(owner);
        Configuration config = owner.getResources().getConfiguration();
        wide = config.screenWidthDp >= 700 && config.fontScale <= 1.2f;
        boolean large = config.fontScale > 1.3f;
        int inset = ui.dp(config.screenWidthDp < 360 ? 12 : 18);
        LinearLayout root = ui.vertical();
        root.setId(R.id.contour_root);
        root.setPadding(inset, ui.dp(5), inset, ui.dp(10));
        root.setBackground(ui.shape(ui.surface, 22, 0));
        String title = owner.getString(R.string.contour_title, side);
        setTitle(title);
        LinearLayout heading = ui.horizontal();
        heading.addView(ui.label(title, large ? 15 : 20, ui.ink, true), ui.weighted());
        Button close = ui.button(R.string.pixel_close, ui.primary, Color.TRANSPARENT);
        close.setId(R.id.contour_close);
        close.setOnClickListener(v -> dismiss());
        heading.addView(close);
        ui.add(root, heading, 0);

        ScrollView scroll = new ScrollView(owner);
        scroll.setId(R.id.contour_scroll);
        scroll.setVerticalScrollBarEnabled(false);
        root.addView(scroll, new LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, 1f));
        LinearLayout body = ui.vertical();
        scroll.addView(body, MATCH_PARENT, WRAP_CONTENT);
        panel = wide ? ui.horizontal() : ui.vertical();
        panel.setBaselineAligned(false);
        ui.add(body, panel, 5);
        LinearLayout actions = large ? ui.vertical() : ui.horizontal();
        status = ui.label(owner.getString(R.string.loading_label), 13, ui.secondary, false);
        status.setId(R.id.contour_note);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        export = ui.button(R.string.contour_export, ui.primary, ui.tint);
        export.setId(R.id.contour_save);
        export.setEnabled(false);
        export.setOnClickListener(v -> download.run());
        if (large) {
            ui.add(actions, status, 0);
            ui.add(actions, export, 6);
        } else {
            actions.addView(status, ui.weighted());
            actions.addView(export);
        }
        ui.add(body, actions, 12);
        setContentView(root);
        getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        getWindow().setLayout(ui.dp(Math.min(wide ? 900 : 550, config.screenWidthDp - 20)), WRAP_CONTENT);
    }

    int threshold() {
        return threshold;
    }

    void feedback(int message, boolean busy) {
        export.setEnabled(!busy && panel.getChildCount() > 0);
        int note = message == R.string.contour_saved || message == R.string.saving || message == R.string.bad_output
                ? message : R.string.contour_hint;
        status.setText(note);
    }

    private TextView caption(int id, int color) {
        TextView text = ui.label("", 13, color, false);
        text.setPadding(ui.dp(2), 0, ui.dp(2), 0);
        text.setId(id);
        text.setGravity(Gravity.CENTER);
        return text;
    }

    private Button step(int label, int meaning, int id) {
        Button button = ui.button(label, ui.primary, Color.TRANSPARENT);
        button.setId(id);
        button.setContentDescription(owner.getString(meaning));
        button.setPadding(ui.dp(2), ui.dp(2), ui.dp(2), ui.dp(2));
        return button;
    }

    void showScale(ContourScale scale) {
        if (!isShowing()) return;
        boolean changed = scale.after != scale.before;
        ContourScale.Layer[] layers = {scale.master, scale.before, scale.after};
        int[] titles = {R.string.contour_master, R.string.contour_before,
                changed ? R.string.contour_fixed : R.string.contour_retained};
        int[] images = {R.id.contour_master, R.id.contour_before, R.id.contour_after};
        int[] parts = {R.id.contour_master_parts, R.id.contour_before_parts, R.id.contour_after_parts};
        int[] holes = {R.id.contour_master_holes, R.id.contour_before_holes, R.id.contour_after_holes};

        LinearLayout stage = ui.vertical();
        stage.setBackground(ui.shape(0xff1c2a30, 16, 0));
        stage.setPadding(0, ui.dp(12), 0, ui.dp(12));
        LinearLayout names = ui.horizontal(), art = ui.horizontal(), strokes = ui.horizontal(), gaps = ui.horizontal();
        for (LinearLayout row : new LinearLayout[]{names, art, strokes, gaps}) {
            row.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
            row.setBaselineAligned(false);
            ui.add(stage, row, row == art || row == strokes ? 6 : 0);
        }
        Mask[] masks = new Mask[3];
        TextView[] lines = new TextView[3], voids = new TextView[3];
        for (int i = 0; i < 3; i++) {
            TextView name = ui.label(owner.getString(titles[i]), 13, Color.WHITE, true);
            name.setGravity(Gravity.CENTER);
            names.addView(name, ui.weighted());
            masks[i] = new Mask(layers[i]);
            masks[i].setId(images[i]);
            art.addView(masks[i], ui.weighted());
            lines[i] = caption(parts[i], 0xffb5ecd6);
            strokes.addView(lines[i], ui.weighted());
            voids[i] = caption(holes[i], 0xffb5ecd6);
            gaps.addView(voids[i], ui.weighted());
        }
        LinearLayout controls = ui.vertical();
        if (wide) {
            panel.addView(stage, ui.weighted());
            LinearLayout.LayoutParams gap = ui.weighted();
            gap.setMarginStart(ui.dp(16));
            panel.addView(controls, gap);
        } else {
            ui.add(panel, stage, 0);
            ui.add(panel, controls, 10);
        }
        TextView level = ui.label("", 18, ui.ink, true);
        level.setId(R.id.contour_level);
        level.setGravity(Gravity.CENTER);
        ui.add(controls, level, 2);
        SeekBar bar = ruler(scale);
        // AbsSeekBar derives wrap_content height from the framework track.
        // Our two-band track is drawn separately, so reserve its touch area.
        controls.addView(bar, MATCH_PARENT, ui.dp(58));
        LinearLayout actions = ui.horizontal();
        actions.setBaselineAligned(false);
        Button back = step(R.string.contour_prev, R.string.contour_jump_back, R.id.contour_prev);
        Button reset = step(R.string.contour_reset, R.string.contour_reset, R.id.contour_reset);
        Button next = step(R.string.contour_next, R.string.contour_jump_next, R.id.contour_next);
        reset.setBackground(ui.touch(ui.tint, 24, 0));
        back.setOnClickListener(v -> bar.setProgress(scale.first(threshold) - 1));
        reset.setOnClickListener(v -> bar.setProgress(ContourScale.NORMAL));
        next.setOnClickListener(v -> bar.setProgress(scale.last(threshold) + 1));
        actions.addView(back, ui.weighted());
        actions.addView(reset, new LinearLayout.LayoutParams(0, WRAP_CONTENT, 1.4f));
        actions.addView(next, ui.weighted());
        ui.add(controls, actions, 0);
        TextView report = ui.label("", 14, ui.ink, true);
        report.setId(R.id.contour_info);
        report.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        ui.add(controls, report, 10);
        ui.add(controls, ui.label(owner.getString(R.string.contour_legend), 13, ui.secondary, false), 5);

        SeekBar.OnSeekBarChangeListener listener = new SeekBar.OnSeekBarChangeListener() {
            @Override public void onStartTrackingTouch(SeekBar seek) { }
            @Override public void onStopTrackingTouch(SeekBar seek) { }

            @Override public void onProgressChanged(SeekBar seek, int value, boolean user) {
                threshold = value;
                level.setText(owner.getString(R.string.contour_level, value));
                for (int i = 0; i < 3; i++) {
                    masks[i].update(value);
                    lines[i].setText(owner.getString(R.string.contour_parts, layers[i].parts(value)));
                    voids[i].setText(owner.getString(R.string.contour_holes, layers[i].holes(value)));
                }
                int low = scale.first(value), high = scale.last(value);
                enable(back, low > 1);
                enable(next, high < ContourScale.LAST);
                boolean raw = scale.before.matches(scale.master, value);
                boolean fixed = scale.after.matches(scale.master, value);
                String verdict = raw == fixed ? owner.getString(raw ? R.string.contour_both : R.string.contour_none)
                        : owner.getString(R.string.contour_only, owner.getString(titles[raw ? 1 : 2]));
                String text = low == high ? owner.getString(R.string.contour_at, low, verdict)
                        : owner.getString(R.string.contour_interval, low, high, verdict);
                if (!text.contentEquals(report.getText())) report.setText(text);
            }
        };
        bar.setProgress(threshold);
        bar.setOnSeekBarChangeListener(listener);
        listener.onProgressChanged(bar, threshold, false);
        feedback(0, false);
    }

    private static void enable(Button button, boolean enabled) {
        button.setEnabled(enabled);
        button.setAlpha(enabled ? 1f : .5f);
    }

    private SeekBar ruler(ContourScale scale) {
        ContourStrip strip = new ContourStrip(scale, ui);
        SeekBar bar = new SeekBar(owner) {
            @Override protected synchronized void onDraw(Canvas canvas) {
                int mid = getHeight() / 2;
                strip.setBounds(getPaddingLeft(), mid - ui.dp(15), getWidth() - getPaddingRight(), mid + ui.dp(15));
                strip.draw(canvas);
                super.onDraw(canvas);
            }
        };
        bar.setId(R.id.contour_seek);
        bar.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        bar.setMin(1);
        bar.setMax(ContourScale.LAST);
        bar.setKeyProgressIncrement(1);
        bar.setSaveEnabled(false);
        bar.setContentDescription(owner.getString(R.string.contour_range));
        bar.setProgressDrawable(new ColorDrawable(Color.TRANSPARENT));
        bar.setThumbTintList(null);
        bar.setThumb(new BitmapDrawable(owner.getResources(), ContourStrip.marker(ui)));
        bar.setPadding(ui.dp(12), 0, ui.dp(12), 0);
        bar.setThumbOffset(ui.dp(12));
        return bar;
    }

    /** Retain the backing pixels while the user drags the thumb. */
    private final class Mask extends View {
        final ContourScale.Layer plane;
        final Bitmap bitmap;
        final int[] pixels;
        final Paint ink = new Paint();
        final Rect bounds = new Rect();

        Mask(ContourScale.Layer plane) {
            super(owner);
            this.plane = plane;
            bitmap = Bitmap.createBitmap(plane.side, plane.side, Bitmap.Config.ARGB_8888);
            pixels = new int[plane.alpha.length];
            ink.setFilterBitmap(false);
            setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        void update(int level) {
            for (int i = 0; i < pixels.length; i++)
                pixels[i] = (plane.alpha[i] & 255) >= level ? Color.WHITE : 0;
            bitmap.setPixels(pixels, 0, plane.side, 0, 0, plane.side, plane.side);
            invalidate();
        }

        @Override protected void onMeasure(int w, int h) {
            int width = MeasureSpec.getSize(w);
            setMeasuredDimension(width, Math.min(ui.dp(156), width - width / 8));
        }

        @Override protected void onDraw(Canvas canvas) {
            int left = (getWidth() - getHeight()) / 2;
            bounds.set(left, 0, left + getHeight(), getHeight());
            canvas.drawBitmap(bitmap, null, bounds, ink);
        }
    }
}
