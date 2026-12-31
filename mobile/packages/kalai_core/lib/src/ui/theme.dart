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
      // Pages are see-through: the glass backdrop (GlassBackdrop, in each app's builder) shows the
      // theme's background with the websites' colour glows behind every screen.
      scaffoldBackgroundColor: Colors.transparent,
      canvasColor: dark ? KalaiColors.ink : const Color(0xFFF3F2FB),
      appBarTheme: AppBarTheme(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: text.titleLarge?.copyWith(fontWeight: FontWeight.w700),
        foregroundColor: dark ? Colors.white : KalaiColors.navy,
      ),
      // Glass cards: tinted enough for crisp words, clear enough for the glows to show through.
      cardTheme: CardThemeData(
        color: dark ? const Color(0xB8141A3C) : const Color(0xD1FFFFFF),
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: radius,
          side: BorderSide(color: dark ? const Color(0x24FFFFFF) : const Color(0xF2FFFFFF)),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: dark ? const Color(0xD910152C) : Colors.white,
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
      // The bar sits on glass (GlassBar), so it has no colour of its own.
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        indicatorColor: scheme.primary.withValues(alpha: dark ? 0.34 : 0.2),
        labelTextStyle: WidgetStatePropertyAll(text.labelMedium?.copyWith(fontWeight: FontWeight.w600)),
        height: 68,
      ),
      chipTheme: base.chipTheme.copyWith(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999))),
      snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
      // The side menu is a glass pane (GlassPanel); the page behind it dims only a little.
      drawerTheme: DrawerThemeData(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        shadowColor: Colors.transparent,
        elevation: 0,
        scrimColor: dark ? const Color(0x66030514) : const Color(0x4410152C),
      ),
      pageTransitionsTheme: const PageTransitionsTheme(builders: {
        TargetPlatform.android: FadeForwardsPageTransitionsBuilder(),
        TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
      }),
    );
  }
}
