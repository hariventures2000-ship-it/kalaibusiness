import 'package:flutter/material.dart';
import 'package:kalai_core/kalai_core.dart';

import '../features/auth/not_configured_screen.dart';
import 'router.dart';

class KalaiTravelsApp extends ConsumerWidget {
  const KalaiTravelsApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mode = ref.watch(themeModeProvider);
    if (!AppConfig.isConfigured) {
      return MaterialApp(
        title: 'Kalai Business',
        theme: KalaiTheme.light(),
        darkTheme: KalaiTheme.dark(),
        themeMode: mode,
        debugShowCheckedModeBanner: false,
        builder: (context, child) => GlassBackdrop(child: child ?? const SizedBox.shrink()),
        home: const NotConfiguredScreen(),
      );
    }
    return MaterialApp.router(
      title: 'Kalai Business',
      theme: KalaiTheme.light(),
      darkTheme: KalaiTheme.dark(),
      themeMode: mode,
      debugShowCheckedModeBanner: false,
      builder: (context, child) => GlassBackdrop(child: clampTextScale(context, child)),
      routerConfig: ref.watch(routerProvider),
    );
  }
}
