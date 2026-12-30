import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:url_launcher/url_launcher.dart';

Future<void> callNumber(BuildContext context, String? phone) async {
  final digits = phone?.replaceAll(RegExp(r'[^0-9+]'), '') ?? '';
  if (digits.isEmpty) return;
  final ok = await launchUrl(Uri(scheme: 'tel', path: digits)).catchError((_) => false);
  if (!ok && context.mounted) showMessage(context, 'Could not open the dialler', error: true);
}

/// Turn-by-turn directions in Google Maps (location sharing keeps running in the background).
Future<void> navigateTo(BuildContext context, {(double, double)? point, required String address}) async {
  final destination = point != null ? '${point.$1},${point.$2}' : address;
  final uri = Uri.https('www.google.com', '/maps/dir/', {'api': '1', 'destination': destination, 'travelmode': 'driving'});
  final ok = await launchUrl(uri, mode: LaunchMode.externalApplication).catchError((_) => false);
  if (!ok && context.mounted) showMessage(context, 'Could not open maps', error: true);
}
