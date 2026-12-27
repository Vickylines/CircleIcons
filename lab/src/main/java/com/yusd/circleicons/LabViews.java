package com.yusd.circleicons;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.yusd.circleicons.lab.R;

import static android.view.ViewGroup.LayoutParams.MATCH_PARENT;
import static android.view.ViewGroup.LayoutParams.WRAP_CONTENT;

/** Shared type, colour and touch target sizes for the lab and its pixel inspector. */
final class LabViews {
    private final Context context;
    private final float unit;
    final int ink, secondary, primary, surface, tint, onPrimary;

    LabViews(Context context) {
        this.context = context;
        unit = context.getResources().getDisplayMetrics().density;
        ink = context.getColor(R.color.ink);
        secondary = context.getColor(R.color.secondary);
        primary = context.getColor(R.color.primary);
        surface = context.getColor(R.color.surface);
        tint = context.getColor(R.color.tint);
        onPrimary = context.getColor(R.color.primary_ink);
    }

    void add(LinearLayout parent, View child, int top) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT);
        params.topMargin = dp(top);
        parent.addView(child, params);
    }

    LinearLayout.LayoutParams weighted() {
        return new LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f);
    }

    LinearLayout horizontal() {
        LinearLayout row = new LinearLayout(context);
        row.setGravity(Gravity.CENTER_VERTICAL);
        return row;
    }

    LinearLayout vertical() {
        LinearLayout column = new LinearLayout(context);
        column.setOrientation(LinearLayout.VERTICAL);
        return column;
    }

    TextView label(String value, int size, int color, boolean strong) {
        TextView label = new TextView(context);
        label.setText(value);
        label.setTextSize(size);
        label.setTextColor(color);
        label.setIncludeFontPadding(false);
        if (strong) label.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        return label;
    }

    CheckBox check(int id, int size) {
        CheckBox option = new CheckBox(context);
        option.setId(id);
        option.setTextColor(primary);
        option.setButtonTintList(ColorStateList.valueOf(primary));
        option.setMinHeight(dp(48));
        option.setTextSize(size);
        option.setPaddingRelative(dp(6), dp(2), dp(4), dp(2));
        option.setSaveEnabled(false);
        return option;
    }

    Button button(int title, int color, int background) {
        Button button = new Button(context, null, android.R.attr.borderlessButtonStyle);
        button.setText(title);
        button.setAllCaps(false);
        button.setTextColor(color);
        button.setTextSize(14);
        button.setMinWidth(dp(48));
        button.setMinimumWidth(dp(48));
        button.setMinHeight(dp(48));
        button.setPadding(dp(14), dp(8), dp(14), dp(8));
        button.setStateListAnimator(null);
        button.setBackground(touch(background, 24, 0));
        return button;
    }

    GradientDrawable shape(int color, int radius, int stroke) {
        GradientDrawable fill = new GradientDrawable();
        fill.setColor(color);
        fill.setCornerRadius(dp(radius));
        if (stroke != 0) fill.setStroke(dp(2), stroke);
        return fill;
    }

    RippleDrawable touch(int color, int radius, int stroke) {
        return new RippleDrawable(ColorStateList.valueOf(0x3281bbab), shape(color, radius, stroke), null);
    }

    int dp(int value) {
        return Math.round(value * unit);
    }
}
