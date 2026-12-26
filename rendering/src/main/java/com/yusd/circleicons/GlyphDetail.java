package com.yusd.circleicons;

/** Correspondence between a 256 px notification glyph and its 24 px mdpi asset. */
final class GlyphDetail {
    static final int SOURCE = 256;
    static final int SIZE = 24;
    private static final int N = SIZE * SIZE;
    // Retain components and holes covering at least a quarter of a destination pixel.
    static final int MIN_AREA = (SOURCE * SOURCE + 4 * N - 1) / (4 * N);
    static final int LOST = 1;
    static final int CLOSED = 2;
    static final int EXTRA = 4;
    static final int THIN = 8;

    static final class Reading {
        final byte[] flags = new byte[N];
        final int parts, holes;
        int lost, closed, extraParts, extraHoles, thin;

        Reading(Silhouette sample) {
            parts = sample.parts;
            holes = sample.holes;
        }

        int unmatched() {
            return lost + closed + extraParts + extraHoles;
        }

        boolean intact() {
            return unmatched() == 0 && thin == 0;
        }

        boolean preserves(Reading original) {
            return lost <= original.lost && closed <= original.closed
                    && extraParts <= original.extraParts && extraHoles <= original.extraHoles
                    && thin <= original.thin;
        }
    }

    final Silhouette source;
    private final int[] start, cells, weights;
    private final int[] volume = new int[N];
    private final int[] dominant = new int[N];

    GlyphDetail(byte[] alpha) {
        source = new Silhouette(alpha, SOURCE, MIN_AREA);
        // Rasterise the overlap table once. Each component contributes at most
        // one entry per 24 px cell, regardless of its original pixel count.
        start = new int[source.count() + 2];
        int[] counts = new int[N];
        int[] touched = new int[N], strongest = new int[N];
        int[] keys = new int[alpha.length], hits = new int[alpha.length];
        int length = 0;
        for (int id = 1; id <= source.count(); id++) {
            start[id] = length;
            int size = 0;
            for (int p = source.start[id]; p < source.start[id + 1]; p++) {
                int i = source.pixels[p];
                int t = project(i / SOURCE) * SIZE + project(i % SOURCE);
                if (counts[t]++ == 0) touched[size++] = t;
                if (source.ink[id]) volume[t]++;
            }
            for (int k = 0; k < size; k++) {
                int t = touched[k];
                if (counts[t] > strongest[t]) {
                    strongest[t] = counts[t];
                    dominant[t] = id;
                }
                keys[length] = t;
                hits[length++] = counts[t];
                counts[t] = 0;
            }
        }
        start[source.count() + 1] = length;
        cells = java.util.Arrays.copyOf(keys, length);
        weights = java.util.Arrays.copyOf(hits, length);
    }

    private static int project(int coordinate) {
        return (2 * coordinate + 1) * SIZE / (2 * SOURCE);
    }

    Reading read(byte[] alpha) {
        Silhouette target = new Silhouette(alpha, SIZE, 1);
        Reading result = new Reading(target);
        int[] best = new int[source.count() + 1];
        int[] owner = new int[target.count() + 1];
        int[] strength = new int[owner.length];
        int[] votes = new int[owner.length];
        // Require mutual greatest overlap. Losing one hole while creating a
        // different hole elsewhere must not pass just because counts are equal.
        for (int i = 1; i <= source.count(); i++) {
            for (int j = start[i]; j < start[i + 1]; j++) {
                int id = target.labels[cells[j]];
                if (id == 0 || target.ink[id] != source.ink[i]) continue;
                votes[id] += weights[j];
                if (votes[id] > votes[best[i]] || (votes[id] == votes[best[i]] && id < best[i])) best[i] = id;
                if (votes[id] > strength[id]) {
                    strength[id] = votes[id];
                    owner[id] = i;
                }
            }
            for (int j = start[i]; j < start[i + 1]; j++) votes[target.labels[cells[j]]] = 0;
        }
        for (int i = 1; i <= source.count(); i++) {
            if (owner[best[i]] == i) continue;
            if (source.ink[i]) result.lost++;
            else result.closed++;
            for (int j = start[i]; j < start[i + 1]; j++)
                result.flags[cells[j]] |= source.ink[i] ? LOST : CLOSED;
        }
        for (int i = 1; i <= target.count(); i++) {
            if (best[owner[i]] == i) continue;
            if (target.ink[i]) result.extraParts++;
            else result.extraHoles++;
            for (int j = target.start[i]; j < target.start[i + 1]; j++)
                result.flags[target.pixels[j]] |= EXTRA;
        }
        for (int i = 0; i < N; i++) {
            if (volume[i] * 8 * N < SOURCE * SOURCE || nearInk(alpha, i)) continue;
            result.flags[i] |= THIN;
            result.thin++;
        }
        return result;
    }

    /** Two distinct strokes can touch at 24 px. Try removing only the contact
     *  cells, once on each side. The same rule can restore a pair of holes. */
    byte[] separate(byte[] image, boolean firstSide) {
        byte[] trial = image.clone();
        for (int i = 0; i < N; i++) {
            int id = dominant[i];
            if (id == 0) continue;
            boolean ink = source.ink[id];
            if (ink != ((image[i] & 255) >= 128)) continue;
            int x = i % SIZE, y = i / SIZE;
            for (int row = Math.max(y - 1, 0); row <= Math.min(y + 1, SIZE - 1); row++) {
                for (int col = Math.max(x - 1, 0); col <= Math.min(x + 1, SIZE - 1); col++) {
                    if (!ink && x != col && y != row) continue;
                    int offset = row * SIZE + col;
                    int other = dominant[offset];
                    if (other == 0 || id == other || source.ink[other] != ink) continue;
                    if (ink != ((image[offset] & 255) >= 128)) continue;
                    if ((id < other) == firstSide) trial[i] = (byte) (ink ? 72 : 183);
                }
            }
        }
        return trial;
    }

    private static boolean nearInk(byte[] alpha, int cell) {
        int x = cell % SIZE, y = cell / SIZE;
        for (int row = Math.max(0, y - 1); row <= Math.min(SIZE - 1, y + 1); row++) {
            for (int col = Math.max(0, x - 1); col <= Math.min(SIZE - 1, x + 1); col++) {
                if ((alpha[row * SIZE + col] & 255) >= 128) return true;
            }
        }
        return false;
    }
}
