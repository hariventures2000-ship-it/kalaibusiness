import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';

import '../config/app_config.dart';
import '../models/enums.dart';
import '../models/models.dart';
import '../models/ops_models.dart';
import '../utils/app_failure.dart';
import '../utils/json.dart';

/// Every repository calls the existing database functions and tables with the person's own session.
/// Permissions are decided by Row Level Security and by checks inside those functions, not here.
abstract class _Repo {
  _Repo(this.client);
  final SupabaseClient client;

  Future<T> guard<T>(Future<T> Function() body) async {
    try {
      return await body();
    } catch (error) {
      throw AppFailure.from(error);
    }
  }

  Future<dynamic> rpc(String name, [Map<String, dynamic>? params]) => guard(() => client.rpc(name, params: params));
}

// ============================================================== customer

class CustomerRepository extends _Repo {
  CustomerRepository(super.client);

  Future<List<CatalogVehicle>> catalog() async {
    final rows = await rpc('vehicle_catalog');
    return asJsonList(rows).map(CatalogVehicle.fromJson).toList();
  }

  /// Checks the dates and the vehicle's availability and returns the database's fare.
  Future<Fare> quote({
    required String vehicleId,
    required TripType tripType,
    required DateTime startsAt,
    DateTime? endsAt,
    int? distanceKm,
    required int passengers,
    int stops = 0,
  }) async {
    final data = await rpc('quote_trip', {
      'p_vehicle': vehicleId,
      'p_trip_type': tripType.db,
      'p_starts_at': startsAt.toUtc().toIso8601String(),
      'p_ends_at': tripType.needsEnd ? endsAt?.toUtc().toIso8601String() : null,
      'p_distance_km': distanceKm,
      'p_passengers': passengers,
      'p_stops': stops,
    });
    return Fare.fromJson(asJson(data));
  }

  /// The database recalculates price and availability itself. [requestId] makes a retry safe:
  /// sending the same request twice returns `DUPLICATE_BOOKING` instead of a second booking.
  Future<({String id, String reference})> createBooking({
    required String requestId,
    required String vehicleId,
    required TripType tripType,
    required String pickup,
    required String drop,
    required DateTime startsAt,
    DateTime? endsAt,
    int? distanceKm,
    required int passengers,
    required String contactName,
    required String contactPhone,
    required String contactEmail,
    String requirements = '',
    required PaymentMethod paymentMethod,
    int? luggage,
    List<String> stops = const [],
  }) async {
    final data = await rpc('create_booking', {
      'p_request_id': requestId,
      'p_vehicle': vehicleId,
      'p_trip_type': tripType.db,
      'p_pickup': pickup.trim(),
      'p_drop': drop.trim(),
      'p_starts_at': startsAt.toUtc().toIso8601String(),
      'p_ends_at': tripType.needsEnd ? endsAt?.toUtc().toIso8601String() : null,
      'p_distance_km': distanceKm,
      'p_passengers': passengers,
      'p_contact_name': contactName.trim(),
      'p_contact_phone': contactPhone.trim(),
      'p_contact_email': contactEmail.trim().toLowerCase(),
      'p_requirements': requirements.trim(),
      'p_payment_method': paymentMethod.db,
      'p_passenger_names': [contactName.trim()],
      'p_luggage': luggage,
      'p_stops': stops,
    });
    final row = data is List ? asJson(data.first) : asJson(data);
    return (id: row['id'] as String, reference: row['reference'] as String);
  }

  /// Row Level Security returns only this customer's own bookings.
  Future<List<Booking>> myBookings({int limit = 100}) => guard(() async {
        final uid = client.auth.currentUser?.id;
        if (uid == null) throw const AppFailure('NOT_ALLOWED');
        final rows = await client.from('bookings').select().eq('customer_id', uid).order('starts_at', ascending: false).limit(limit);
        return rows.map(Booking.fromJson).toList();
      });

  Future<Booking> booking(String id) => guard(() async {
        final row = await client.from('bookings').select().eq('id', id).maybeSingle();
        if (row == null) throw const AppFailure('NOT_FOUND');
        return Booking.fromJson(row);
      });

  Future<BookingContact?> contact(String bookingId) async {
    final rows = asJsonList(await rpc('booking_contact', {'p_booking': bookingId}));
    return rows.isEmpty ? null : BookingContact.fromJson(rows.first);
  }

  Future<PaymentSummary> paymentSummary(String bookingId) async =>
      PaymentSummary.fromJson(asJson(await rpc('payment_summary', {'p_booking': bookingId})));

  Future<CancellationQuote> cancellationQuote(String bookingId) async =>
      CancellationQuote.fromJson(asJson(await rpc('cancellation_quote', {'p_booking': bookingId})));

