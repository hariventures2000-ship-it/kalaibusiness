/// The roles in `public.app_role`. Read from `user_roles`, never chosen by the app.
/// `ADMIN` exists in the database enum for history only: this platform has a single owner.
enum AppRole {
  customer('CUSTOMER'),
  driver('DRIVER'),
  superAdmin('SUPER_ADMIN'),
  unknown('');

  const AppRole(this.db);
  final String db;

  static AppRole parse(Object? value) =>
      AppRole.values.firstWhere((r) => r.db == value && r != AppRole.unknown, orElse: () => AppRole.unknown);
}

/// `public.booking_status`, in the database's order.
enum BookingStatus {
  awaitingPayment('awaiting_payment', 'Awaiting payment'),
  paymentFailed('payment_failed', 'Payment failed'),
  pending('pending', 'Pending'),
  confirmed('confirmed', 'Confirmed'),
  vehicleAssigned('vehicle_assigned', 'Vehicle assigned'),
  driverAssigned('driver_assigned', 'Driver assigned'),
  driverAccepted('driver_accepted', 'Driver accepted'),
  driverEnRoute('driver_en_route', 'Driver on the way'),
  driverArrived('driver_arrived', 'Driver arrived'),
  tripStarted('trip_started', 'Trip started'),
  tripCompleted('trip_completed', 'Completed'),
  cancellationRequested('cancellation_requested', 'Cancellation requested'),
  cancelled('cancelled', 'Cancelled'),
  rejected('rejected', 'Rejected'),
  unknown('', 'Unknown');

  const BookingStatus(this.db, this.label);
  final String db;
  final String label;

  static BookingStatus parse(Object? value) =>
      BookingStatus.values.firstWhere((s) => s.db == value && s != BookingStatus.unknown, orElse: () => BookingStatus.unknown);

  /// Grouping used by the website's customer pages.
  static const upcomingSet = {
    awaitingPayment, paymentFailed, pending, confirmed, vehicleAssigned, driverAssigned, driverAccepted, cancellationRequested,
  };
  static const activeSet = {driverEnRoute, driverArrived, tripStarted};

  bool get isUpcoming => upcomingSet.contains(this);
  bool get isActive => activeSet.contains(this);
  bool get isClosed => this == tripCompleted || this == cancelled || this == rejected;
  bool get isTrackable => isActive || this == driverAccepted;
}

/// `public.trip_type`.
enum TripType {
  oneWay('one_way', 'One way'),
  roundTrip('round_trip', 'Two-way trip'),
  localRental('local_rental', 'Local rental'),
  outstation('outstation', 'Outstation'),
  multiDay('multi_day', 'Multi-day'),
  airport('airport', 'Airport transfer');

  const TripType(this.db, this.label);
  final String db;
  final String label;

  /// One-way and airport trips have no return time; the database works out the end.
  bool get needsEnd => this != oneWay && this != airport;

  /// How many times the pickup-to-drop distance is charged, the same rule as the website
  /// (src/lib/booking.ts `chargedLegs`): one way pays the driver's drive back, two-way trip and
  /// outstation are there and back. Airport transfers and hire by the hour or day: as given.
  int get chargedLegs => switch (this) { oneWay || roundTrip || outstation => 2, _ => 1 };

  int? chargedKm(int? km) => km == null ? null : km * chargedLegs;

  /// Helper text under the distance field.
  String get distanceHint => switch (this) {
        oneWay => "One-way fares are charged for twice this distance: your trip and the driver's drive back.",
        roundTrip || outstation => 'Charged for twice this distance: there and back.',
        _ => 'For the whole trip. Helps us estimate the fare. Staff confirm the final price.',
      };

  /// How a charged distance is made up, or null when it is charged as given.
  String? chargedBreakdown(int chargedKm) {
    final half = (chargedKm / 2).round();
    return switch (this) {
      oneWay => "$half km to the drop + $half km for the driver's return",
      roundTrip || outstation => '$half km there + $half km back',
      _ => null,
    };
  }

  /// Bookings made from this moment use the rule above (one-way trips before it were charged once).
  static final chargedLegsSince = DateTime.utc(2026, 12, 30, 18);

  static TripType parse(Object? value) => TripType.values.firstWhere((t) => t.db == value, orElse: () => TripType.oneWay);
}

/// `public.payment_status`.
enum PaymentStatus {
  pending('pending', 'Unpaid'),
  partiallyPaid('partially_paid', 'Part paid'),
  paid('paid', 'Paid'),
  refundPending('refund_pending', 'Refund pending'),
  partiallyRefunded('partially_refunded', 'Part refunded'),
  refunded('refunded', 'Refunded');

  const PaymentStatus(this.db, this.label);
  final String db;
  final String label;

  static PaymentStatus parse(Object? value) =>
      PaymentStatus.values.firstWhere((s) => s.db == value, orElse: () => PaymentStatus.pending);
}

/// `public.payment_method`.
enum PaymentMethod {
  payLater('pay_later', 'Pay later'),
  cash('cash', 'Cash to driver'),
  online('online', 'Pay online now');

  const PaymentMethod(this.db, this.label);
  final String db;
  final String label;

  static PaymentMethod parse(Object? value) =>
      PaymentMethod.values.firstWhere((m) => m.db == value, orElse: () => PaymentMethod.payLater);
}

/// `public.driver_status`.
enum DriverStatus {
  pendingVerification('pending_verification', 'Pending verification'),
  active('active', 'Active'),
  inactive('inactive', 'Inactive'),
  suspended('suspended', 'Suspended'),
  rejected('rejected', 'Rejected');

  const DriverStatus(this.db, this.label);
  final String db;
  final String label;

  static DriverStatus parse(Object? value) =>
      DriverStatus.values.firstWhere((s) => s.db == value, orElse: () => DriverStatus.inactive);
}
