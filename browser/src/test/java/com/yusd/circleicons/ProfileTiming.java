package com.yusd.circleicons;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Locale;

/**
 * Replays test/benchmark-profile.mjs input and checks every TeaVM count.
 * The baseline skips thresholds where no pixel changed status.
 */
public final class ProfileTiming {
    private final int side, minimum;
    private final int[] expected;
    private final byte[] alpha;

    private ProfileTiming(String line) {
        String[] fields = line.split("\t");
        int target = Integer.parseInt(fields[0]);
        alpha = Base64.getDecoder().decode(fields[1]);
        side = (int) Math.sqrt(alpha.length);
        minimum = side == GlyphDetail.SOURCE ? GlyphMaster.minimum(target) : 1;
        expected = Arrays.stream(fields[2].split(",")).mapToInt(Integer::parseInt).toArray();
    }

    private void flood(int[] output) {
        boolean[] present = new boolean[256];
        for (byte p : alpha) present[p & 255] = true;
        byte[] binary = new byte[alpha.length];
        int parts = 0, holes = 0;
        for (int level = 1; level <= 255; level++) {
            if (level == 1 || present[level - 1]) {
                for (int i = 0; i < binary.length; i++)
                    binary[i] = (byte) ((alpha[i] & 255) >= level ? 255 : 0);
                Silhouette result = new Silhouette(binary, side, minimum);
                parts = result.parts;
                holes = result.holes;
            }
            output[2 * level - 2] = parts;
            output[2 * level - 1] = holes;
        }
    }

    private static double time(ProfileTiming[] inputs, boolean sweep) {
        long start = System.nanoTime();
        int[][] counts = new int[inputs.length][510];
        for (int i = 0; i < inputs.length; i++) {
            ProfileTiming p = inputs[i];
            if (sweep) ContourProfile.measure(p.alpha, p.side, p.minimum, counts[i]);
            else p.flood(counts[i]);
        }
        long elapsed = System.nanoTime() - start;
        for (int i = 0; i < inputs.length; i++)
            if (!Arrays.equals(counts[i], inputs[i].expected))
                throw new AssertionError("Counts changed on mask " + i);
        return elapsed / 1_000_000.0;
    }

    private static void print(String name, double[] times) {
        System.out.print("  \"" + name + "Ms\": [");
        for (int i = 0; i < times.length; i++)
            System.out.printf(Locale.ROOT, "%s%.3f", i == 0 ? "" : ", ", times[i]);
        Arrays.sort(times);
        System.out.printf(Locale.ROOT, "],%n  \"%sMedianMs\": %.3f", name, times[times.length / 2]);
    }

    public static void main(String[] args) throws IOException, NoSuchAlgorithmException {
        List<String> lines = Files.readAllLines(Paths.get(args[0]));
        ProfileTiming[] inputs = lines.stream().map(ProfileTiming::new).toArray(ProfileTiming[]::new);
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(Paths.get(args[0])));
        StringBuilder sha = new StringBuilder();
        for (byte b : digest) sha.append(String.format(Locale.ROOT, "%02x", b & 255));
        double[] baseline = new double[7], candidate = new double[7];
        for (int i = -3; i < baseline.length; i++) {
            boolean reverse = (i & 1) == 1;
            double first = time(inputs, reverse), second = time(inputs, !reverse);
            if (i >= 0) {
                baseline[i] = reverse ? second : first;
                candidate[i] = reverse ? first : second;
            }
        }
        System.out.println("{");
        System.out.println("  \"java\": \"" + System.getProperty("java.version") + "\",");
        System.out.println("  \"inputAndCounts\": \"" + sha + "\",");
        System.out.println("  \"planes\": " + inputs.length + ",");
        System.out.println("  \"thresholds\": 255,");
        System.out.println("  \"warmups\": 3,");
        print("distinctFlood", baseline);
        System.out.println(",");
        print("sweep", candidate);
        System.out.println("\n}");
    }
}