  Future<void> cancel(String bookingId, String reason) =>
      rpc('cancel_booking', {'p_booking': bookingId, 'p_reason': _clip(reason, 300)});

  Future<void> requestCancellation(String bookingId, String reason) =>
      rpc('request_cancellation', {'p_booking': bookingId, 'p_reason': _clip(reason, 300)});

  /// The database decides whether the customer may see the vehicle right now.
  Future<TripTracking> tracking(String bookingId) async => TripTracking.fromJson(asJson(await rpc('trip_tracking', {'p_booking': bookingId})));

  /// Only the columns customers may change (see the website's security migration).
  Future<void> updateProfile({required String fullName, String? phone, String? address}) => guard(() async {
        final uid = client.auth.currentUser?.id;
        if (uid == null) throw const AppFailure('NOT_ALLOWED');
        await client.from('profiles').update({
          'full_name': fullName.trim(),
          'phone': (phone?.trim().isEmpty ?? true) ? null : phone!.trim(),
          'address': (address?.trim().isEmpty ?? true) ? null : address!.trim(),
        }).eq('id', uid);
      });
}

// ============================================================== owner

enum OwnerBookingFilter {
  needsAction('Needs action', ['pending', 'cancellation_requested', 'confirmed', 'vehicle_assigned']),
  upcoming('Upcoming', ['confirmed', 'vehicle_assigned', 'driver_assigned', 'driver_accepted']),
  active('Active', ['driver_en_route', 'driver_arrived', 'trip_started']),
  awaitingPayment('Awaiting payment', ['awaiting_payment', 'payment_failed']),
  completed('Completed', ['trip_completed']),
  cancelled('Cancelled', ['cancelled', 'rejected']),
  all('All', []);

  const OwnerBookingFilter(this.label, this.statuses);
  final String label;
  final List<String> statuses;
}

class OwnerRepository extends _Repo {
  OwnerRepository(super.client);

  Future<OwnerDashboard> dashboard() async =>
      OwnerDashboard.fromJson(asJson(await rpc('owner_dashboard', {'p_business': null, 'p_months': 6})));

  Future<List<Booking>> bookings(OwnerBookingFilter filter, {String search = '', int limit = 100}) => guard(() async {
        var query = client.from('bookings').select();
        if (filter.statuses.isNotEmpty) query = query.inFilter('status', filter.statuses);
        final term = search.trim().replaceAll(RegExp(r'[,()%*]'), ' ').trim();
        if (term.isNotEmpty) {
          query = query.or('reference.ilike.%$term%,contact_name.ilike.%$term%,contact_phone.ilike.%$term%,pickup_location.ilike.%$term%');
        }
        final ascending = filter == OwnerBookingFilter.upcoming || filter == OwnerBookingFilter.active;
        final rows = await query.order('starts_at', ascending: ascending).limit(limit);
        return rows.map(Booking.fromJson).toList();
      });

  Future<Booking> booking(String id) => guard(() async {
        final row = await client.from('bookings').select().eq('id', id).maybeSingle();
        if (row == null) throw const AppFailure('NOT_FOUND');
        return Booking.fromJson(row);
      });

  Future<Assignment?> assignment(String bookingId) => guard(() async {
        final row = await client
            .from('booking_assignments')
            .select('vehicle_id, driver_id, vehicles(name, registration_number), drivers(full_name, phone)')
            .eq('booking_id', bookingId)
            .eq('is_active', true)
            .maybeSingle();
        return row == null ? null : Assignment.fromJson(row);
      });

  Future<List<StatusChange>> history(String bookingId) => guard(() async {
        final rows = await client
            .from('booking_status_history')
            .select('status, note, created_at')
            .eq('booking_id', bookingId)
            .order('created_at', ascending: false);
        return rows.map(StatusChange.fromJson).toList();
      });

  Future<PaymentSummary> paymentSummary(String bookingId) async =>
      PaymentSummary.fromJson(asJson(await rpc('payment_summary', {'p_booking': bookingId})));

  Future<void> confirm(String bookingId) => rpc('confirm_booking', {'p_booking': bookingId});
  Future<void> reject(String bookingId, String reason) => rpc('reject_booking', {'p_booking': bookingId, 'p_reason': _clip(reason, 300)});
  Future<void> cancel(String bookingId, String reason) => rpc('cancel_booking', {'p_booking': bookingId, 'p_reason': _clip(reason, 300)});
  Future<void> declineCancellation(String bookingId, String note) =>
      rpc('decline_cancellation', {'p_booking': bookingId, 'p_note': _clip(note, 300)});

