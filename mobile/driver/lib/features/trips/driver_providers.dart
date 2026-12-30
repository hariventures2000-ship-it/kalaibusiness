import 'package:kalai_core/kalai_core.dart';

final driverSelfProvider = FutureProvider.autoDispose<DriverSelf>((ref) {
  ref.keepAlive();
  return ref.watch(driverRepositoryProvider).self();
});

/// Assigned trips. Refreshes every 20 s so new assignments from the owner appear quickly.
final driverTripsProvider = FutureProvider.autoDispose<List<DriverTrip>>((ref) {
  refreshEvery(ref, const Duration(seconds: 20));
  return ref.watch(driverRepositoryProvider).trips();
});

final driverNotificationsProvider = FutureProvider.autoDispose<List<AppNotification>>((ref) {
  refreshEvery(ref, const Duration(seconds: 30));
  return ref.watch(notificationRepositoryProvider).list();
});
