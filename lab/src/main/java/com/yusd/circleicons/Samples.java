package com.yusd.circleicons;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import com.yusd.circleicons.lab.R;

/** Original shapes, drawn at the target resolution without bundled photos or font glyphs. */
enum Samples {
    PAPER(R.string.sv0, R.string.hint0),
    ORBIT(R.string.sv1, R.string.hint1),
    CLOUD(R.string.sv2, R.string.hint2),
    FLOWER(R.string.sv3, R.string.hint3),
    TICKET(R.string.sv4, R.string.hint4),
    FILM(R.string.sv5, R.string.hint5);

    final int title, hint;

    Samples(int title, int hint) {
        this.title = title;
        this.hint = hint;
    }

    Bitmap draw(int size) {
        Bitmap image = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(image);
        c.scale(size / 100f, size / 100f);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        switch (this) {
            case PAPER:
                // 39 + 117 + 255 = 255 + 147 + 9.
                c.drawColor(0xff2775ff);
                p.setColor(0xffff9309);
                Path wing = new Path();
                wing.moveTo(13, 43);
                wing.lineTo(86, 16);
                wing.lineTo(60, 84);
                wing.lineTo(46, 59);
                wing.lineTo(72, 30);
                wing.lineTo(40, 54);
                wing.close();
                wing.moveTo(39, 61);
                wing.lineTo(47, 70);
                wing.lineTo(38, 80);
                wing.close();
                c.drawPath(wing, p);
                break;
            case ORBIT:
                p.setShader(new LinearGradient(0, 0, 100, 100, 0xff333197, 0xffd96fa4, Shader.TileMode.CLAMP));
                c.drawRoundRect(0, 0, 100, 100, 18, 18, p);
                p.setShader(null);
                p.setColor(0xfffff9dc);
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(7);
                c.drawCircle(49, 51, 23, p);
                c.rotate(-29, 49, 51);
                p.setStrokeWidth(4);
                c.drawOval(10, 41, 88, 61, p);
                p.setStyle(Paint.Style.FILL);
                c.drawCircle(76, 31, 6, p);
                break;
            case CLOUD:
                p.setColor(0xffffffff);
                c.drawCircle(29, 58, 16, p);
                c.drawCircle(46, 44, 21, p);
                c.drawCircle(68, 55, 19, p);
                c.drawRect(29, 53, 68, 74, p);
                break;
            case FLOWER:
                p.setColor(0xffb4334b);
                c.drawRoundRect(6, 9, 87, 90, 15, 15, p);
                c.translate(46, 49);
                p.setColor(0xffffd59e);
                for (int i = 0; i < 6; i++) {
                    c.drawOval(-7, -29, 7, -5, p);
                    c.rotate(60);
                }
                p.setColor(0xffb4334b);
                c.drawCircle(0, 0, 8, p);
                break;
            case TICKET:
                p.setColor(0xff156457);
                c.drawRoundRect(3, 24, 97, 76, 8, 8, p);
                p.setXfermode(new android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.CLEAR));
                c.drawCircle(3, 50, 6, p);
                c.drawCircle(97, 50, 6, p);
                p.setXfermode(null);
                p.setColor(0xffffedb7);
                for (int y = 30; y < 71; y += 8) c.drawRoundRect(68, y, 71, y + 4, 1, 1, p);
                c.drawRoundRect(21, 40, 56, 45, 2, 2, p);
                c.drawRoundRect(21, 53, 44, 58, 2, 2, p);
                break;
            case FILM:
                c.drawColor(0xfff9f5e9);
                p.setColor(0xff252a32);
                c.drawRoundRect(16, 24, 84, 76, 6, 6, p);
                p.setColor(0xfff9f5e9);
                for (int x = 22; x < 80; x += 10) {
                    c.drawRoundRect(x, 28, x + 6, 32, 1, 1, p);
                    c.drawRoundRect(x, 68, x + 6, 72, 1, 1, p);
                }
                c.drawRoundRect(22, 37, 47, 63, 2, 2, p);
                c.drawRoundRect(53, 37, 78, 63, 2, 2, p);
                break;
        }
        return image;
    }
}
