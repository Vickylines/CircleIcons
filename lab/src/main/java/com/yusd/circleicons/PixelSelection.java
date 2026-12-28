package com.yusd.circleicons;

/** Selection and window shared by the two pixel crops and the overview. */
final class PixelSelection {
    static final int CELLS = 11;
    final int side;
    final int[] regions;
    final int[] edits;
    int[] points;
    final byte[] original;
    final byte[] candidate;
    final NotificationTile tile;
    int x, y;
    int left, top;
    int region, alternate;
    boolean silhouette;

    PixelSelection(NotificationTile tile) {
        this.tile = tile;
        side = tile.original.getWidth();
        original = IconReview.alpha(tile.original);
        candidate = tile.proof.output;
        regions = GlyphRegions.locate(tile.proof.before.flags, original, candidate);
        edits = GlyphRegions.changes(original, candidate);
        points = regions;
        if (points.length == 0) select(side / 2, side / 2, true);
        else visit(0);
    }

    boolean byEdit() {
        return points == edits;
    }

    // Each route keeps its own cursor. Switching back resumes the same finding.
    void showEdits(boolean enabled) {
        points = enabled ? edits : regions;
        int saved = region;
        region = alternate;
        alternate = saved;
        visit(0);
    }

    void visit(int delta) {
        region = (region + points.length + delta) % points.length;
        int i = points[region];
        select(i % side, i / side, true);
    }

    void select(int col, int row, boolean centre) {
        x = Math.max(0, Math.min(col, side - 1));
        y = Math.max(0, Math.min(row, side - 1));
        if (centre || x < left || x >= left + CELLS || y < top || y >= top + CELLS) {
            left = Math.max(0, Math.min(side - CELLS, x - CELLS / 2));
            top = Math.max(0, Math.min(side - CELLS, y - CELLS / 2));
        }
    }

    int index() {
        return y * side + x;
    }

    boolean atRegion() {
        return points.length > 0 && points[region] == index();
    }
}
