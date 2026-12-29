package com.yusd.circleicons;

import android.app.Dialog;
import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.ViewAnimator;

import com.yusd.circleicons.lab.R;

import static android.view.ViewGroup.LayoutParams.MATCH_PARENT;
import static android.view.ViewGroup.LayoutParams.WRAP_CONTENT;

/** Synchronized crops of the two PNG alternatives. Navigation does not edit the source. */
final class PixelDialog extends Dialog {
    private final LabViews ui;
    private final PixelSelection selection;
    private final PixelGrid map, before, after;
    private final TextView coords, oldAlpha, newAlpha, position, hint;
    private final ViewAnimator reason;
    private final Button previous, next;
    private final Context context;
    private final String captionGap;

    PixelDialog(Context owner, NotificationTile tile, boolean selected, Runnable apply, Bundle saved) {
        super(owner);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        context = owner;
        ui = new LabViews(owner);
        selection = new PixelSelection(tile);
        if (saved != null) {
            if (saved.getBoolean("byEdit")) selection.showEdits(true);
            selection.region = saved.getInt("region");
            selection.alternate = saved.getInt("alternate");
            selection.silhouette = saved.getBoolean("mask");
            selection.left = saved.getInt("left");
            selection.top = saved.getInt("top");
            selection.select(saved.getInt("x"), saved.getInt("y"), false);
        }
        android.content.res.Configuration config = owner.getResources().getConfiguration();
        boolean largeText = config.fontScale > 1.3f;
        boolean wide = config.screenWidthDp >= 660 && !largeText;
        boolean narrow = config.screenWidthDp < 360;
        // A one-digit opacity can fit next to a label where 255 wraps.
        // Stack both values so the grids stay aligned while dragging.
        captionGap = largeText ? "\n" : " ";
        int pad = ui.dp(narrow ? 12 : 18);
        LinearLayout root = ui.vertical();
        root.setId(R.id.inspection_root);
        root.setBackground(ui.shape(ui.surface, 22, 0));
        root.setPadding(pad, ui.dp(6), pad, ui.dp(10));
        LinearLayout header = ui.horizontal();
        String title = owner.getString(R.string.pixel_check) + (largeText ? " " : "   ") +
                owner.getString(R.string.pixel_width, selection.side);
        setTitle(title);
        header.addView(ui.label(title, largeText ? 15 : 19, ui.ink, true), ui.weighted());
        Button done = ui.button(R.string.pixel_close, ui.primary, ui.surface);
        if (largeText) done.setPadding(ui.dp(8), ui.dp(4), ui.dp(8), ui.dp(4));
        done.setId(R.id.pixel_done);
        done.setOnClickListener(v -> dismiss());
        header.addView(done);
        ui.add(root, header, 0);

        ScrollView scroll = new ScrollView(owner);
        scroll.setId(R.id.pixel_scroll);
        LinearLayout content = wide ? ui.horizontal() : ui.vertical();
        content.setBaselineAligned(false);
        LinearLayout plots = ui.vertical(), panel = ui.vertical();
        if (wide) {
            content.addView(plots, ui.weighted());
            LinearLayout.LayoutParams right = ui.weighted();
            right.setMarginStart(ui.dp(20));
            content.addView(panel, right);
        } else {
            ui.add(content, panel, 0);
            ui.add(content, plots, largeText ? 2 : 10);
        }
        scroll.addView(content, new ScrollView.LayoutParams(MATCH_PARENT, WRAP_CONTENT));
        root.addView(scroll, new LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, 1));

