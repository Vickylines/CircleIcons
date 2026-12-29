package com.yusd.circleicons;

import static com.yusd.circleicons.GlyphDetail.MDPI;
import static com.yusd.circleicons.GlyphDetail.SOURCE;

/**
 * Keep the native downsizer's result when its structure survives.
 * Search only on demand. The 256 px master and other density buckets are immutable.
 */
final class GlyphProof {
    private static final int AREA = SOURCE * SOURCE;
    final int parts;
    final int holes;
    final GlyphDetail.Reading before;
    final GlyphDetail.Reading after;
    final byte[] output;
    final int delta;

    GlyphProof(byte[] master, byte[] exported) {
        this(new GlyphMaster(master), exported);
    }

    GlyphProof(GlyphMaster master, byte[] exported) {
        this(master, exported, true);
    }

    // Workspace v1 saved only the platform pixels. Its ballot must reopen
    // with the exact pre-contour candidates shown to the original reviewer.
    GlyphProof(GlyphMaster master, byte[] exported, boolean refine) {
        int side = (int) Math.sqrt(exported.length);
        if (side * side != exported.length || side < MDPI || side > 4 * MDPI)
            throw new IllegalArgumentException("Expected a square 24 to 96 px export");
        GlyphDetail detail = new GlyphDetail(master, side);
        parts = detail.parts;
        holes = detail.holes;
        before = detail.read(exported);
        if (before.intact()) {
            after = before;
            output = exported;
            delta = 0;
            return;
        }
        byte[] reference = average(master.alpha, side);
        Search search = new Search(detail, exported, reference, before);
        boolean isolated = before.unmatched() + before.thin == 1;
        if (isolated) search.repairEdges(reference);
        search.consider(reference);
        search.consider(local(exported, reference, before));
        for (int distance = 8; distance <= 96; distance += 8) {
            search.consider(adjust(reference, 128 - distance));
            search.consider(adjust(reference, 128 + distance));
        }
        if (search.best.lost + search.best.closed > 0) {
            byte[] base = search.image;
            search.consider(detail.separate(base,true));
            search.consider(detail.separate(base,false));
        }
        GlyphDetail.Reading first = search.best;
        if (!first.intact()) search.consider(local(search.image, reference, first));
        if (!search.best.intact() && !isolated) search.repairEdges(reference);
        search.compact(reference);
        if (refine && search.best.unmatched() > 0) ContourRepair.refine(search, reference);
        after = search.best;
        output = search.image;
        delta = search.cost;
    }

    boolean improved() {
        return before != after;
    }

    /** Exact pixel overlap in a common integer grid. Each output pixel has area 256^2. */
    static byte[] average(byte[] master, int side) {
        byte[] out = new byte[side * side];
        for (int y = 0; y < side; y++) {
            int y0 = y * SOURCE, y1 = y0 + SOURCE;
            for (int x = 0; x < side; x++) {
                int x0 = x * SOURCE, x1 = x0 + SOURCE;
                int total = 0;
                for (int j = y0 / side; j * side < y1; j++) {
                    int dy = Math.min(y1, (j + 1) * side) - Math.max(y0, j * side);
                    for (int i = x0 / side; i * side < x1; i++) {
                        int dx = Math.min(x1, (i + 1) * side) - Math.max(x0, i * side);
                        total += dx * dy * (master[j * SOURCE + i] & 255);
                    }
                }
                out[y * side + x] = (byte) ((total + AREA / 2) / AREA);
            }
        }
        return out;
    }

    // Move only pixels crossing the candidate threshold. Preserve fully
    // transparent and fully opaque pixels rather than adding an outer stroke.
    private static byte[] adjust(byte[] reference, int threshold) {
        byte[] trial = reference.clone();
        for (int i = 0; i < trial.length; i++) {
            int a = reference[i] & 255;
            if (a < 128 && a >= threshold) trial[i] = (byte) (144 + (a - threshold) / 4);
            if (a >= 128 && a < threshold) trial[i] = (byte) (111 - (threshold - a) / 4);
        }
        return trial;
    }

    private static byte[] local(byte[] current, byte[] reference, GlyphDetail.Reading reading) {
        byte[] trial = current.clone();
        for (int i = 0; i < trial.length; i++) {
            int flags = reading.flags[i], ink = reference[i] & 255, a = current[i] & 255;
            boolean lost = (flags & (GlyphDetail.LOST | GlyphDetail.THIN)) != 0;
            boolean closed = (flags & GlyphDetail.CLOSED) != 0;
            if (lost && !closed && ink >= 28 && a < 128) trial[i] = (byte) 144;
            if (closed && !lost && ink <= 227 && a >= 128) trial[i] = (byte) 111;
        }
        return trial;
    }

