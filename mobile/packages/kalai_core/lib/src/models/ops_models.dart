import '../utils/json.dart';
import 'enums.dart';
import 'models.dart';

// ============================================================== owner

/// `owner_dashboard()` for Kalai Travels.
class OwnerDashboard {
  const OwnerDashboard({
    required this.customers,
    required this.drivers,
    required this.activeDrivers,
    required this.driversToVerify,
    required this.activeVehicles,
    required this.bookings,
    required this.money,
    required this.months,
    required this.openEnquiries,
  });

  final int customers;
  final int drivers;
  final int activeDrivers;
  final int driversToVerify;
  final int activeVehicles;
  final BookingCounts bookings;
  final MoneySummary money;
  final List<MonthPoint> months;
  final int openEnquiries;

  factory OwnerDashboard.fromJson(Json j) {
    final travel = asJson(j['travel']);
    return OwnerDashboard(
      customers: asIntOr0(j['customers']),
      drivers: asIntOr0(travel['drivers']),
      activeDrivers: asIntOr0(travel['active_drivers']),
      driversToVerify: asIntOr0(travel['drivers_to_verify']),
      activeVehicles: asIntOr0(travel['active_vehicles']),
      bookings: BookingCounts.fromJson(asJson(travel['bookings'])),
      money: MoneySummary.fromJson(asJson(travel['money'])),
      months: asJsonList(j['months']).map(MonthPoint.fromJson).toList(),
      openEnquiries: asIntOr0(asJson(j['enquiries'])['open']),
    );
  }
}

class BookingCounts {
  const BookingCounts({
    required this.total,
    required this.pending,
    required this.awaitingPayment,
    required this.confirmed,
    required this.active,
    required this.completed,
    required this.cancelled,
    required this.cancellationRequested,
  });

  final int total, pending, awaitingPayment, confirmed, active, completed, cancelled, cancellationRequested;

  factory BookingCounts.fromJson(Json j) => BookingCounts(
        total: asIntOr0(j['total']),
        pending: asIntOr0(j['pending']),
        awaitingPayment: asIntOr0(j['awaiting_payment']),
        confirmed: asIntOr0(j['confirmed']),
        active: asIntOr0(j['active']),
        completed: asIntOr0(j['completed']),
        cancelled: asIntOr0(j['cancelled']),
        cancellationRequested: asIntOr0(j['cancellation_requested']),
      );
}

class MoneySummary {
  const MoneySummary({
    required this.bookingValue,
    required this.captured,
    required this.capturedOnline,
    required this.capturedCash,
    required this.refunded,
    required this.pendingAmount,
    required this.pendingCount,
    required this.failedCount,
  });

  final double bookingValue, captured, capturedOnline, capturedCash, refunded, pendingAmount;
  final int pendingCount, failedCount;

  factory MoneySummary.fromJson(Json j) => MoneySummary(
        bookingValue: asDouble(j['booking_value']) ?? 0,
        captured: asDouble(j['captured']) ?? 0,
        capturedOnline: asDouble(j['captured_online']) ?? 0,
        capturedCash: asDouble(j['captured_cash']) ?? 0,
        refunded: asDouble(j['refunded']) ?? 0,
        pendingAmount: asDouble(asJson(j['pending'])['amount']) ?? 0,
        pendingCount: asIntOr0(asJson(j['pending'])['count']),
        failedCount: asIntOr0(asJson(j['failed'])['count']),
      );
}

class MonthPoint {
  const MonthPoint({required this.month, required this.captured, required this.bookings});
  final String month; // YYYY-MM
  final double captured;
  final int bookings;

  factory MonthPoint.fromJson(Json j) =>
      MonthPoint(month: (j['month'] as String?) ?? '', captured: asDouble(j['captured']) ?? 0, bookings: asIntOr0(j['bookings']));
}

/// One driver on the owner's live map (`tracking_overview().drivers`).
class LiveDriver {
  const LiveDriver({
    required this.id,
    required this.name,
    this.phone,
    this.code,
    required this.state,
    required this.freshness,
    required this.onDuty,
    this.dutySince,
    this.vehicleName,
    this.registration,
    this.tripId,
    this.tripReference,
    this.tripStatus,
    this.tripPickup,
    this.tripDrop,
    this.tripStartsAt,
    this.location,
    required this.awaitingAccept,
  });

  final String id;
  final String name;
  final String? phone;
  final String? code;

  /// on_trip | assigned | available | offline
  final String state;

  /// fresh | delayed | stale | lost | none
  final String freshness;
  final bool onDuty;
  final DateTime? dutySince;
  final String? vehicleName;
  final String? registration;
  final String? tripId;
  final String? tripReference;
  final BookingStatus? tripStatus;
  final String? tripPickup;
  final String? tripDrop;
  final DateTime? tripStartsAt;
  final GeoReading? location;
  final int awaitingAccept;

