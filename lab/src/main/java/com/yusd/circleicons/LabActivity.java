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
import android.widget.CheckBox;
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
    private final Button[] modes = new Button[2];
    private TextView layerReport, detailReport, detailTitle;
    private CheckBox fit, correct;
    private LinearLayout densityControls;
    private DensityPicker densities;
    private Button groupFix;
    private View toneOptions;
    private final TextView[] desktopLabels = new TextView[2];
    private final TextView[] tintLabels = new TextView[2];
    private LabSession session;
    private LinearLayout statusPanel;
    private ComparisonView launcher, notification;
    private TextView name, caption, feedback;
    private Button open, saveLauncher, saveGlyph, savePack;
    private int ink, secondary, primary, surface, tint, onPrimary;
    private boolean stackControls, wide, shallow;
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
        android.content.res.Configuration config = getResources().getConfiguration();
        wide = config.screenWidthDp >= 720 && config.fontScale <= 1.25f;
        shallow = wide && config.screenHeightDp < 510;
        // The current window can be narrower than the display after cutouts and side bars.
        LinearLayout body = new LinearLayout(this) {
            @Override protected void onMeasure(int widthSpec, int heightSpec) {
                int available = Math.min(MeasureSpec.getSize(widthSpec), dp(wide ? 1060 : 600));
                super.onMeasure(MeasureSpec.makeMeasureSpec(available, MeasureSpec.EXACTLY), heightSpec);
            }
        };
        body.setOrientation(wide ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        body.setBaselineAligned(false);
        int margin = config.screenWidthDp < 365 || shallow ? 14 : 20;
        int content = config.screenWidthDp - 2 * margin;
        if (wide) content = (int) ((content - 24) * .46f);
        stackControls = content < 208 * config.fontScale;
        sampleSize = shallow ? 48 : Math.max(48, Math.min(56, content / thumbnails.length));
        body.setPadding(dp(margin), dp(shallow ? 6 : 15), dp(margin), dp(shallow ? 10 : 18));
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
        LinearLayout tools = body, display = body;
        if (wide) {
            tools = vertical();
            display = vertical();
            body.addView(tools, new LinearLayout.LayoutParams(0, WRAP_CONTENT, .46f));
            LinearLayout.LayoutParams column = new LinearLayout.LayoutParams(0, WRAP_CONTENT, .54f);
            column.setMarginStart(dp(24));
            body.addView(display, column);
        }
        header(tools);
        modes(tools);
        comparisons(display);
        samples(tools);
        actions(tools);
        if (shallow) add(tools, caption, 5);
        setContentView(scroll);
        if (session.preview == null && !session.busy) {
            int index = state == null ? 0 : state.getInt("sample");
            session.tone = state == null ? 0 : state.getInt("tone");
            session.circular = state == null || state.getBoolean("circular", true);
            Uri input = state == null ? null : state.getParcelable("input");
            session.reviewing = state != null && state.getBoolean("reviewing");
            session.load(input == null ? examples[index] : null, input, state);
        } else refresh();
    }

    private void header(LinearLayout body) {
        LinearLayout row = horizontal();
        LinearLayout title = vertical();
        TextView brand = label("CIRCLEICONS", 11, primary, true);
        brand.setLetterSpacing(.16f);
        if (!shallow) title.addView(brand);
        title.addView(label(getString(R.string.lab_name), shallow ? 21 : 26, ink, true));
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

    private void modes(LinearLayout body) {
        LinearLayout row = horizontal();
        row.setId(R.id.modes);
        row.setBackground(shape(getColor(R.color.subtle), 24, 0));
        for (int i = 0; i < modes.length; i++) {
            boolean checking = i == 1;
            Button option = button(checking ? R.string.review : R.string.preview, secondary, surface);
            modes[i] = option;
            option.setOnClickListener(v -> {
                session.reviewing = checking;
                refresh();
            });
            row.addView(option, weighted());
        }
        add(body, row, shallow ? 6 : 13);
    }

    private CheckBox choice(int id) {
        CheckBox option = new CheckBox(this);
        option.setId(id);
        option.setTextColor(primary);
        option.setButtonTintList(ColorStateList.valueOf(primary));
        option.setMinHeight(dp(48));
        option.setTextSize(shallow ? 14 : 15);
        option.setPaddingRelative(dp(6), dp(2), dp(4), dp(2));
        option.setSaveEnabled(false);
        option.setOnClickListener(v -> {
            if (id == R.id.fit_layer) session.fit = option.isChecked();
            else session.corrections.choose(option.isChecked());
            refresh();
        });
        return option;
    }

    private String share(int amount, int total) {
        if (amount == 0) return "0%";
        if (amount * 10000L < total) return "< 0.01%";
        java.text.NumberFormat percent = java.text.NumberFormat.getPercentInstance(
                getResources().getConfiguration().getLocales().get(0));
        percent.setMaximumFractionDigits(2);
        return percent.format((double) amount / total);
    }

    private void review(IconPreview art) {
        IconReview check = art.review;
        boolean round = session.circular;
        MaskProof mask = round ? check.circle : check.system;
        launcher.show(round ? check.circleMap : check.systemMap, check.desktop(round), 0, true);
        desktopLabels[0].setText(R.string.overlay);
        desktopLabels[1].setText(session.fit ? R.string.applied
                : check.scale < 100 ? R.string.preview_fit : R.string.preview_as_is);
        if (mask.ink == 0) layerReport.setText(R.string.plate_label);
        else if (mask.outside + mask.clipped == 0) layerReport.setText(R.string.safe_label);
        else layerReport.setText(getString(R.string.check_map,
                share(mask.outside, mask.ink), share(mask.clipped, mask.ink)));
        fit.setVisibility(check.scale < 100 ? View.VISIBLE : View.GONE);
        fit.setText(getString(R.string.fit_check, check.scale));
        fit.setChecked(session.fit);
        fit.setEnabled(!session.busy);

        reviewNotification(check);
        caption.setText(R.string.check_note);
    }

    private void densityOptions(LinearLayout body) {
        densityControls = vertical();
        LinearLayout row = horizontal();
        detailTitle = label("", 17, ink, true);
        densities = new DensityPicker(this, density -> {
            session.corrections.current = density;
            refresh();
        });
        row.addView(shallow ? densities : detailTitle, weighted());
        groupFix = button(R.string.undo_densities, primary, tint);
        groupFix.setId(R.id.apply_densities);
        groupFix.setPadding(dp(10), dp(4), dp(10), dp(4));
        groupFix.setOnClickListener(v -> {
            session.corrections.toggleBatch();
            refresh();
        });
        LinearLayout.LayoutParams end = new LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT);
        end.setMarginStart(dp(6));
        row.addView(groupFix, end);
        add(densityControls, row, 0);
        if (!shallow) add(densityControls, densities, 6);
        add(body, densityControls, shallow ? 3 : 10);
    }

    private void reviewNotification(IconReview check) {
        NotificationChoices choices = session.corrections;
        IconAsset.Density bucket = choices.current;
        NotificationTile tile = check.notifications.get(bucket);
        GlyphProof glyph = tile.proof;
        boolean used = choices.used(bucket);
        String size = getResources().getConfiguration().fontScale > 1.35f
                ? getString(R.string.pixel_width, bucket.side) : bucket.directory;
        detailTitle.setText(getString(R.string.check_density, size));
        densities.update(check, choices, session.busy);
        groupFix.setText(choices.canUndo() ? getString(R.string.undo_densities)
                : getString(R.string.apply_densities, choices.remaining()));
        groupFix.setVisibility(choices.canUndo() || choices.remaining() > 0 ? View.VISIBLE : View.GONE);
        groupFix.setEnabled(!session.busy);
        notification.showDetail(tile);
        tintLabels[0].setText(R.string.raw_thumbnail);
        tintLabels[1].setText(used ? R.string.applied
                : glyph.improved() ? R.string.preview_fixed : R.string.preview_as_is);
        if (glyph.before.intact()) detailReport.setText(getString(R.string.matches, glyph.parts, glyph.holes));
        else if (!glyph.improved()) detailReport.setText(getString(R.string.check_gap,
                glyph.before.unmatched(), glyph.before.thin));
        else if (glyph.before.thin == 0) detailReport.setText(getString(R.string.check_shapes,
                glyph.before.unmatched(), glyph.after.unmatched()));
        else if (glyph.before.unmatched() == 0) detailReport.setText(getString(R.string.check_lines,
                glyph.before.thin, glyph.after.thin));
        else detailReport.setText(getString(R.string.check_detail,
                glyph.before.unmatched(), glyph.after.unmatched(), glyph.before.thin, glyph.after.thin));
        correct.setVisibility(glyph.improved() ? View.VISIBLE : View.GONE);
        correct.setText(getString(R.string.glyph_check, bucket.side));
        correct.setChecked(used);
        correct.setEnabled(!session.busy);
    }

    private void options(LinearLayout body, int title, int id, Button[] buttons, int... labels) {
        LinearLayout row = stackControls ? vertical() : horizontal();
        if (id == R.id.tones) toneOptions = row;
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
        add(body, row, shallow ? 2 : 12);
    }

    private void finding(LinearLayout body, TextView report, CheckBox choice) {
        if (shallow) {
            LinearLayout row = horizontal();
            row.setBaselineAligned(false);
            row.addView(report, new LinearLayout.LayoutParams(0, WRAP_CONTENT, .42f));
            row.addView(choice, new LinearLayout.LayoutParams(0, WRAP_CONTENT, .58f));
            add(body, row, 3);
        } else {
            add(body, report, 7);
            add(body, choice, 0);
        }
    }

    private void comparisons(LinearLayout body) {
        options(body, R.string.desktop, R.id.shapes, shapes, R.string.round, R.string.system);
        LinearLayout plate = vertical();
        plate.setBackground(shape(getColor(R.color.hero), 22, 0));
        plate.setPadding(0, dp(4), 0, dp(shallow ? 5 : 13));
        launcher = new ComparisonView(this);
        launcher.setLauncher();
        launcher.setId(R.id.launcher);
        plate.addView(launcher, MATCH_PARENT, dp(shallow ? 70 : 132));
        plate.addView(labels(R.string.source, R.string.adaptive, ink, desktopLabels));
        add(body, plate, shallow ? 3 : 8);
        layerReport = label("", 14, secondary, false);
        layerReport.setId(R.id.check_map);
        fit = choice(R.id.fit_layer);
        finding(body, layerReport, fit);

        densityOptions(body);

        options(body, R.string.notification, R.id.tones, tones, R.string.moon, R.string.sun, R.string.wall);
        statusPanel = vertical();
        statusPanel.setPadding(0, dp(3), 0, dp(shallow ? 5 : 13));
        notification = new ComparisonView(this);
        notification.setId(R.id.notification);
        statusPanel.addView(notification, MATCH_PARENT, dp(87));
        statusPanel.addView(labels(R.string.before, R.string.after, ink, tintLabels));
        add(body, statusPanel, shallow ? 4 : 8);
        detailReport = label("", 14, secondary, false);
        detailReport.setId(R.id.check_detail);
        correct = choice(R.id.correct_small);
        finding(body, detailReport, correct);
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
        add(body, titles, shallow ? 7 : 18);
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
        add(body, strip, shallow ? 3 : 8);
        caption = label("", 14, secondary, false);
        caption.setLineSpacing(dp(2), 1);
        caption.setMinLines(2);
        if (!shallow) add(body, caption, 7);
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
        add(body, row, shallow ? 3 : 13);
        savePack = button(R.string.save_pack, onPrimary, primary);
        savePack.setId(R.id.save_pack);
        savePack.setOnClickListener(v -> save(ExportKind.ANDROID));
        add(body, savePack, shallow ? 5 : 8);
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
        boolean checking = session.reviewing;
        int tone = checking ? 0 : session.tone;
        int chosen = (session.fit ? 1 : 0) + session.corrections.count();
        modes[1].setText(chosen == 0 ? getString(R.string.review) : getString(R.string.review_active, chosen));
        highlight(modes, checking ? 1 : 0);
        highlight(tones, session.tone);
        highlight(shapes, session.circular ? 0 : 1);
        toneOptions.setVisibility(checking ? View.GONE : View.VISIBLE);
        int visibility = checking ? View.VISIBLE : View.GONE;
        layerReport.setVisibility(visibility);
        densityControls.setVisibility(visibility);
        detailReport.setVisibility(visibility);
        fit.setVisibility(View.GONE);
        correct.setVisibility(View.GONE);
        int desired = dp(shallow ? 66 : checking ? 114 : 87);
        // Leave enough vertical space for the zoom and the 1:1 reference on mdpi screens.
        if (checking) desired = Math.max(desired, 3 * session.corrections.current.side + dp(16));
        notification.getLayoutParams().height = desired;
        notification.requestLayout();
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
            Samples sample = session.selected;
            name.setText(sample != null ? sample.title : R.string.imported);
            if (checking) review(result);
            else {
                desktopLabels[0].setText(R.string.source);
                desktopLabels[1].setText(session.circular ? R.string.rounded : R.string.adaptive);
                tintLabels[0].setText(R.string.before);
                tintLabels[1].setText(R.string.after);
                launcher.show(result.original, result.desktop(session.circular, session.fit), tone, false);
                notification.show(result.original, result.glyph, tone, false);
                caption.setText(sample != null ? sample.hint : R.string.pick_image);
            }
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
        state.putBoolean("reviewing", session.reviewing);
        state.putBoolean("fit", session.fit);
        session.corrections.save(state);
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