        LinearLayout info = ui.horizontal();
        map = grid(PixelGrid.Image.MAP, R.id.pixel_map);
        int mapWidth = ui.dp(narrow ? (largeText ? 78 : 90) : 110);
        info.addView(map, mapWidth, mapWidth);
        LinearLayout explanation = ui.vertical();
        coords = ui.label("", 16, ui.ink, true);
        coords.setId(R.id.pixel_coords);
        // The CJK fallback font can be taller than TextView's minLines.
        // Let Android measure every translation at the actual column width.
        reason = new ViewAnimator(owner);
        reason.setId(R.id.pixel_reason);
        reason.setMeasureAllChildren(true);
        for (Reason item : Reason.values()) {
            TextView label = ui.label(owner.getString(item.text), 14, ui.primary, true);
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q)
                label.setBreakStrategy(android.graphics.text.LineBreaker.BREAK_STRATEGY_BALANCED);
            reason.addView(label, MATCH_PARENT, WRAP_CONTENT);
        }
        ui.add(explanation, coords, 0);
        ui.add(explanation, reason, 3);
        int checkSize = largeText && narrow ? 13 : 14;
        CheckBox mask = ui.check(R.id.pixel_mask, checkSize);
        mask.setText(R.string.pixel_mask);
        mask.setContentDescription(owner.getString(R.string.pixel_mask_label));
        mask.setChecked(selection.silhouette);
        mask.setOnCheckedChangeListener((button, checked) -> {
            selection.silhouette = checked;
            refresh();
        });
        LinearLayout.LayoutParams notes = ui.weighted();
        notes.setMarginStart(ui.dp(12));
        info.addView(explanation, notes);
        ui.add(panel, info, 4);

        // Large text needs the full row for both switches.
        LinearLayout switches = largeText ? ui.horizontal() : explanation;
        if (largeText) {
            switches.addView(mask);
            ui.add(panel, switches, 2);
        } else ui.add(switches, mask, 2);
        if (selection.edits.length > 0) {
            CheckBox edits = ui.check(R.id.pixel_edits, checkSize);
            edits.setText(largeText ? owner.getString(R.string.pixel_edits_short)
                    : owner.getString(R.string.pixel_edits, selection.edits.length));
            edits.setContentDescription(owner.getString(R.string.pixel_edits_label, selection.edits.length));
            edits.setChecked(selection.byEdit());
            edits.setOnCheckedChangeListener((button, checked) -> {
                selection.showEdits(checked);
                updateHint();
                refresh();
            });
            if (largeText) {
                switches.setGravity(Gravity.CENTER);
                switches.addView(edits);
            } else ui.add(switches, edits, 0);
        }

        before = grid(PixelGrid.Image.ORIGINAL, R.id.pixel_before);
        after = grid(PixelGrid.Image.CANDIDATE, R.id.pixel_after);
        oldAlpha = caption(R.id.pixel_before_alpha);
        newAlpha = caption(R.id.pixel_after_alpha);
        LinearLayout charts = ui.horizontal();
        charts.setGravity(Gravity.TOP);
        charts.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
        charts.setBaselineAligned(false);
        charts.addView(plot(before, oldAlpha), ui.weighted());
        LinearLayout.LayoutParams second = ui.weighted();
        second.setMarginStart(ui.dp(10));
        charts.addView(plot(after, newAlpha), second);
        ui.add(plots, charts, 0);

        LinearLayout buttons = ui.horizontal();
        previous = ui.button(R.string.pixel_prev, ui.primary, ui.tint);
        previous.setId(R.id.pixel_prev);
        if (largeText) {
            previous.setText(R.string.pixel_prev_short);
            previous.setContentDescription(owner.getString(R.string.pixel_prev));
        }
        next = ui.button(R.string.pixel_next, ui.primary, ui.tint);
        next.setId(R.id.pixel_next);
        position = caption(R.id.pixel_region);
        for (Button button : new Button[]{previous, next}) button.setPadding(ui.dp(6), ui.dp(4), ui.dp(6), ui.dp(4));
        position.setPadding(ui.dp(10), 0, ui.dp(10), 0);
        hint = ui.label("", 13, ui.secondary, false);
        updateHint();
        hint.setGravity(Gravity.CENTER);
        if (selection.regions.length > 1 || selection.edits.length > 1) {
            if (!narrow || config.fontScale <= 1.8f) ui.add(panel, hint, 5);
        } else buttons.addView(hint, ui.weighted());
        buttons.setMinimumHeight(ui.dp(48));
        buttons.addView(previous, ui.weighted());
        buttons.addView(position);
        buttons.addView(next, ui.weighted());
        previous.setOnClickListener(v -> jump(-1));
        next.setOnClickListener(v -> jump(1));
        LinearLayout controls = wide ? panel : plots;
        ui.add(controls, buttons, largeText ? 4 : 12);
        if (tile.proof.improved()) {
            int action = selected ? R.string.pixel_withdraw : R.string.pixel_accept;
            Button confirm = ui.button(action, ui.onPrimary, ui.primary);
            confirm.setId(R.id.pixel_apply);
            confirm.setText(owner.getString(action, selection.side));
            confirm.setOnClickListener(v -> {
                apply.run();
                dismiss();
            });
            // Keep the action below the scrolling grid on phones. Short
            // landscape displays need the full viewport for the comparison.
            boolean pin = !wide && config.screenHeightDp >= 480;
            ui.add(pin ? root : controls, confirm, 8);
        }
        setContentView(root);
        getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        getWindow().setLayout(ui.dp(Math.min(wide ? 840 : 480, config.screenWidthDp - 20)), WRAP_CONTENT);
        refresh();
    }

    private PixelGrid grid(PixelGrid.Image image, int id) {
        PixelGrid grid = new PixelGrid(context, selection, image, this::refresh);
        grid.setId(id);
        return grid;
    }

    private TextView caption(int id) {
        TextView text = ui.label("", 14, ui.ink, true);
        text.setId(id);
        text.setGravity(Gravity.CENTER);
        return text;
    }

    private LinearLayout plot(PixelGrid plot, TextView caption) {
        LinearLayout column = ui.vertical();
        ui.add(column, plot, 0);
        ui.add(column, caption, 6);
        return column;
    }

    private void jump(int direction) {
        selection.visit(selection.atRegion() ? direction : 0);
        refresh();
    }

    private enum Reason {
        THIN(R.string.pixel_thin), LOST(R.string.pixel_lost), CLOSED(R.string.pixel_closed),
        EXTRA(R.string.pixel_extra), EDGE(R.string.pixel_edge), EQUAL(R.string.pixel_equal),
        CHANGED(R.string.pixel_changed);

        final int text;
        Reason(int text) { this.text = text; }
    }

    private Reason category(int i) {
        int flags = selection.tile.proof.before.flags[i];
        if ((flags & GlyphDetail.THIN) != 0) return Reason.THIN;
        if ((flags & GlyphDetail.LOST) != 0) return Reason.LOST;
        if ((flags & GlyphDetail.CLOSED) != 0) return Reason.CLOSED;
        if ((flags & GlyphDetail.EXTRA) != 0) return Reason.EXTRA;
        if (((selection.original[i] ^ selection.candidate[i]) & 128) != 0) return Reason.EDGE;
        return selection.original[i] == selection.candidate[i] ? Reason.EQUAL : Reason.CHANGED;
    }

    private void updateHint() {
        hint.setText(selection.byEdit() ? R.string.pixel_edits_hint : R.string.pixel_hint);
        map.setContentDescription(context.getString(R.string.pixel_map) + "\n" + hint.getText());
    }

    private void refresh() {
        int i = selection.index();
        int count = selection.points.length;
        String location = context.getString(R.string.pixel_point, selection.x, selection.y);
        coords.setText(location);
        int description = category(i).ordinal();
        if (description != reason.getDisplayedChild()) reason.setDisplayedChild(description);
        oldAlpha.setText(context.getString(R.string.pixel_old, captionGap, selection.original[i] & 255));
        newAlpha.setText(context.getString(R.string.pixel_new, captionGap, selection.candidate[i] & 255));
        before.setContentDescription(location + "  " + oldAlpha.getText());
        after.setContentDescription(location + "  " + newAlpha.getText());
        boolean free = !selection.atRegion();
        previous.setVisibility(count > 1 && !free ? View.VISIBLE : View.GONE);
        position.setVisibility(count > 1 && !free ? View.VISIBLE : View.GONE);
        boolean locate = count > 0 && free;
        next.setVisibility(count > 1 || locate ? View.VISIBLE : View.GONE);
        next.setText(locate ? R.string.pixel_back : R.string.pixel_next);
        boolean inline = selection.regions.length < 2 && selection.edits.length < 2;
        hint.setVisibility(inline && locate ? View.GONE : View.VISIBLE);
        if (count > 0) position.setText(context.getString(R.string.pixel_places, selection.region + 1, count));
        map.invalidate();
        before.invalidate();
        after.invalidate();
    }

    Bundle position() {
        Bundle state = new Bundle();
        state.putInt("x", selection.x);
        state.putInt("y", selection.y);
        state.putInt("region", selection.region);
        state.putInt("alternate", selection.alternate);
        state.putBoolean("byEdit", selection.byEdit());
        state.putBoolean("mask", selection.silhouette);
        state.putInt("left", selection.left);
        state.putInt("top", selection.top);
        return state;
    }
}