  factory LiveDriver.fromJson(Json j) {
    final vehicle = asJson(j['vehicle']);
    final trip = asJson(j['trip']);
    return LiveDriver(
      id: j['id'] as String,
      name: (j['name'] as String?) ?? '',
      phone: j['phone'] as String?,
      code: j['code'] as String?,
      state: (j['state'] as String?) ?? 'offline',
      freshness: (j['freshness'] as String?) ?? 'none',
      onDuty: j['on_duty'] == true,
      dutySince: asDate(j['duty_since']),
      vehicleName: vehicle['name'] as String?,
      registration: vehicle['registration'] as String?,
      tripId: trip['id'] as String?,
      tripReference: trip['reference'] as String?,
      tripStatus: trip['status'] == null ? null : BookingStatus.parse(trip['status']),
      tripPickup: trip['pickup'] as String?,
      tripDrop: trip['drop'] as String?,
      tripStartsAt: asDate(trip['starts_at']),
      location: GeoReading.fromJson(j['location']),
      awaitingAccept: asIntOr0(j['awaiting_accept']),
    );
  }
}

class TrackingAlert {
  const TrackingAlert({required this.kind, required this.level, this.name, this.reference, this.at, this.minutes});
  final String kind;
  final String level;
  final String? name;
  final String? reference;
  final DateTime? at;
  final int? minutes;

  bool get isHigh => level.startsWith('1');

  String get text {
    final who = name ?? 'A driver';
    final ref = reference == null ? '' : ' ($reference)';
    return switch (kind) {
      'late' => '$who is late for pickup$ref${minutes != null ? ' by $minutes min' : ''}',
      'near_pickup' => '$who is near the pickup$ref',
      'reassigned' => 'Trip$ref was reassigned${name != null ? ' to $name' : ''}',
      'not_accepted' => '$who has not accepted a trip$ref',
      'gps_lost' => '$who stopped sending location$ref',
      'went_offline' => '$who went offline$ref',
      _ => '${kind.replaceAll('_', ' ')}: $who$ref',
    };
  }

  factory TrackingAlert.fromJson(Json j) => TrackingAlert(
        kind: (j['kind'] as String?) ?? '',
        level: (j['level'] as String?) ?? '3-info',
        name: j['name'] as String?,
        reference: j['reference'] as String?,
        at: asDate(j['at']),
        minutes: asInt(j['minutes']),
      );
}

class TrackingOverview {
  const TrackingOverview({
    required this.enabled,
    required this.drivers,
    required this.alerts,
    required this.onDuty,
    required this.onTrip,
    required this.available,
    required this.offline,
    required this.activeBookings,
    required this.completedToday,
  });

  final bool enabled;
  final List<LiveDriver> drivers;
  final List<TrackingAlert> alerts;
  final int onDuty, onTrip, available, offline, activeBookings, completedToday;

  factory TrackingOverview.fromJson(Json j) {
    final summary = asJson(j['summary']);
    return TrackingOverview(
      enabled: asJson(j['settings'])['enabled'] != false,
      drivers: asJsonList(j['drivers']).map(LiveDriver.fromJson).toList(),
      alerts: asJsonList(j['alerts']).map(TrackingAlert.fromJson).toList(),
      onDuty: asIntOr0(summary['on_duty']),
      onTrip: asIntOr0(summary['on_trip']),
      available: asIntOr0(summary['available']),
      offline: asIntOr0(summary['offline']),
      activeBookings: asIntOr0(summary['active_bookings']),
      completedToday: asIntOr0(summary['completed_today']),
    );
  }
}

/// A row of `public.drivers`, for the owner.
class FleetDriver {
  const FleetDriver({
    required this.id,
    required this.fullName,
    required this.phone,
    this.email,
    required this.status,
    required this.isActive,
    this.employeeCode,
    this.defaultVehicleId,
    required this.hasAccount,
  });

  final String id;
  final String fullName;
  final String phone;
  final String? email;
  final DriverStatus status;
  final bool isActive;
  final String? employeeCode;
  final String? defaultVehicleId;
  final bool hasAccount;

  bool get canWork => isActive && status == DriverStatus.active;

  factory FleetDriver.fromJson(Json j) => FleetDriver(
        id: j['id'] as String,
        fullName: (j['full_name'] as String?) ?? '',
        phone: (j['phone'] as String?) ?? '',
        email: j['email'] as String?,
        status: DriverStatus.parse(j['status']),
        isActive: j['is_active'] == true,
        employeeCode: j['employee_code'] as String?,
        defaultVehicleId: j['default_vehicle_id'] as String?,
        hasAccount: j['user_id'] != null,
      );
}

