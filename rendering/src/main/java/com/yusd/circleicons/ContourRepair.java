package com.yusd.circleicons;

import java.util.Arrays;

/** Resolve contacts left after area sampling and single-edge repair. */
final class ContourRepair {
    // Keep a 12-level margin on either side of the alpha threshold. A
    // borderline toggle (127 -> 128) would be lost to display rounding.
    private static final byte INK = (byte) 140;
    private static final byte CLEAR = 115;
    private static final int MAX_TRIALS = 32;
    private final GlyphDetail detail;
    private final byte[] raw, coverage;
    private final int budget, initialIssues;
    private byte[] result;
    private GlyphDetail.Reading reading;
    private int delta;

    static void refine(GlyphProof.Search search, byte[] coverage) {
        ContourRepair step = new ContourRepair(search, coverage);
        step.refine();
        search.image = step.result;
        search.best = step.reading;
        search.cost = step.delta;
    }

    private ContourRepair(GlyphProof.Search search, byte[] coverage) {
        detail = search.detail;
        raw = search.baseline;
        this.coverage = coverage;
        budget = search.budget;
        result = search.image;
        reading = search.best;
        delta = search.cost;
        initialIssues = reading.unmatched();
    }

    private void refine() {
        if (reading.lost > 0) separate(true);
        if (reading.closed > 0) separate(false);
        if (reading.unmatched() > 0) mendEdges();
    }

    // A narrow channel may vanish along its full length. Cut all contacts
    // together: a single pixel can never separate two touching parallel edges.
    // Try the original raster as well as the compact repair, which may already
    // have filled part of the channel to remove small spurious holes.
    private void separate(boolean ink) {
        byte[] current = result, flags = reading.flags;
        cut(raw, flags, ink, coverage);
        if (current != raw) cut(current, flags, ink, coverage);
        cut(raw, flags, ink, raw);
        if (current != raw) cut(current, flags, ink, current);
    }

    private void cut(byte[] input, byte[] flags, boolean ink, byte[] strength) {
        int side = detail.side;
        int flag = ink ? GlyphDetail.LOST : GlyphDetail.CLOSED;
        byte[] candidate = null;
        for (int i = 0; i < input.length; i++) {
            if ((flags[i] & flag) != 0 || (input[i] < 0) != ink) continue;
            int x = i % side, y = i / side;
            for (int r = Math.max(0, y - 1); r <= Math.min(side - 1, y + 1); r++) {
                for (int c = Math.max(0, x - 1); c <= Math.min(side - 1, x + 1); c++) {
                    if (!ink && r != y && c != x) continue;
                    int j = r * side + c;
                    if ((flags[j] & flag) == 0 || (input[j] < 0) != ink) continue;
                    if (candidate == null) candidate = input.clone();
                    int contrast = (strength[i] & 255) - (strength[j] & 255);
                    int weaker = (ink ? contrast < 0 : contrast > 0) ? i : j;
                    candidate[weaker] = opposite(input, weaker);
                }
            }
        }
        if (candidate != null) consider(candidate);
    }

    // Include hard edges from nearest-neighbour downsizers. A dark pixel
    // next to an unintended hole can be weaker than its neighbour in the
    // high-resolution source even if both are fully opaque on the device.
    private void mendEdges() {
        int n = result.length;
        int[] order = new int[n];
        int size = 0;
        for (int i = 0; i < n; i++) {
            // A gap with no nearby ink needs stroke reconstruction. Cutting or
            // filling an isolated point there can create a stippled shadow.
            if ((reading.flags[i] & GlyphDetail.THIN) != 0) continue;
            if (Silhouette.simple(result, detail.side, i) || !nearIssue(i)) continue;
            int old = result[i] & 255;
            int value = opposite(result, i) & 255;
            int target = coverage[i] & 255;
            int loss = Math.abs(value - target) - Math.abs(old - target);
            if (loss > 0) continue;
            int rank = 2 * (255 + loss) + Math.abs(value - old);
            order[size++] = rank * n + i;
        }
        Arrays.sort(order, 0, size);
        for (int k = 0; k < Math.min(MAX_TRIALS, size) && reading.unmatched() > 0; k++) {
            int i = order[k] % n;
            if (!nearIssue(i) || Silhouette.simple(result, detail.side, i)) continue;
            byte[] candidate = result.clone();
            candidate[i] = opposite(result, i);
            consider(candidate);
        }
    }

    private byte opposite(byte[] input, int i) {
        if ((input[i] ^ raw[i]) < 0) return raw[i];
        return input[i] < 0 ? CLEAR : INK;
    }

    private boolean nearIssue(int i) {
        int side = detail.side;
        int x = i % side, y = i / side;
        for (int r = Math.max(0, y - 1); r <= Math.min(side - 1, y + 1); r++)
            for (int c = Math.max(0, x - 1); c <= Math.min(side - 1, x + 1); c++)
                if ((reading.flags[r * side + c] & (GlyphDetail.LOST | GlyphDetail.CLOSED | GlyphDetail.EXTRA)) != 0)
                    return true;
        return false;
    }

    private void consider(byte[] candidate) {
        int change = 0, loss = 0;
        for (int i = 0; i < candidate.length; i++) {
            int value = candidate[i] & 255;
            change += Math.abs(value - (raw[i] & 255));
            if (change > budget) return;
            if (candidate[i] == result[i]) continue;
            int projected = coverage[i] & 255;
            loss += Math.abs(value - projected) - Math.abs((result[i] & 255) - projected);
        }
        if (loss > 0) return;
        GlyphDetail.Reading trial = detail.read(candidate);
        if (trial.unmatched() >= initialIssues || !trial.preserves(reading) || !trial.keepsMatches(reading)) return;
        if (trial.unmatched() == reading.unmatched() && trial.thin == reading.thin && change >= delta) return;
        result = candidate;
        reading = trial;
        delta = change;
    }
}
