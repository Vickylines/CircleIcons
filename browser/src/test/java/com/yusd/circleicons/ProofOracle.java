package com.yusd.circleicons;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;

/** Emit the JVM proof in network byte order, independently of the TeaVM bridge. */
public final class ProofOracle {
    private static void counters(DataOutputStream out, GlyphDetail.Reading r) throws IOException {
        out.writeInt(r.parts);
        out.writeInt(r.holes);
        out.writeInt(r.lost);
        out.writeInt(r.closed);
        out.writeInt(r.extraParts);
        out.writeInt(r.extraHoles);
        out.writeInt(r.thin);
    }

    public static void main(String[] args) throws IOException {
        DataInputStream in = new DataInputStream(new BufferedInputStream(System.in));
        DataOutputStream out = new DataOutputStream(new BufferedOutputStream(System.out));
        int cases = in.readUnsignedByte();
        byte[] master = new byte[256 * 256];
        byte[] fg = new byte[432 * 432], mask = new byte[fg.length], flags = new byte[fg.length];
        for (int i = 0; i < cases; i++) {
            in.readFully(master);
            for (int side : new int[] {24, 36, 48, 72, 96}) {
                byte[] thumbnail = new byte[side * side];
                in.readFully(thumbnail);
                GlyphProof glyph = new GlyphProof(master, thumbnail);
                out.writeInt(glyph.parts);
                out.writeInt(glyph.holes);
                out.writeInt(glyph.delta);
                counters(out, glyph.before);
                counters(out, glyph.after);
                out.write(glyph.output);
                out.write(glyph.before.flags);
                out.write(glyph.after.flags);
                int[] indices = GlyphRegions.locate(glyph.before.flags, thumbnail, glyph.output);
                out.writeInt(indices.length);
                for (int point : indices) out.writeInt(point);
            }
            in.readFully(fg);
            in.readFully(mask);
            MaskProof launcher = new MaskProof(fg, mask, flags);
            out.writeInt(launcher.ink);
            out.writeInt(launcher.outside);
            out.writeInt(launcher.clipped);
            out.writeInt(launcher.diameterSquared);
            out.write(flags);
        }
        out.flush();
    }
}