/// A row of `public.vehicles`, for the owner.
class FleetVehicle {
  const FleetVehicle({
    required this.id,
    required this.name,
    this.registration,
    this.model,
    required this.seats,
    required this.hasAc,
    required this.status,
    this.category,
    required this.onlineBooking,
  });

  final String id;
  final String name;
  final String? registration;
  final String? model;
  final int seats;
  final bool hasAc;

  /// active | inactive | maintenance | unavailable
  final String status;
  final String? category;
  final bool onlineBooking;

  bool get isActive => status == 'active';

  factory FleetVehicle.fromJson(Json j) => FleetVehicle(
        id: j['id'] as String,
        name: (j['name'] as String?) ?? '',
        registration: j['registration_number'] as String?,
        model: j['model'] as String?,
        seats: asIntOr0(j['seats']),
        hasAc: j['has_ac'] == true,
        status: (j['status'] as String?) ?? 'inactive',
        category: asJson(j['vehicle_categories'])['name_en'] as String?,
        onlineBooking: j['online_booking'] != false,
      );
}

/// A row of `owner_customers()`.
class CustomerSummary {
  const CustomerSummary({
    required this.id,
    required this.fullName,
    this.email,
    this.phone,
    required this.isActive,
    required this.createdAt,
    required this.bookings,
    required this.paid,
    required this.total,
  });

  final String id;
  final String fullName;
  final String? email;
  final String? phone;
  final bool isActive;
  final DateTime createdAt;
  final int bookings;
  final double paid;

  /// Total matching rows, for paging.
  final int total;

  factory CustomerSummary.fromJson(Json j) => CustomerSummary(
        id: j['id'] as String,
        fullName: (j['full_name'] as String?) ?? '',
        email: j['email'] as String?,
        phone: j['phone'] as String?,
        isActive: j['status'] == 'active',
        createdAt: asDate(j['created_at']) ?? DateTime.now(),
        bookings: asIntOr0(j['bookings']),
        paid: asDouble(j['paid']) ?? 0,
        total: asIntOr0(j['total']),
      );
}

/// Who is assigned to a booking (`booking_assignments`, active row).
class Assignment {
  const Assignment({required this.vehicleId, this.driverId, this.vehicleName, this.registration, this.driverName, this.driverPhone});
  final String vehicleId;
  final String? driverId;
  final String? vehicleName;
  final String? registration;
  final String? driverName;
  final String? driverPhone;

  factory Assignment.fromJson(Json j) {
    final v = asJson(j['vehicles']);
    final d = asJson(j['drivers']);
    return Assignment(
      vehicleId: j['vehicle_id'] as String,
      driverId: j['driver_id'] as String?,
      vehicleName: v['name'] as String?,
      registration: v['registration_number'] as String?,
      driverName: d['full_name'] as String?,
      driverPhone: d['phone'] as String?,
    );
  }
}

class StatusChange {
  const StatusChange({required this.status, required this.at, this.note});
  final BookingStatus status;
  final DateTime at;
  final String? note;

  factory StatusChange.fromJson(Json j) =>
      StatusChange(status: BookingStatus.parse(j['status']), at: asDate(j['created_at']) ?? DateTime.now(), note: j['note'] as String?);
}

// ============================================================== driver

/// `driver_self()`.
class DriverSelf {
  const DriverSelf({
    required this.id,
    required this.fullName,
    required this.phone,
    this.email,
    required this.status,
    this.statusReason,
    this.employeeCode,
    this.licenceNumber,
    this.licenceExpiry,
    this.vehicleName,
    this.vehicleRegistration,
    this.vehicleModel,
    this.vehicleSeats,
  });

  final String id;
  final String fullName;
  final String phone;
  final String? email;
  final DriverStatus status;
  final String? statusReason;
  final String? employeeCode;
  final String? licenceNumber;
  final DateTime? licenceExpiry;
  final String? vehicleName;
  final String? vehicleRegistration;
  final String? vehicleModel;
  final int? vehicleSeats;

  factory DriverSelf.fromJson(Json j) {
    final v = asJson(j['vehicle']);
    return DriverSelf(
      id: j['id'] as String,
      fullName: (j['full_name'] as String?) ?? '',
      phone: (j['phone'] as String?) ?? '',
      email: j['email'] as String?,
      status: DriverStatus.parse(j['status']),
      statusReason: j['status_reason'] as String?,
      employeeCode: j['employee_code'] as String?,
      licenceNumber: j['licence_number'] as String?,
      licenceExpiry: asDate(j['licence_expiry']),
      vehicleName: v['name'] as String?,
      vehicleRegistration: v['registration_number'] as String?,
      vehicleModel: v['model'] as String?,
      vehicleSeats: asInt(v['seats']),
    );
  }
}

