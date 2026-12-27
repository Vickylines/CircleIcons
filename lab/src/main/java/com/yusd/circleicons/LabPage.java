package com.yusd.circleicons;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.os.Build;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import com.yusd.circleicons.lab.R;

import static android.view.ViewGroup.LayoutParams.MATCH_PARENT;
import static android.view.ViewGroup.LayoutParams.WRAP_CONTENT;

/** Keeps exports within reach while the user compares sizes in a scrolling column. */
final class LabPage {
    final LinearLayout root, tools, display;
    final boolean shallow, stackControls, docked;
    final int sampleSize;
    private final LabViews ui;
    private final LinearLayout actions;

    LabPage(Context context, LabViews ui, int samples) {
        this.ui = ui;
        Configuration config = context.getResources().getConfiguration();
        boolean wide = config.screenWidthDp >= 720 && config.fontScale <= 1.25f;
        shallow = wide && config.screenHeightDp < 510;
        int margin = config.screenWidthDp < 365 || shallow ? 14 : 20;
        int content = config.screenWidthDp - 2 * margin;
        if (wide) content = (int) ((content - 24) * .46f);
        stackControls = content < 208 * config.fontScale;
        sampleSize = shallow ? 48 : Math.max(48, Math.min(56, content / samples));
        docked = !wide && config.screenHeightDp >= 540 && content >= 284 * config.fontScale;

        root = ui.vertical();
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
        }
        ScrollView scroll = new ScrollView(context);
        scroll.setId(R.id.lab_scroll);
        scroll.setFillViewport(true);
        root.addView(scroll, new LinearLayout.LayoutParams(MATCH_PARENT, 0, 1));
        LinearLayout body = bounded(context, wide ? 1060 : 600);
        body.setOrientation(wide ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        body.setBaselineAligned(false);
        int inset = ui.dp(margin);
        body.setPadding(inset, ui.dp(shallow ? 6 : 12), inset, ui.dp(docked || shallow ? 10 : 18));
        FrameLayout frame = new FrameLayout(context);
        frame.addView(body, centered());
        scroll.addView(frame, new ScrollView.LayoutParams(MATCH_PARENT, WRAP_CONTENT));

        if (wide) {
            tools = ui.vertical();
            display = ui.vertical();
            body.addView(tools, new LinearLayout.LayoutParams(0, WRAP_CONTENT, .46f));
            LinearLayout.LayoutParams column = new LinearLayout.LayoutParams(0, WRAP_CONTENT, .54f);
            column.setMarginStart(ui.dp(24));
            body.addView(display, column);
        } else {
            tools = display = body;
        }

        if (docked) {
            FrameLayout footer = new FrameLayout(context);
            footer.setId(R.id.export_bar);
            footer.setBackgroundColor(ui.surface);
            View line = new View(context);
            line.setBackgroundColor(context.getColor(R.color.line));
            footer.addView(line, MATCH_PARENT, ui.dp(1));
            actions = bounded(context, 600);
            actions.setOrientation(LinearLayout.VERTICAL);
            actions.setPadding(inset, ui.dp(10), inset, ui.dp(9));
            footer.addView(actions, centered());
            root.addView(footer, MATCH_PARENT, WRAP_CONTENT);
        } else {
            actions = tools;
        }
    }

    private FrameLayout.LayoutParams centered() {
        return new FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.CENTER_HORIZONTAL);
    }

    // Cutouts and side bars may narrow the usable window independently of screenWidthDp.
    private LinearLayout bounded(Context context, int limit) {
        return new LinearLayout(context) {
            @Override protected void onMeasure(int widthSpec, int heightSpec) {
                int available = Math.min(MeasureSpec.getSize(widthSpec), ui.dp(limit));
                super.onMeasure(MeasureSpec.makeMeasureSpec(available, MeasureSpec.EXACTLY), heightSpec);
            }
        };
    }

    void addExports(Button launcher, Button glyph, Button pack, TextView feedback) {
        if (docked) {
            LinearLayout row = ui.horizontal();
            row.setBaselineAligned(false);
            addAction(row, launcher, R.string.icon_png, 1f, 0);
            addAction(row, glyph, R.string.glyph_png, 1f, 8);
            addAction(row, pack, R.string.export_zip, 1.32f, 8);
            pack.setCompoundDrawablesRelativeWithIntrinsicBounds(R.drawable.ic_export, 0, 0, 0);
            pack.setCompoundDrawablePadding(ui.dp(4));
            ui.add(actions, row, 0);
        } else {
            if (stackControls) {
                ui.add(actions, launcher, 13);
                ui.add(actions, glyph, 8);
            } else {
                LinearLayout row = ui.horizontal();
                row.setBaselineAligned(false);
                row.addView(launcher, new LinearLayout.LayoutParams(0, MATCH_PARENT, 1f));
                LinearLayout.LayoutParams next = new LinearLayout.LayoutParams(0, MATCH_PARENT, 1f);
                next.setMarginStart(ui.dp(10));
                row.addView(glyph, next);
                ui.add(actions, row, shallow ? 3 : 13);
            }
            ui.add(actions, pack, shallow ? 5 : 8);
        }
        ui.add(actions, feedback, docked ? 6 : 9);
    }

    private void addAction(LinearLayout row, Button button, int label, float weight, int gap) {
        button.setContentDescription(button.getText());
        button.setText(label);
        button.setTextSize(13);
        button.setPadding(ui.dp(6), ui.dp(7), ui.dp(6), ui.dp(7));
        LinearLayout.LayoutParams slot = new LinearLayout.LayoutParams(0, MATCH_PARENT, weight);
        slot.setMarginStart(ui.dp(gap));
        row.addView(button, slot);
    }
}
