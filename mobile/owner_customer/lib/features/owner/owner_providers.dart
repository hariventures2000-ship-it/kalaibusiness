import 'package:kalai_core/kalai_core.dart';

final ownerDashboardProvider = FutureProvider.autoDispose<OwnerDashboard>((ref) {
  refreshEvery(ref, const Duration(seconds: 60));
  return ref.watch(ownerRepositoryProvider).dashboard();
});

/// The live map. Refreshed every 15 s, matching the website's owner tracking page.
final trackingOverviewProvider = FutureProvider.autoDispose<TrackingOverview>((ref) {
  refreshEvery(ref, const Duration(seconds: 15));
  return ref.watch(ownerRepositoryProvider).trackingOverview();
});

typedef BookingQuery = ({OwnerBookingFilter filter, String search});

final ownerBookingsProvider = FutureProvider.autoDispose.family<List<Booking>, BookingQuery>((ref, q) {
  refreshEvery(ref, const Duration(seconds: 30));
  return ref.watch(ownerRepositoryProvider).bookings(q.filter, search: q.search);
});

class OwnerBookingDetails {
  const OwnerBookingDetails({required this.booking, this.assignment, required this.payment, required this.history});
  final Booking booking;
  final Assignment? assignment;
  final PaymentSummary payment;
  final List<StatusChange> history;
}

final ownerBookingProvider = FutureProvider.autoDispose.family<OwnerBookingDetails, String>((ref, id) async {
  refreshEvery(ref, const Duration(seconds: 20));
  final repo = ref.watch(ownerRepositoryProvider);
  final results = await Future.wait([repo.booking(id), repo.assignment(id), repo.paymentSummary(id), repo.history(id)]);
  return OwnerBookingDetails(
    booking: results[0] as Booking,
    assignment: results[1] as Assignment?,
    payment: results[2] as PaymentSummary,
    history: results[3] as List<StatusChange>,
  );
});

final ownerTripTrackingProvider = FutureProvider.autoDispose.family<TripTracking, String>((ref, id) {
  refreshEvery(ref, const Duration(seconds: 10));
  return ref.watch(ownerRepositoryProvider).tracking(id);
});

final fleetDriversProvider = FutureProvider.autoDispose<List<FleetDriver>>((ref) => ref.watch(ownerRepositoryProvider).drivers());
final fleetVehiclesProvider = FutureProvider.autoDispose<List<FleetVehicle>>((ref) => ref.watch(ownerRepositoryProvider).vehicles());

final customersProvider = FutureProvider.autoDispose.family<List<CustomerSummary>, String>(
  (ref, search) => ref.watch(ownerRepositoryProvider).customers(search: search),
);
