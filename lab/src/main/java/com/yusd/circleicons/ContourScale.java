package com.yusd.circleicons;

/** Immutable comparison at every opacity cut-off for one notification size. */
final class ContourScale {
    static final int NORMAL = 128;
    static final int LAST = ContourProfile.LEVELS;

    static final class Layer {
        final byte[] alpha;
        final int side;
        private final int[] values = new int[2 * LAST];

        Layer(byte[] alpha, int minimum) {
            this.alpha = alpha;
            side = (int) Math.sqrt(alpha.length);
            ContourProfile.measure(alpha, side, minimum, values);
        }

        int parts(int level) {
            return values[2 * level - 2];
        }

        int holes(int level) {
            return values[2 * level - 1];
        }

        boolean matches(Layer original, int level) {
            return parts(level) == original.parts(level) && holes(level) == original.holes(level);
        }

        private boolean changed(int level) {
            return parts(level) != parts(level - 1) || holes(level) != holes(level - 1);
        }
    }

    final Layer master, before, after;
    private final boolean[] transition = new boolean[LAST + 1];

    ContourScale(byte[] source, byte[] raw, byte[] fixed) {
        before = new Layer(raw, 1);
        master = new Layer(source, GlyphMaster.minimum(before.side));
        after = fixed == raw ? before : new Layer(fixed, 1);
        for (int level = 2; level <= LAST; level++)
            transition[level] = master.changed(level) || before.changed(level) || after.changed(level);
    }

    int first(int level) {
        while (level > 1 && !transition[level]) level--;
        return level;
    }

    int last(int level) {
        while (level < LAST && !transition[level + 1]) level++;
        return level;
    }

    String csv(String header) {
        StringBuilder out = new StringBuilder("\ufeff").append(header).append("\r\n");
        Layer[] columns = {master, before, after};
        for (int level = 1; level <= LAST; level++) {
            out.append(level);
            for (Layer layer : columns)
                out.append(',').append(layer.parts(level)).append(',').append(layer.holes(level));
            out.append("\r\n");
        }
        return out.toString();
    }
}
