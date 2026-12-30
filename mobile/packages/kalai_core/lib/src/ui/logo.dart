import 'package:flutter/material.dart';

import 'theme.dart';

/// The website's "K" mark (src/components/ui/Logo.tsx): three pieces, one for each business.
class KalaiMark extends StatelessWidget {
  const KalaiMark({super.key, this.size = 40, this.light = Colors.white});
  final double size;

  /// Colour of the lower stroke: white on dark backgrounds, navy on light ones.
  final Color light;

  @override
  Widget build(BuildContext context) =>
      SizedBox.square(dimension: size, child: CustomPaint(painter: _MarkPainter(light)));
}

class _MarkPainter extends CustomPainter {
  _MarkPainter(this.light);
  final Color light;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 40, size.height / 40);
    canvas.drawPath(
      Path()..addRect(const Rect.fromLTWH(6, 4, 8, 32)),
      Paint()..color = const Color(0xFFA78BFA),
    );
    canvas.drawPath(
      Path()
        ..moveTo(34, 4)
        ..lineTo(23.6, 4)
        ..lineTo(16, 14.6)
        ..lineTo(16, 20)
        ..lineTo(19.2, 21.6)
        ..close(),
      Paint()..color = KalaiColors.cyan,
    );
    canvas.drawPath(
      Path()
        ..moveTo(16, 22.4)
        ..lineTo(25, 36)
        ..lineTo(35.2, 36)
        ..lineTo(21.4, 16.6)
        ..lineTo(16, 21)
        ..close(),
      Paint()..color = light,
    );
  }

  @override
  bool shouldRepaint(_MarkPainter old) => old.light != light;
}

/// Mark on a navy tile, as in the app icon and the website's favicon.
class KalaiTile extends StatelessWidget {
  const KalaiTile({super.key, this.size = 72, this.gradient});
  final double size;
  final Gradient? gradient;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: KalaiColors.navy,
          gradient: gradient,
          borderRadius: BorderRadius.circular(size * 0.24),
          border: Border.all(color: Colors.white.withValues(alpha: 0.12)),
          boxShadow: [BoxShadow(color: KalaiColors.violet.withValues(alpha: 0.35), blurRadius: size * 0.4, offset: Offset(0, size * 0.1))],
        ),
        alignment: Alignment.center,
        child: KalaiMark(size: size * 0.62),
      );
}
