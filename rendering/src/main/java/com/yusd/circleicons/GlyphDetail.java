package com.yusd.circleicons;

/** Correspondence between a 256 px notification glyph and an exported density. */
final class GlyphDetail {
    static final int SOURCE = 256;
    static final int MDPI = 24;
    static final int LOST = 1;
    static final int CLOSED = 2;
    static final int EXTRA = 4;
    static final int THIN = 8;

    static final class Reading {
        final byte[] flags;
        final int[] matches;
        final int parts, holes;
        int lost, closed, extraParts, extraHoles, thin;

        Reading(Silhouette sample, int regions) {
            matches = new int[regions];
            flags = new byte[sample.labels.length];
            parts = sample.parts;
            holes = sample.holes;
        }

        int unmatched() {
            return lost + closed + extraParts + extraHoles;
        }

        boolean intact() {
            return unmatched() == 0 && thin == 0;
        }

        boolean keepsMatches(Reading previous) {
            for (int i = 1; i < matches.length; i++)
                if (previous.matches[i] != 0 && matches[i] == 0) return false;
            return true;
        }

        boolean preserves(Reading original) {
            return lost <= original.lost && closed <= original.closed
                    && extraParts <= original.extraParts && extraHoles <= original.extraHoles
                    && thin <= original.thin;
        }
    }

    final int side, parts, holes;
    private final boolean[] ink;
    private final int[] start, cells, weights;
    private final int[] volume, dominant;

    GlyphDetail(byte[] alpha) {
        this(alpha, MDPI);
    }

    GlyphDetail(byte[] alpha, int side) {
        this(new GlyphMaster(alpha), side);
    }

    GlyphDetail(GlyphMaster master, int side) {
        this.side = side;
        int area = side * side;
        int minimum = GlyphMaster.minimum(side);
        // Each region contributes at most one entry per target cell, and
        // never more entries than the number of pixels in the region.
        int capacity = 0, strokes = 0, voids = 0;
        for (int r = 1; r < master.ink.length; r++) {
            int n = master.area(r);
            if (n < minimum) continue;
            capacity += Math.min(n, area);
            if (master.ink[r]) strokes++;
            else voids++;
        }
        parts = strokes;
        holes = voids;
        ink = new boolean[parts + holes + 1];
        start = new int[ink.length + 1];
        cells = new int[capacity];
        weights = new int[capacity];
        volume = new int[area];
        dominant = new int[area];
        int[] counts = new int[area];
        int[] touched = new int[area], strongest = new int[area];
        int id = 0, length = 0;
        for (int r = 1; r < master.ink.length; r++) {
            if (master.area(r) < minimum) continue;
            id++;
            ink[id] = master.ink[r];
            start[id] = length;
            int size = 0;
            for (int p = master.start[r]; p < master.start[r + 1]; p++) {
                int i = master.pixels[p];
                int t = project(i / SOURCE) * side + project(i % SOURCE);
                if (counts[t]++ == 0) touched[size++] = t;
                if (ink[id]) volume[t]++;
            }
            for (int k = 0; k < size; k++) {
                int t = touched[k];
                if (counts[t] > strongest[t]) {
                    strongest[t] = counts[t];
                    dominant[t] = id;
                }
                cells[length] = t;
                weights[length++] = counts[t];
                counts[t] = 0;
            }
        }
        start[id + 1] = length;
    }

    private int project(int coordinate) {
        return (2 * coordinate + 1) * side / (2 * SOURCE);
    }

    Reading read(byte[] alpha) {
        Silhouette target = new Silhouette(alpha, side, 1);
        Reading result = new Reading(target, ink.length);
        int[] best = result.matches;
        int[] owner = new int[target.count() + 1];
        int[] strength = new int[owner.length];
        int[] votes = new int[owner.length];
        // Require mutual greatest overlap. Losing one hole while creating a
        // different hole elsewhere must not pass just because counts are equal.
        for (int i = 1; i < ink.length; i++) {
            for (int j = start[i]; j < start[i + 1]; j++) {
                int id = target.labels[cells[j]];
                if (id == 0 || target.ink[id] != ink[i]) continue;
                votes[id] += weights[j];
                if (votes[id] > votes[best[i]] || (votes[id] == votes[best[i]] && id < best[i])) best[i] = id;
                if (votes[id] > strength[id]) {
                    strength[id] = votes[id];
                    owner[id] = i;
                }
            }
            for (int j = start[i]; j < start[i + 1]; j++) votes[target.labels[cells[j]]] = 0;
        }
        for (int i = 1; i < ink.length; i++) {
            if (owner[best[i]] == i) continue;
            best[i] = 0;
            if (ink[i]) result.lost++;
            else result.closed++;
            for (int j = start[i]; j < start[i + 1]; j++)
                result.flags[cells[j]] |= ink[i] ? LOST : CLOSED;
        }
        for (int i = 1; i <= target.count(); i++) {
            if (best[owner[i]] == i) continue;
            if (target.ink[i]) result.extraParts++;
            else result.extraHoles++;
            for (int j = target.start[i]; j < target.start[i + 1]; j++)
                result.flags[target.pixels[j]] |= EXTRA;
        }
        for (int i = 0; i < volume.length; i++) {
            if (!gap(alpha, i)) continue;
            result.flags[i] |= THIN;
            result.thin++;
        }
        return result;
    }

    /** Two distinct strokes can touch in a thumbnail. Try removing only the contact
     *  cells, once on each side. The same rule can restore a pair of holes. */
    byte[] separate(byte[] image, boolean firstSide) {
        byte[] trial = image.clone();
        for (int i = 0; i < volume.length; i++) {
            int id = dominant[i];
            if (id == 0) continue;
            boolean solid = ink[id];
            if (solid != ((image[i] & 255) >= 128)) continue;
            int x = i % side, y = i / side;
            for (int row = Math.max(y - 1, 0); row <= Math.min(y + 1, side - 1); row++) {
                for (int col = Math.max(x - 1, 0); col <= Math.min(x + 1, side - 1); col++) {
                    if (!solid && x != col && y != row) continue;
                    int offset = row * side + col;
                    int other = dominant[offset];
                    if (other == 0 || id == other || ink[other] != solid) continue;
                    if (solid != ((image[offset] & 255) >= 128)) continue;
                    if ((id < other) == firstSide) trial[i] = (byte) (solid ? 72 : 183);
                }
            }
        }
        return trial;
    }

    // When a repair added ink, undoing it could uncover a thin stroke
    // in one of the nine cells that relied on that pixel.
    boolean covered(byte[] alpha, int cell) {
        int x = cell % side, y = cell / side;
        for (int row = Math.max(0, y - 1); row <= Math.min(side - 1, y + 1); row++) {
            for (int col = Math.max(0, x - 1); col <= Math.min(side - 1, x + 1); col++) {
                if (gap(alpha, row * side + col)) return false;
            }
        }
        return true;
    }

    private boolean gap(byte[] alpha, int i) {
        return volume[i] * 8 * volume.length >= SOURCE * SOURCE && !nearInk(alpha, i);
    }

    private boolean nearInk(byte[] alpha, int cell) {
        int x = cell % side, y = cell / side;
        for (int row = Math.max(0, y - 1); row <= Math.min(side - 1, y + 1); row++) {
            for (int col = Math.max(0, x - 1); col <= Math.min(side - 1, x + 1); col++) {
                if ((alpha[row * side + col] & 255) >= 128) return true;
            }
        }
        return false;
    }
}
