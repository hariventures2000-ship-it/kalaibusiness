import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'config/app_config.dart';
import 'models/models.dart';
import 'repositories/repositories.dart';
import 'services/auth_service.dart';
import 'utils/app_failure.dart';

/// Starts Supabase with the public URL and publishable key from the build.
/// Sessions are kept in the platform's app storage and refreshed automatically.
Future<void> initKalaiBackend() async {
  if (!AppConfig.isConfigured) return;
  await Supabase.initialize(url: AppConfig.supabaseUrl, publishableKey: AppConfig.supabasePublishableKey);
}

/// Failed requests are shown with a Retry button instead of being retried silently.
Duration? noAutomaticRetry(int retryCount, Object error) => null;

final supabaseProvider = Provider<SupabaseClient>((ref) {
  if (!AppConfig.isConfigured) throw const AppFailure('NOT_CONFIGURED');
  return Supabase.instance.client;
});

final authServiceProvider = Provider((ref) => AuthService(ref.watch(supabaseProvider)));
final customerRepositoryProvider = Provider((ref) => CustomerRepository(ref.watch(supabaseProvider)));
final ownerRepositoryProvider = Provider((ref) => OwnerRepository(ref.watch(supabaseProvider)));
final driverRepositoryProvider = Provider((ref) => DriverRepository(ref.watch(supabaseProvider)));
final notificationRepositoryProvider = Provider((ref) => NotificationRepository(ref.watch(supabaseProvider)));
final paymentApiProvider = Provider((ref) => PaymentApi(ref.watch(supabaseProvider)));

/// The signed-in user's id, following sign-in, sign-out and token refreshes.
final sessionUserIdProvider = StreamProvider<String?>((ref) async* {
  final auth = ref.watch(supabaseProvider).auth;
  yield auth.currentUser?.id;
  yield* auth.onAuthStateChange.map((state) => state.session?.user.id).distinct();
});

/// True after a password-reset link opened the app, until the new password is saved.
final passwordRecoveryProvider = NotifierProvider<PasswordRecovery, bool>(PasswordRecovery.new);

class PasswordRecovery extends Notifier<bool> {
  StreamSubscription<AuthState>? _sub;

  @override
  bool build() {
    _sub = ref.watch(supabaseProvider).auth.onAuthStateChange.listen((state) {
      if (state.event == AuthChangeEvent.passwordRecovery) this.state = true;
    });
    ref.onDispose(() => _sub?.cancel());
    return false;
  }

  void done() => state = false;
}

/// The verified account (profile + role from the database), or null when signed out.
final accountProvider = FutureProvider<Account?>((ref) async {
  final userId = await ref.watch(sessionUserIdProvider.future);
  if (userId == null) return null;
  return ref.read(authServiceProvider).loadAccount();
});

/// Re-runs [provider] every [period] while it is being watched, for data that changes on the server.
/// The website refreshes the same way; there is no Realtime publication on these tables.
void refreshEvery(Ref ref, Duration period) {
  final timer = Timer.periodic(period, (_) => ref.invalidateSelf());
  ref.onDispose(timer.cancel);
}
