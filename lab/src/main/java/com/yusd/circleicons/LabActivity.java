package com.yusd.circleicons;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import com.yusd.circleicons.lab.R;

import static android.view.ViewGroup.LayoutParams.MATCH_PARENT;
import static android.view.ViewGroup.LayoutParams.WRAP_CONTENT;

public final class LabActivity extends Activity {
    private static final int OPEN = 1;
    private final Samples[] examples = Samples.values();
    private final ImageButton[] thumbnails = new ImageButton[examples.length];
    private final Button[] shapes = new Button[2], tones = new Button[3];
    private final TextView[] desktopLabels = new TextView[2];
    private final TextView[] tintLabels = new TextView[2];
    private LabSession session;
    private LinearLayout statusPanel;
    private ComparisonView launcher, notification;
    private TextView name, caption, feedback;
    private Button open, saveLauncher, saveGlyph, savePack;
    private int ink, secondary, primary, surface, tint, onPrimary;
    private boolean stackControls;
    private int sampleSize;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        ink = getColor(R.color.ink);
        secondary = getColor(R.color.secondary);
        primary = getColor(R.color.primary);
        surface = getColor(R.color.surface);
        tint = getColor(R.color.tint);
        onPrimary = getColor(R.color.primary_ink);
        session = (LabSession) getLastNonConfigurationInstance();
        if (session == null) session = new LabSession(getApplication());
        session.onChange = this::refresh;
        ScrollView scroll = new ScrollView(this);
        scroll.setId(R.id.lab_scroll);
        scroll.setFillViewport(true);
        // The current window can be narrower than the display after cutouts and side bars.
        LinearLayout body = new LinearLayout(this) {
            @Override protected void onMeasure(int widthSpec, int heightSpec) {
                int available = Math.min(MeasureSpec.getSize(widthSpec), dp(600));
                super.onMeasure(MeasureSpec.makeMeasureSpec(available, MeasureSpec.EXACTLY), heightSpec);
            }
        };
        body.setOrientation(LinearLayout.VERTICAL);
        int margin = getResources().getConfiguration().screenWidthDp < 365 ? 14 : 20;
        int content = getResources().getConfiguration().screenWidthDp - 2 * margin;
        stackControls = content < 208 * getResources().getConfiguration().fontScale;
        sampleSize = Math.max(48, Math.min(56, content / thumbnails.length));
        body.setPadding(dp(margin), dp(15), dp(margin), dp(18));
        FrameLayout frame = new FrameLayout(this);
        frame.addView(body, new FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.CENTER_HORIZONTAL));
        scroll.addView(frame, new ScrollView.LayoutParams(MATCH_PARENT, WRAP_CONTENT));
        if (Build.VERSION.SDK_INT >= 35) {
            scroll.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return insets;
            });
        }
        header(body);
        comparisons(body);
        samples(body);
        actions(body);
        setContentView(scroll);
        if (session.preview == null && !session.busy) {
            int index = state == null ? 0 : state.getInt("sample");
            session.tone = state == null ? 0 : state.getInt("tone");
            session.circular = state == null || state.getBoolean("circular", true);
            Uri input = state == null ? null : state.getParcelable("input");
            session.load(input == null ? examples[index] : null, input);
        } else refresh();
    }

    private void header(LinearLayout body) {
        LinearLayout row = horizontal();
        LinearLayout title = vertical();
        TextView brand = label("CIRCLEICONS", 11, primary, true);
        brand.setLetterSpacing(.16f);
        title.addView(brand);
        title.addView(label(getString(R.string.lab_name), 26, ink, true));
        if (stackControls) {
            row = vertical();
            row.addView(title);
        } else row.addView(title, weighted());
        open = button(R.string.open, primary, tint);
        open.setId(R.id.open);
        open.setCompoundDrawablesRelativeWithIntrinsicBounds(R.drawable.ic_import, 0, 0, 0);
        open.setCompoundDrawablePadding(dp(6));
        open.setOnClickListener(v -> startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), OPEN));
        if (stackControls) add(row, open, 8);
        else row.addView(open);
        add(body, row, 0);
    }

    private void options(LinearLayout body, int title, int id, Button[] buttons, int... labels) {
        LinearLayout row = stackControls ? vertical() : horizontal();
        TextView heading = label(getString(title), 17, ink, true);
        if (stackControls) row.addView(heading);
        else row.addView(heading, weighted());
        LinearLayout choices = horizontal();
        choices.setId(id);
        choices.setBackground(shape(getColor(R.color.subtle), 24, 0));
        for (int i = 0; i < buttons.length; i++) {
            int index = i;
            Button option = buttons[i] = button(labels[i], secondary, surface);
            option.setPadding(dp(10), 0, dp(10), 0);
            option.setTextSize(13);
            option.setOnClickListener(v -> {
                if (id == R.id.tones) session.tone = index;
                else session.circular = index == 0;
                refresh();
            });
            if (stackControls) choices.addView(option, weighted());
            else choices.addView(option);
        }
        if (stackControls) add(row, choices, 5);
        else row.addView(choices);
        add(body, row, 12);
    }

    private void comparisons(LinearLayout body) {
        options(body, R.string.desktop, R.id.shapes, shapes, R.string.round, R.string.system);
        LinearLayout plate = vertical();
        plate.setBackground(shape(getColor(R.color.hero), 22, 0));
        plate.setPadding(0, dp(4), 0, dp(13));
        launcher = new ComparisonView(this);
        launcher.setLauncher();
        launcher.setId(R.id.launcher);
        plate.addView(launcher, MATCH_PARENT, dp(132));
        plate.addView(labels(R.string.source, R.string.adaptive, ink, desktopLabels));
        add(body, plate, 8);

        options(body, R.string.notification, R.id.tones, tones, R.string.moon, R.string.sun, R.string.wall);
        statusPanel = vertical();
        statusPanel.setPadding(0, dp(3), 0, dp(13));
        notification = new ComparisonView(this);
        notification.setId(R.id.notification);
        statusPanel.addView(notification, MATCH_PARENT, dp(87));
        statusPanel.addView(labels(R.string.before, R.string.after, ink, tintLabels));
        add(body, statusPanel, 8);
    }

    private LinearLayout labels(int left, int right, int color, TextView[] refs) {
        LinearLayout row = horizontal();
        row.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        for (int i = 0; i < 2; i++) {
            TextView title = label(getString(i == 0 ? left : right), 13, color, false);
            title.setGravity(Gravity.CENTER);
            row.addView(title, weighted());
            refs[i] = title;
        }
        return row;
    }

    private void samples(LinearLayout body) {
        LinearLayout titles = horizontal();
        titles.addView(label(getString(R.string.choose), 17, ink, true), weighted());
        name = label("", 14, primary, true);
        titles.addView(name);
        add(body, titles, 18);
        HorizontalScrollView strip = new HorizontalScrollView(this);
        strip.setHorizontalScrollBarEnabled(false);
        strip.setFillViewport(true);
        LinearLayout row = horizontal();
        row.setId(R.id.samples);
        for (int i = 0; i < examples.length; i++) {
            Samples sample = examples[i];
            ImageButton option = thumbnails[i] = new ImageButton(this);
            option.setContentDescription(getString(sample.title));
            option.setScaleType(ImageView.ScaleType.FIT_CENTER);
            option.setImageBitmap(sample.draw(dp(42)));
            option.setPadding(dp(7), dp(7), dp(7), dp(7));
            option.setOnClickListener(v -> session.load(sample, null));
            FrameLayout slot = new FrameLayout(this);
            int side = dp(Math.min(sampleSize, 54));
            slot.addView(option, new FrameLayout.LayoutParams(side, side, Gravity.CENTER));
            row.addView(slot, new LinearLayout.LayoutParams(dp(sampleSize), dp(58), 1f));
        }
        strip.addView(row, new HorizontalScrollView.LayoutParams(WRAP_CONTENT, WRAP_CONTENT));
        add(body, strip, 8);
        caption = label("", 14, secondary, false);
        caption.setLineSpacing(dp(2), 1);
        caption.setMinLines(2);
        add(body, caption, 7);
    }

    private void actions(LinearLayout body) {
        LinearLayout row = horizontal();
        row.setBaselineAligned(false);
        saveLauncher = button(R.string.save_icon, primary, tint);
        saveLauncher.setId(R.id.save_launcher);
        saveLauncher.setOnClickListener(v -> save(ExportKind.LAUNCHER));
        saveGlyph = button(R.string.save_glyph, primary, tint);
        saveGlyph.setId(R.id.save_notification);
        saveGlyph.setOnClickListener(v -> save(ExportKind.NOTIFICATION));
        if (stackControls) {
            row = vertical();
            add(row, saveLauncher, 0);
            add(row, saveGlyph, 8);
        } else {
            row.addView(saveLauncher, new LinearLayout.LayoutParams(0, MATCH_PARENT, 1f));
            LinearLayout.LayoutParams next = new LinearLayout.LayoutParams(0, MATCH_PARENT, 1f);
            next.setMarginStart(dp(10));
            row.addView(saveGlyph, next);
        }
        add(body, row, 13);
        savePack = button(R.string.save_pack, onPrimary, primary);
        savePack.setId(R.id.save_pack);
        savePack.setOnClickListener(v -> save(ExportKind.ANDROID));
        add(body, savePack, 8);
        feedback = label("", 12, secondary, false);
        feedback.setId(R.id.feedback);
        feedback.setGravity(Gravity.CENTER);
        feedback.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        add(body, feedback, 9);
    }

    private void highlight(Button[] group, int current) {
        for (int i = 0; i < group.length; i++) {
            boolean active = i == current;
            group[i].setSelected(active);
            group[i].setTextColor(active ? onPrimary : secondary);
            group[i].setBackground(touch(active ? primary : getColor(R.color.subtle), 24, 0));
        }
    }

    private void refresh() {
        int tone = session.tone;
        highlight(tones, tone);
        highlight(shapes, session.circular ? 0 : 1);
        desktopLabels[1].setText(session.circular ? R.string.rounded : R.string.adaptive);
        statusPanel.setBackground(shape(ComparisonView.BACKGROUNDS[tone], 22,
                tone == 1 ? getColor(R.color.line) : 0));
        for (TextView text : tintLabels) text.setTextColor(ComparisonView.FOREGROUNDS[tone]);
        for (int i = 0; i < examples.length; i++) {
            boolean active = examples[i] == session.selected;
            ImageButton button = thumbnails[i];
            button.setSelected(active);
            button.setBackground(touch(active ? tint : getColor(R.color.subtle), 14, active ? primary : 0));
            button.setEnabled(session.message != R.string.saving);
        }
        open.setEnabled(!session.busy);
        IconPreview result = session.preview;
        for (Button button : new Button[]{saveLauncher, saveGlyph, savePack}) {
            button.setEnabled(!session.busy && result != null);
            button.setAlpha(button.isEnabled() ? 1f : .55f);
        }
        if (result != null) {
            launcher.show(result, tone, session.circular);
            notification.show(result, tone, session.circular);
            Samples sample = session.selected;
            name.setText(sample != null ? sample.title : R.string.imported);
            caption.setText(sample != null ? sample.hint : R.string.pick_image);
        }
        if (session.message != 0) feedback.setText(session.message);
        else if (result != null) feedback.setText(getString(R.string.done, result.coverage, getString(result.explanation)));
    }

    private void save(ExportKind kind) {
        startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType(kind.mime)
                .putExtra(Intent.EXTRA_TITLE, kind.filename), kind.request);
    }

    @Override protected void onActivityResult(int request, int code, Intent data) {
        super.onActivityResult(request, code, data);
        if (code != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        if (request == OPEN) {
            session.load(null, uri);
            return;
        }
        for (ExportKind kind : ExportKind.values()) {
            if (kind.request == request) {
                session.export(uri, kind);
                return;
            }
        }
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        state.putInt("tone", session.tone);
        state.putBoolean("circular", session.circular);
        state.putParcelable("input", session.input);
        if (session.selected != null) state.putInt("sample", session.selected.ordinal());
        super.onSaveInstanceState(state);
    }

    @Override public Object onRetainNonConfigurationInstance() {
        return session;
    }

    @Override protected void onDestroy() {
        session.onChange = null;
        if (!isChangingConfigurations()) session.close();
        super.onDestroy();
    }

    private void add(LinearLayout parent, View child, int top) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT);
        params.topMargin = dp(top);
        parent.addView(child, params);
    }

    private LinearLayout.LayoutParams weighted() {
        return new LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f);
    }

    private LinearLayout horizontal() {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        return row;
    }

    private LinearLayout vertical() {
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        return column;
    }

    private TextView label(String value, int size, int color, boolean strong) {
        TextView label = new TextView(this);
        label.setText(value);
        label.setTextSize(size);
        label.setTextColor(color);
        label.setIncludeFontPadding(false);
        if (strong) label.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        return label;
    }

    private Button button(int title, int color, int background) {
        Button button = new Button(this, null, android.R.attr.borderlessButtonStyle);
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

    private GradientDrawable shape(int color, int radius, int stroke) {
        GradientDrawable fill = new GradientDrawable();
        fill.setColor(color);
        fill.setCornerRadius(dp(radius));
        if (stroke != 0) fill.setStroke(dp(2), stroke);
        return fill;
    }

    private RippleDrawable touch(int color, int radius, int stroke) {
        return new RippleDrawable(ColorStateList.valueOf(0x3281bbab), shape(color, radius, stroke), null);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
