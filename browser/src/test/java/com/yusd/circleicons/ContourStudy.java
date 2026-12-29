package com.yusd.circleicons;

import java.util.Arrays;
import java.util.Locale;

/**
 * Independent geometric samples. Pixel positions for the two native samplers
 * and the 8x8 area reference are evaluated from the equations, not the master.
 */
public final class ContourStudy {
    private static final String[] NAMES = {"round", "lozenge", "bands", "windows", "halves", "wheel"};
    private static final int[] SIZES = {24, 36, 48, 72, 96};

    static final class Shape {
        final int kind;
        final double dx, dy, a, b, gap, stroke;

        Shape(int kind, int variant) {
            this.kind = kind;
            double angle = (variant % 8) * Math.PI / 32;
            a = StrictMath.cos(angle);
            b = StrictMath.sin(angle);
            dx = (variant % 3 - 1) * .27;
            dy = ((variant / 3) % 3 - 1) * .21;
            gap = .32 + (variant / 8) * .34;
            stroke = 1.2 + .3 * (variant % 4);
        }

        boolean ink(double px, double py) {
            double x = Math.abs((px - dx) * a + (py - dy) * b);
            double y = Math.abs((py - dy) * a - (px - dx) * b);
            double radius2 = x * x + y * y;
            switch (kind) {
                case 0:
                    double inner = 9 - stroke;
                    return radius2 <= 81 && (radius2 >= inner * inner ||
                            radius2 <= (inner - gap) * (inner - gap));
                case 1:
                    double offset = x + y;
                    return offset < 10 && (offset >= 10 - stroke * 1.4 ||
                            offset <= 10 - (stroke + gap) * 1.4);
                case 2:
                    double pitch = gap + stroke;
                    return y < 6.5 && x < pitch * 3 && x % pitch > gap / 2 && x % pitch < pitch - gap / 2;
                case 3:
                    return x < 8 && y < 7 && (x < gap / 2 || y < gap / 2 || x > 8 - stroke || y > 7 - stroke);
                case 4:
                    return x >= gap / 2 && radius2 < 81 && radius2 > 4;
                default:
                    double spoke = Math.min(Math.min(x, y), Math.abs(x - y) / Math.sqrt(2));
                    return radius2 <= 81 && (radius2 > (9 - stroke) * (9 - stroke)
                            || radius2 < 4 || spoke < gap / 2);
            }
        }

        byte[] raster(int side, int factor) {
            int area = factor * factor;
            byte[] pixels = new byte[side * side];
            double scale = 24.0 / (side * factor);
            for (int y = 0; y < side; y++) {
                for (int x = 0; x < side; x++) {
                    int hits = 0;
                    for (int u = 0; u < factor; u++) {
                        for (int v = 0; v < factor; v++) {
                            if (ink((x * factor + u + .5) * scale - 12, (y * factor + v + .5) * scale - 12))
                                hits++;
                        }
                    }
                    pixels[y * side + x] = (byte) ((hits * 255 + area / 2) / area);
                }
            }
            return pixels;
        }
    }

    private static int error(byte[] values, byte[] reference) {
        int total = 0;
        for (int i = 0; i < values.length; i++) total += Math.abs((values[i] & 255) - (reference[i] & 255));
        return total;
    }

    private static void accumulate(int[] row, GlyphProof old, GlyphProof next, byte[] reference) {
        row[0]++;
        row[1] += old.before.unmatched();
        row[2] += old.after.unmatched();
        row[3] += next.after.unmatched();
        row[4] += old.after.thin;
        row[5] += next.after.thin;
        row[6] += old.delta;
        row[7] += next.delta;
        int oldError = error(old.output, reference), newError = error(next.output, reference);
        row[8] += oldError;
        row[9] += newError;
        if (!Arrays.equals(old.output, next.output)) row[10]++;
        if (!old.after.intact() && next.after.intact()) row[11]++;
        if (newError < oldError) row[12]++;
        if (newError > oldError) row[13]++;
    }

    public static void main(String[] args) {
        System.out.println("shape,grid,rasters,original,previous,current,previousGaps,currentGaps,"
                + "previousShift,currentShift,previousError,currentError,improved,intactAfter,closer,farther");
        for (int kind = 0; kind < NAMES.length; kind++) {
            int[][] totals = new int[2][14];
            for (int variant = 0; variant < 32; variant++) {
                Shape shape = new Shape(kind, variant);
                byte[] source = shape.raster(256, 2);
                GlyphMaster master = new GlyphMaster(source);
                for (int side : SIZES) {
                    byte[] reference = shape.raster(side, 8);
                    for (int grid = 1; grid <= 2; grid++) {
                        byte[] sample = shape.raster(side, grid);
                        GlyphProof old = new GlyphProof(master, sample, false);
                        GlyphProof now = new GlyphProof(master, sample);
                        accumulate(totals[grid - 1], old, now, reference);
                        if (Arrays.equals(old.output, now.output)) continue;
                        String key = NAMES[kind] + "/" + variant + "/" + side + "/" + grid;
                        byte[] projected = GlyphProof.average(source, side);
                        if (!now.after.preserves(old.after) || !now.after.keepsMatches(old.after)
                                || now.after.unmatched() >= old.after.unmatched()
                                || error(now.output, projected) > error(old.output, projected)
                                || error(now.output, sample) != now.delta)
                            throw new AssertionError(key);
                        if (Boolean.getBoolean("trace")) System.err.printf(Locale.ROOT,
                                "%s %d -> %d issues, %+d absolute error%n", key, old.after.unmatched(),
                                now.after.unmatched(), error(now.output, reference) - error(old.output, reference));
                    }
                }
            }
            for (int grid = 1; grid <= 2; grid++) {
                System.out.print(NAMES[kind] + "," + grid);
                for (int value : totals[grid - 1]) System.out.print("," + value);
                System.out.println();
            }
        }
    }
}