  /// The database checks the vehicle and driver are free, suitable and licensed for the whole trip.
  Future<void> assign(String bookingId, {required String vehicleId, String? driverId}) =>
      rpc('assign_booking', {'p_booking': bookingId, 'p_vehicle': vehicleId, 'p_driver': driverId});

  Future<void> setStatus(String bookingId, BookingStatus status) => rpc('set_trip_status', {'p_booking': bookingId, 'p_status': status.db});
  Future<void> setFinalFare(String bookingId, double amount) => rpc('set_final_fare', {'p_booking': bookingId, 'p_amount': amount});
  Future<void> recordCash(String bookingId, double amount, String note) =>
      rpc('record_cash_payment', {'p_booking': bookingId, 'p_amount': amount, 'p_note': _clip(note, 300)});
  Future<void> addNote(String bookingId, String body) => rpc('add_booking_note', {'p_booking': bookingId, 'p_body': _clip(body, 1000)});
  Future<void> setTrackingOverride(String bookingId, bool on) => rpc('set_tracking_override', {'p_booking': bookingId, 'p_on': on});

  Future<TrackingOverview> trackingOverview() async => TrackingOverview.fromJson(asJson(await rpc('tracking_overview')));

  Future<TripTracking> tracking(String bookingId) async => TripTracking.fromJson(asJson(await rpc('trip_tracking', {'p_booking': bookingId})));

  Future<List<FleetDriver>> drivers() => guard(() async {
        final rows = await client
            .from('drivers')
            .select('id, user_id, full_name, phone, email, status, is_active, employee_code, default_vehicle_id')
            .order('full_name');
        return rows.map(FleetDriver.fromJson).toList();
      });

  Future<void> setDriverStatus(String driverId, DriverStatus status, String reason) =>
      rpc('set_driver_status', {'p_driver': driverId, 'p_status': status.db, 'p_reason': reason.trim().isEmpty ? null : _clip(reason, 300)});

  Future<List<FleetVehicle>> vehicles() => guard(() async {
        final rows = await client
            .from('vehicles')
            .select('id, name, registration_number, model, seats, has_ac, status, online_booking, vehicle_categories(name_en)')
            .isFilter('archived_at', null)
            .order('name');
        return rows.map(FleetVehicle.fromJson).toList();
      });

  /// Vehicle rows are editable by the owner under Row Level Security, as on the admin website.
  Future<void> setVehicleStatus(String vehicleId, String status) =>
      guard(() async => client.from('vehicles').update({'status': status}).eq('id', vehicleId));

  Future<List<CustomerSummary>> customers({String search = '', int limit = 50, int offset = 0}) async {
    final rows = await rpc('owner_customers', {
      'p_business': null,
      'p_search': search.trim().isEmpty ? null : search.trim(),
      'p_status': null,
      'p_limit': limit,
      'p_offset': offset,
    });
    return asJsonList(rows).map(CustomerSummary.fromJson).toList();
  }

  Future<void> setCustomerActive(String userId, bool active) =>
      rpc('set_customer_status', {'p_user': userId, 'p_status': active ? 'active' : 'disabled'});

  Future<Json> report(DateTime from, DateTime to) async => asJson(await rpc('admin_report', {
        'p_from': from.toIso8601String().substring(0, 10),
        'p_to': to.toIso8601String().substring(0, 10),
        'p_business': null,
      }));
}

// ============================================================== driver

class DriverRepository extends _Repo {
  DriverRepository(super.client);

  Future<DriverSelf> self() async => DriverSelf.fromJson(asJson(await rpc('driver_self')));

  Future<List<DriverTrip>> trips() async => asJsonList(await rpc('driver_trips')).map(DriverTrip.fromJson).toList();

  /// Allowed steps are enforced by the database (accept → on the way → arrived → started → completed).
  Future<void> updateTrip(String bookingId, BookingStatus status) =>
      rpc('driver_update_trip', {'p_booking': bookingId, 'p_status': status.db});

  Future<void> declineTrip(String bookingId, String reason) =>
      rpc('driver_decline_trip', {'p_booking': bookingId, 'p_reason': _clip(reason, 300)});

  Future<void> reportIssue(String bookingId, String message) =>
      rpc('driver_report_issue', {'p_booking': bookingId, 'p_message': _clip(message, 1000)});

  Future<void> updatePhone(String phone) => rpc('driver_update_phone', {'p_phone': phone.trim()});

  Future<DutyState> dutyState() async => DutyState.fromJson(asJson(await rpc('driver_tracking_state')));

  /// Registers this phone (retiring any other) and records the driver's consent to tracking.
  Future<DutyState> startDuty({required String deviceId, required String platform, String? deviceName, String? appVersion}) async =>
      DutyState.fromJson(asJson(await rpc('driver_start_duty', {
        'p_device': deviceId,
        'p_platform': platform,
        'p_device_name': deviceName,
        'p_app_version': appVersion,
      })));

