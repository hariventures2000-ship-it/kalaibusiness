import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Kalai brand colours, taken from the website's `globals.css`.
class KalaiColors {
  const KalaiColors._();
  static const ink = Color(0xFF0A0D1F);
  static const navy = Color(0xFF10152C);
  static const plum = Color(0xFF30245C);
  static const violet = Color(0xFF8B5CF6);
  static const violetDeep = Color(0xFF6D3BE6);
  static const cyan = Color(0xFF38D9F8);
  static const mist = Color(0xFFF0F0FA);

  static const success = Color(0xFF16A34A);
  static const warning = Color(0xFFF59E0B);
  static const danger = Color(0xFFDC2626);

  static const brandGradient = LinearGradient(
    colors: [navy, plum, violetDeep],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
}

class KalaiTheme {
  const KalaiTheme._();

  static ThemeData light() => _build(Brightness.light);
  static ThemeData dark() => _build(Brightness.dark);

  static ThemeData _build(Brightness brightness) {
    final dark = brightness == Brightness.dark;
    final scheme = ColorScheme.fromSeed(
      seedColor: KalaiColors.violet,
      brightness: brightness,
      primary: dark ? KalaiColors.violet : KalaiColors.violetDeep,
      secondary: KalaiColors.cyan,
      surface: dark ? KalaiColors.ink : Colors.white,
      error: KalaiColors.danger,
    );
    final base = ThemeData(useMaterial3: true, colorScheme: scheme, brightness: brightness);
    final text = GoogleFonts.archivoTextTheme(base.textTheme).apply(
      bodyColor: dark ? Colors.white : KalaiColors.navy,
      displayColor: dark ? Colors.white : KalaiColors.navy,
    );
    final radius = BorderRadius.circular(16);
    return base.copyWith(
      textTheme: text,
      scaffoldBackgroundColor: dark ? KalaiColors.ink : const Color(0xFFF7F7FC),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: text.titleLarge?.copyWith(fontWeight: FontWeight.w700),
        foregroundColor: dark ? Colors.white : KalaiColors.navy,
      ),
      cardTheme: CardThemeData(
        color: dark ? KalaiColors.navy : Colors.white,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: radius,
          side: BorderSide(color: dark ? Colors.white10 : const Color(0xFFE7E6F3)),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: dark ? KalaiColors.navy : Colors.white,
        border: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: dark ? Colors.white24 : const Color(0xFFDCDAEE))),
        enabledBorder:
            OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: dark ? Colors.white24 : const Color(0xFFDCDAEE))),
        focusedBorder: OutlineInputBorder(borderRadius: radius, borderSide: BorderSide(color: scheme.primary, width: 1.6)),
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size.fromHeight(52),
          shape: RoundedRectangleBorder(borderRadius: radius),
          textStyle: text.titleMedium?.copyWith(fontWeight: FontWeight.w700),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size.fromHeight(52),
          shape: RoundedRectangleBorder(borderRadius: radius),
          textStyle: text.titleMedium?.copyWith(fontWeight: FontWeight.w600),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: dark ? KalaiColors.navy : Colors.white,
        indicatorColor: scheme.primary.withValues(alpha: 0.16),
        labelTextStyle: WidgetStatePropertyAll(text.labelMedium?.copyWith(fontWeight: FontWeight.w600)),
        height: 68,
      ),
      chipTheme: base.chipTheme.copyWith(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999))),
      snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
      pageTransitionsTheme: const PageTransitionsTheme(builders: {
        TargetPlatform.android: FadeForwardsPageTransitionsBuilder(),
        TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
      }),
    );
  }
}
