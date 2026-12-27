package com.yusd.circleicons;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;

import static com.yusd.circleicons.PixelSelection.CELLS;

/** A full icon or an eleven-cell crop. The two crops always show the same coordinates. */
@SuppressLint("ViewConstructor") // Always built by PixelDialog with the shared selection, never inflated from XML.
final class PixelGrid extends View {
    enum Image { MAP, ORIGINAL, CANDIDATE }
    private final PixelSelection selection;
    private final Image image;
    private final Runnable update;
    private final Paint brush = new Paint();
    private final Rect box = new Rect();
    private final float unit;
    private boolean touching;

    PixelGrid(Context context, PixelSelection selection, Image image, Runnable update) {
        super(context);
        this.selection = selection;
        this.image = image;
        this.update = update;
        unit = getResources().getDisplayMetrics().density;
        setFocusable(true);
        setClickable(true);
        setDefaultFocusHighlightEnabled(false);
        brush.setFilterBitmap(false);
    }

    @Override protected void onMeasure(int widthSpec, int heightSpec) {
        int side = MeasureSpec.getSize(widthSpec);
        setMeasuredDimension(side, side);
    }

    @Override protected void onDraw(Canvas canvas) {
        float width = getWidth();
        brush.setStyle(Paint.Style.FILL);
        brush.setColor(0xff1c2a30);
        canvas.drawRoundRect(0, 0, width, width, 10 * unit, 10 * unit, brush);
        if (image == Image.MAP) drawMap(canvas);
        else drawCrop(canvas);
        if (isFocused()) {
            brush.setStyle(Paint.Style.STROKE);
            brush.setStrokeWidth(2 * unit);
            brush.setColor(0xff97ebc2);
            canvas.drawRoundRect(unit, unit, width - unit, width - unit, 9 * unit, 9 * unit, brush);
        }
    }

    private void drawMap(Canvas canvas) {
        int pad = Math.round(4 * unit);
        float cell = (getWidth() - 2f * pad) / selection.side;
        box.set(pad, pad, getWidth() - pad, getWidth() - pad);
        brush.setColor(0xffffffff);
        canvas.drawBitmap(selection.tile.marked, null, box, brush);
        brush.setStyle(Paint.Style.STROKE);
        brush.setStrokeWidth(Math.max(1, unit));
        brush.setColor(0xff64dfb7);
        float x = pad + selection.left * cell, y = pad + selection.top * cell;
        canvas.drawRect(x, y, x + CELLS * cell, y + CELLS * cell, brush);
    }

    private int cellSize() {
        return Math.max(1, (getWidth() - Math.round(12 * unit)) / CELLS);
    }

    private void drawCrop(Canvas canvas) {
        int cell = cellSize(), pad = (getWidth() - cell * CELLS) / 2;
        byte[] alpha = image == Image.ORIGINAL ? selection.original : selection.candidate;
        for (int row = 0; row < CELLS; row++) {
            int offset = selection.side * (selection.top + row) + selection.left;
            for (int column = 0; column < CELLS; column++) {
                int x = pad + column * cell, y = pad + row * cell;
                int a = alpha[offset + column] & 255;
                if (selection.silhouette) a = a >= 128 ? 255 : 0;
                brush.setColor(0xffffff | (a << 24));
                canvas.drawRect(x, y, x + cell, y + cell, brush);
            }
        }
        brush.setColor(0x4495b1b4);
        brush.setStrokeWidth(1);
        for (int i = 0; i <= CELLS; i++) {
            int p = pad + i * cell;
            canvas.drawLine(p, pad, p, pad + CELLS * cell, brush);
            canvas.drawLine(pad, p, pad + CELLS * cell, p, brush);
        }
        int x = pad + cell * (selection.x - selection.left);
        int y = pad + cell * (selection.y - selection.top);
        brush.setStyle(Paint.Style.STROKE);
        brush.setColor(0xff132e2b);
        brush.setStrokeWidth(3 * unit);
        canvas.drawRect(x, y, x + cell, y + cell, brush);
        brush.setColor(0xffffb454);
        brush.setStrokeWidth(1.8f * unit);
        canvas.drawRect(x, y, x + cell, y + cell, brush);
    }

    private void point(float px, float py) {
        if (image == Image.MAP) {
            float pad = Math.round(4 * unit);
            float cell = (getWidth() - 2 * pad) / selection.side;
            selection.select((int) ((px - pad) / cell), (int) ((py - pad) / cell), true);
        } else {
            int cell = cellSize(), pad = (getWidth() - cell * CELLS) / 2;
            int x = Math.max(0, Math.min(CELLS - 1, (int) (px - pad) / cell));
            int y = Math.max(0, Math.min(CELLS - 1, (int) (py - pad) / cell));
            selection.select(selection.left + x, selection.top + y, false);
        }
        update.run();
    }

    @Override public boolean onTouchEvent(MotionEvent event) {
        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                getParent().requestDisallowInterceptTouchEvent(true);
                touching = true;
                setPressed(true);
                point(event.getX(), event.getY());
                return true;
            case MotionEvent.ACTION_MOVE:
                point(event.getX(), event.getY());
                return true;
            case MotionEvent.ACTION_UP:
                point(event.getX(), event.getY());
                performClick();
                touching = false;
                setPressed(false);
                return true;
            case MotionEvent.ACTION_CANCEL:
                touching = false;
                setPressed(false);
                return true;
            default:
                return super.onTouchEvent(event);
        }
    }

    @Override public boolean performClick() {
        super.performClick();
        // Keyboard and accessibility activation advance to the next highlighted region.
        if (!touching) {
            if (selection.points.length > 0) selection.visit(1);
            else selection.select(selection.side / 2, selection.side / 2, true);
            update.run();
        }
        return true;
    }

    @Override public boolean onKeyDown(int key, KeyEvent event) {
        int x = selection.x, y = selection.y;
        switch (key) {
            case KeyEvent.KEYCODE_DPAD_UP: y--; break;
            case KeyEvent.KEYCODE_DPAD_DOWN: y++; break;
            case KeyEvent.KEYCODE_DPAD_LEFT: x--; break;
            case KeyEvent.KEYCODE_DPAD_RIGHT: x++; break;
            default: return super.onKeyDown(key, event);
        }
        selection.select(x, y, image == Image.MAP);
        update.run();
        return true;
    }
}
