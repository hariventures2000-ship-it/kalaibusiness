import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import '../features/auth/driver_auth_screens.dart';
import '../features/auth/driver_landing_screen.dart';
import '../features/trips/driver_home.dart';
import '../features/trips/trip_detail_screen.dart';

class KalaiDriverApp extends ConsumerWidget {
  const KalaiDriverApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mode = ref.watch(themeModeProvider);
    if (!AppConfig.isConfigured) {
      return MaterialApp(
        title: 'Kalai Driver',
        theme: KalaiTheme.light(),
        darkTheme: KalaiTheme.dark(),
        themeMode: mode,
        debugShowCheckedModeBanner: false,
        builder: (context, child) => GlassBackdrop(child: child ?? const SizedBox.shrink()),
        home: const Scaffold(
          body: SafeArea(
            child: EmptyState(
              icon: Icons.settings_suggest_outlined,
              title: 'App not configured',
              message: 'Build the app with --dart-define-from-file=env/dev.json. See mobile/README.md.',
            ),
          ),
        ),
      );
    }
    return MaterialApp.router(
      title: 'Kalai Driver',
      theme: KalaiTheme.light(),
      darkTheme: KalaiTheme.dark(),
      themeMode: mode,
      debugShowCheckedModeBanner: false,
      builder: (context, child) => GlassBackdrop(child: clampTextScale(context, child)),
      routerConfig: ref.watch(driverRouterProvider),
    );
  }
}

/// Only accounts whose verified role is DRIVER get past sign-in. Pure, so it can be unit tested.
String? decideDriverRedirect({required AsyncValue<Account?> account, required String location}) {
  const publicPages = {'/welcome', '/login', '/forgot-password'};
  if (account.isLoading && !account.hasValue) return location == '/' ? null : '/';
  if (account.hasError) return location == '/' ? null : '/';
  final current = account.value;
  if (current == null) return publicPages.contains(location) ? null : '/welcome';
  if (current.role != AppRole.driver) return location == '/not-driver' ? null : '/not-driver';
  return location.startsWith('/home') ? null : '/home';
}

final driverRouterProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier<int>(0);
  ref.listen(accountProvider, (_, _) => refresh.value++);
  ref.onDispose(refresh.dispose);
  return GoRouter(
    initialLocation: '/',
    refreshListenable: refresh,
    redirect: (context, state) => decideDriverRedirect(account: ref.read(accountProvider), location: state.matchedLocation),
    routes: [
      GoRoute(path: '/', builder: (_, _) => const DriverSplash()),
      GoRoute(path: '/welcome', builder: (_, _) => const DriverLandingScreen()),
      GoRoute(path: '/login', builder: (_, _) => const DriverLoginScreen()),
      GoRoute(path: '/forgot-password', builder: (_, _) => const DriverForgotScreen()),
      GoRoute(path: '/not-driver', builder: (_, _) => const NotDriverScreen()),
      GoRoute(
        path: '/home',
        builder: (_, _) => const DriverHome(),
        routes: [GoRoute(path: 'trip/:id', builder: (_, state) => TripDetailScreen(tripId: state.pathParameters['id']!))],
      ),
    ],
  );
});
