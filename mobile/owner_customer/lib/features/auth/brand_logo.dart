import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';

/// The website's "K" mark on a navy tile, with the app name.
class BrandLogo extends StatelessWidget {
  const BrandLogo({super.key, this.size = 64, this.label = 'Kalai Business', this.showLabel = true});
  final double size;
  final String label;
  final bool showLabel;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: label,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          KalaiTile(size: size),
          if (showLabel) ...[
            const SizedBox(height: 12),
            Text(label, style: Theme.of(context).textTheme.titleLarge?.copyWith(color: Colors.white, fontWeight: FontWeight.w800)),
          ],
        ],
      ),
    );
  }
}
