import 'package:kalai_core/kalai_core.dart';

final catalogProvider = FutureProvider.autoDispose<List<CatalogVehicle>>((ref) {
  ref.keepAlive();
  return ref.watch(customerRepositoryProvider).catalog();
});

/// The customer's own bookings. Refreshes every 30 s so changes made by the owner show up.
final myBookingsProvider = FutureProvider.autoDispose<List<Booking>>((ref) {
  refreshEvery(ref, const Duration(seconds: 30));
  return ref.watch(customerRepositoryProvider).myBookings();
});

/// Everything the booking page shows, loaded together.
class BookingDetails {
  const BookingDetails({required this.booking, this.contact, required this.payment, required this.cancellation, required this.history});
  final Booking booking;
  final BookingContact? contact;
  final PaymentSummary payment;
  final CancellationQuote cancellation;
  final List<StatusChange> history;
}

final bookingDetailsProvider = FutureProvider.autoDispose.family<BookingDetails, String>((ref, id) async {
  refreshEvery(ref, const Duration(seconds: 20));
  final repo = ref.watch(customerRepositoryProvider);
  final owner = ref.watch(ownerRepositoryProvider); // history is readable by the booking's customer too
  final booking = await repo.booking(id);
  final results = await Future.wait([
    repo.contact(id).catchError((_) => null),
    repo.paymentSummary(id),
    repo.cancellationQuote(id),
    owner.history(id).catchError((_) => <StatusChange>[]),
  ]);
  return BookingDetails(
    booking: booking,
    contact: results[0] as BookingContact?,
    payment: results[1] as PaymentSummary,
    cancellation: results[2] as CancellationQuote,
    history: results[3] as List<StatusChange>,
  );
});

/// Live position for one booking, every 10 s, as `trip_tracking` allows.
final customerTrackingProvider = FutureProvider.autoDispose.family<TripTracking, String>((ref, id) {
  refreshEvery(ref, const Duration(seconds: 10));
  return ref.watch(customerRepositoryProvider).tracking(id);
});