    static final class Search {
        final GlyphDetail detail;
        final byte[] baseline;
        final GlyphDetail.Reading original;
        final int budget;
        GlyphDetail.Reading best;
        byte[] image;
        int cost;

        Search(GlyphDetail detail, byte[] baseline, byte[] reference, GlyphDetail.Reading original) {
            this.detail = detail;
            this.baseline = image = baseline;
            this.original = best = original;
            int volume = 0;
            for (byte value : reference) volume += value & 255;
            budget = Math.max(255, volume / 5);
        }

        // One partially covered pixel can open a counter to the outside.
        // Visit ambiguous edges next to a discrepancy first. Limiting the
        // trials keeps finely textured sources from dominating the search.
        void repairEdges(byte[] reference) {
            int[] order = new int[image.length];
            int count = 0;
            for (int i = 0; i < image.length; i++) {
                int a = image[i] & 255;
                int coverage = reference[i] & 255;
                if (a < 64 || a > 191 || coverage < 28 || coverage > 227) continue;
                if (!nearIssue(i)) continue;
                order[count++] = Math.abs(2 * a - 255) * image.length + i;
            }
            java.util.Arrays.sort(order, 0, count);
            for (int j = 0; j < Math.min(count, 32) && !best.intact(); j++) {
                int i = order[j] % image.length;
                if (!nearIssue(i)) continue;
                byte[] trial = image.clone();
                trial[i] = (byte) ((trial[i] & 255) < 128 ? 144 : 111);
                consider(trial);
            }
        }

        private boolean nearIssue(int i) {
            int side = detail.side;
            int x = i % side, y = i / side;
            for (int row = Math.max(0, y - 1); row <= Math.min(y + 1, side - 1); row++) {
                for (int col = Math.max(0, x - 1); col <= Math.min(x + 1, side - 1); col++) {
                    if (best.flags[row * side + col] != 0) return true;
                }
            }
            return false;
        }

        // Only binary coverage enters the correspondence tests. Keep the
        // downsizer's antialiasing wherever the winning mask agrees with it.
        void compact(byte[] reference) {
            if (image == baseline) return;
            for (int i = 0; i < image.length; i++) {
                if ((image[i] ^ baseline[i]) >= 0) image[i] = baseline[i];
            }
            int[] edits = GlyphRegions.changes(baseline, image);
            if (edits.length > 1) {
                restore(edits, reference, false);
                restore(edits, reference, true);
            }
            cost = 0;
            for (int i : edits) {
                if (baseline[i] == image[i]) continue;
                // Bound the change by the sampled coverage or the edge repair
                // level, whichever leaves more room for the intended shape.
                int sampled = reference[i] & 255, value = image[i] & 255;
                value = value < 128 ? Math.max(value, Math.min(111, sampled))
                        : Math.min(value, Math.max(144, sampled));
                image[i] = (byte) value;
                cost += Math.abs((baseline[i] & 255) - value);
            }
        }

        private void restore(int[] edits, byte[] reference, boolean reverse) {
            byte[] trial = image.clone();
            boolean changed = false;
            for (int j = 0; j < edits.length; j++) {
                int i = edits[reverse ? edits.length - 1 - j : j];
                // Keep the interior of broad counters and strokes. A one-pixel
                // hole and a large opening can have the same component count.
                int sampled = reference[i] & 255;
                if (trial[i] < 0 ? sampled >= 144 : sampled <= 111) continue;
                if (trial[i] == baseline[i] || !Silhouette.simple(trial, detail.side, i)) continue;
                trial[i] = baseline[i];
                if (image[i] < 0 && !detail.covered(trial, i)) trial[i] = image[i];
                else changed = true;
            }
            if (!changed) return;
            // Connectivity is local. Recheck the identity of each region
            // against the master before accepting a whole pass.
            GlyphDetail.Reading reading = detail.read(trial);
            if (!reading.preserves(best)) return;
            image = trial;
            best = reading;
        }

        void consider(byte[] candidate) {
            // Once the silhouette is intact, only a lower alpha cost can win.
            int limit = best.intact() ? cost - 1 : budget;
            int change = 0;
            for (int i = 0; i < candidate.length; i++) {
                change += Math.abs((baseline[i] & 255) - (candidate[i] & 255));
                if (change > limit) return;
            }
            if (change == 0) return;
            GlyphDetail.Reading trial = detail.read(candidate);
            if (!trial.preserves(original)) return;
            int rank = trial.unmatched() - best.unmatched();
            if (rank > 0 || (rank == 0 && trial.thin > best.thin)) return;
            if (rank == 0 && trial.thin == best.thin && change >= cost) return;
            image = candidate;
            cost = change;
            best = trial;
        }
    }
}
