package com.yusd.circleicons;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.util.DisplayMetrics;

import androidx.test.runner.AndroidJUnitRunner;
import java.util.Locale;

/** Activity-local display and locale fixtures. The test device settings stay unchanged. */
public final class LabRunner extends AndroidJUnitRunner {
    volatile Configuration preview;

    void compact(Locale language, boolean night) {
        Configuration c = new Configuration();
        DisplayMetrics display = getTargetContext().getResources().getDisplayMetrics();
        c.fontScale = 1.7f;
        c.screenWidthDp = 320;
        c.screenHeightDp = 320 * display.heightPixels / display.widthPixels;
        c.densityDpi = display.widthPixels / 2;
        c.uiMode = night ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO;
        c.setLocale(language);
        preview = c;
    }

    @Override public Activity newActivity(ClassLoader loader, String name, Intent intent)
            throws ClassNotFoundException, InstantiationException, IllegalAccessException {
        Activity result = super.newActivity(loader, name, intent);
        Configuration config = preview;
        if (config != null && result instanceof LabActivity) result.applyOverrideConfiguration(config);
        return result;
    }
}