  Future<DutyState> endDuty() async => DutyState.fromJson(asJson(await rpc('driver_end_duty')));

  /// Sends up to 60 readings. The server drops duplicates, replays and readings that are too close together.
  /// Returns the interval (seconds) the server wants next.
  Future<({int accepted, int skipped, int interval})> reportLocations(String deviceId, List<Json> points) async {
    final result = asJson(await rpc('driver_report_locations', {'p_device': deviceId, 'p_points': points}));
    return (accepted: asIntOr0(result['accepted']), skipped: asIntOr0(result['skipped']), interval: asInt(result['interval']) ?? 30);
  }
}

// ============================================================== notifications

class NotificationRepository extends _Repo {
  NotificationRepository(super.client);

  Future<List<AppNotification>> list({int limit = 50}) => guard(() async {
        final uid = client.auth.currentUser?.id;
        if (uid == null) return <AppNotification>[];
        final rows = await client.from('notifications').select().eq('user_id', uid).order('created_at', ascending: false).limit(limit);
        return rows.map(AppNotification.fromJson).toList();
      });

  Future<void> markRead(String id) => guard(() async {
        await client.from('notifications').update({'read_at': DateTime.now().toUtc().toIso8601String()}).eq('id', id);
      });

  Future<void> markAllRead() => guard(() async {
        final uid = client.auth.currentUser?.id;
        if (uid == null) return;
        await client
            .from('notifications')
            .update({'read_at': DateTime.now().toUtc().toIso8601String()})
            .eq('user_id', uid)
            .isFilter('read_at', null);
      });
}

// ============================================================== payments

/// What Razorpay Checkout needs on the phone. No secrets: the key id is public.
class CheckoutDetails {
  const CheckoutDetails({
    required this.key,
    required this.orderId,
    required this.amountPaise,
    required this.description,
    required this.name,
    required this.email,
    required this.contact,
  });

  final String key;
  final String orderId;
  final int amountPaise;
  final String description;
  final String name;
  final String email;
  final String contact;

  factory CheckoutDetails.fromJson(Json j) {
    final prefill = asJson(j['prefill']);
    return CheckoutDetails(
      key: j['key'] as String,
      orderId: j['orderId'] as String,
      amountPaise: asIntOr0(j['amount']),
      description: (j['description'] as String?) ?? 'Kalai Travels',
      name: (prefill['name'] as String?) ?? '',
      email: (prefill['email'] as String?) ?? '',
      contact: (prefill['contact'] as String?) ?? '',
    );
  }
}

/// Calls the website's mobile payment endpoints, which reuse its Razorpay integration.
/// Orders are created and signatures verified on the server; the phone never sees a secret.
class PaymentApi {
  PaymentApi(this.client, {http.Client? httpClient}) : _http = httpClient ?? http.Client();
  final SupabaseClient client;
  final http.Client _http;

  Future<CheckoutDetails> start(String bookingId) async {
    final body = await _post('start', {'bookingId': bookingId});
    return CheckoutDetails.fromJson(asJson(body['checkout']));
  }

  Future<void> confirm({required String orderId, required String paymentId, required String signature}) =>
      _post('confirm', {'orderId': orderId, 'paymentId': paymentId, 'signature': signature});

  Future<void> reportFailure({required String orderId, required String paymentId}) =>
      _post('failed', {'orderId': orderId, 'paymentId': paymentId});

  Future<Json> _post(String action, Json payload) async {
    final token = client.auth.currentSession?.accessToken;
    if (token == null) throw const AppFailure('NOT_ALLOWED');
    try {
      final response = await _http
          .post(
            Uri.parse('${AppConfig.siteUrl}/api/mobile/payments/$action'),
            headers: {'Authorization': 'Bearer $token', 'Content-Type': 'application/json'},
            body: jsonEncode(payload),
          )
          .timeout(const Duration(seconds: 30));
      Json body;
      try {
        body = asJson(jsonDecode(response.body));
      } catch (_) {
        body = {};
      }
      if (response.statusCode == 404 && body.isEmpty) throw const AppFailure('PAYMENT_NOT_CONFIGURED');
      if (body['ok'] != true) throw AppFailure((body['code'] as String?) ?? 'GENERIC');
      return body;
    } catch (error) {
      throw AppFailure.from(error);
    }
  }
}

String _clip(String value, int max) {
  final text = value.replaceAll(RegExp(r'\s+'), ' ').trim();
  return text.length <= max ? text : text.substring(0, max);
}
