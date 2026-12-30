import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';

import 'app/app.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initKalaiBackend();
  runApp(const ProviderScope(retry: noAutomaticRetry, child: KalaiTravelsApp()));
}