/// A row of `driver_trips()`. The customer's phone is present only once the driver has accepted.
class DriverTrip {
  const DriverTrip({
    required this.id,
    required this.reference,
    required this.status,
    required this.tripType,
    required this.pickup,
    required this.drop,
    required this.startsAt,
    this.endsAt,
    required this.passengers,
    required this.contactName,
    this.contactPhone,
    this.requirements,
    this.vehicleName,
    this.registration,
    this.stops = const [],
    this.luggage,
    required this.paymentStatus,
    this.distanceKm,
    this.durationMinutes,
    this.pickupPoint,
    this.dropPoint,
  });

  final String id;
  final String reference;
  final BookingStatus status;
  final TripType tripType;
  final String pickup;
  final String drop;
  final DateTime startsAt;
  final DateTime? endsAt;
  final int passengers;
  final String contactName;
  final String? contactPhone;
  final String? requirements;
  final String? vehicleName;
  final String? registration;
  final List<String> stops;
  final int? luggage;
  final PaymentStatus paymentStatus;
  final int? distanceKm;
  final int? durationMinutes;
  final (double, double)? pickupPoint;
  final (double, double)? dropPoint;

  /// The next step the driver can take, as `driver_update_trip` allows it.
  BookingStatus? get nextStep => switch (status) {
        BookingStatus.driverAssigned => BookingStatus.driverAccepted,
        BookingStatus.driverAccepted => BookingStatus.driverEnRoute,
        BookingStatus.driverEnRoute => BookingStatus.driverArrived,
        BookingStatus.driverArrived => BookingStatus.tripStarted,
        BookingStatus.tripStarted => BookingStatus.tripCompleted,
        _ => null,
      };

  factory DriverTrip.fromJson(Json j) {
    (double, double)? point(Object? a, Object? b) {
      final x = asDouble(a), y = asDouble(b);
      return x == null || y == null ? null : (x, y);
    }

    return DriverTrip(
      id: j['id'] as String,
      reference: j['reference'] as String,
      status: BookingStatus.parse(j['status']),
      tripType: TripType.parse(j['trip_type']),
      pickup: (j['pickup_location'] as String?) ?? '',
      drop: (j['drop_location'] as String?) ?? '',
      startsAt: asDate(j['starts_at'])!,
      endsAt: asDate(j['ends_at']),
      passengers: asIntOr0(j['passenger_count']),
      contactName: (j['contact_name'] as String?) ?? '',
      contactPhone: j['contact_phone'] as String?,
      requirements: j['requirements'] as String?,
      vehicleName: j['vehicle_name'] as String?,
      registration: j['registration_number'] as String?,
      stops: asStringList(j['stops']),
      luggage: asInt(j['luggage_bags']),
      paymentStatus: PaymentStatus.parse(j['payment_status']),
      distanceKm: asInt(j['distance_km']),
      durationMinutes: asInt(j['duration_minutes']),
      pickupPoint: point(j['pickup_lat'], j['pickup_lng']),
      dropPoint: point(j['drop_lat'], j['drop_lng']),
    );
  }
}

/// `driver_tracking_state()`.
class DutyState {
  const DutyState({
    required this.enabled,
    required this.canWork,
    required this.intervalSeconds,
    this.sessionId,
    this.sessionDevice,
    this.dutySince,
    this.tripId,
    this.tripReference,
    this.tripStatus,
    this.lastAt,
    this.lastAccuracy,
  });

  final bool enabled;
  final bool canWork;
  final int intervalSeconds;
  final String? sessionId;
  final String? sessionDevice;
  final DateTime? dutySince;
  final String? tripId;
  final String? tripReference;
  final BookingStatus? tripStatus;
  final DateTime? lastAt;
  final double? lastAccuracy;

  bool get onDuty => sessionId != null;

  factory DutyState.fromJson(Json j) {
    final session = asJson(j['session']);
    final trip = asJson(j['trip']);
    final last = asJson(j['last']);
    return DutyState(
      enabled: j['enabled'] != false,
      canWork: j['can_work'] == true,
      intervalSeconds: asInt(j['interval']) ?? 45,
      sessionId: session['id'] as String?,
      sessionDevice: session['device'] as String?,
      dutySince: asDate(session['started_at']),
      tripId: trip['id'] as String?,
      tripReference: trip['reference'] as String?,
      tripStatus: trip['status'] == null ? null : BookingStatus.parse(trip['status']),
      lastAt: asDate(last['at']),
      lastAccuracy: asDouble(last['accuracy']),
    );
  }
}
