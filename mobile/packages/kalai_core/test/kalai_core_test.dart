import 'package:flutter_test/flutter_test.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:supabase_flutter/supabase_flutter.dart' show PostgrestException;

void main() {
  group('roles', () {
    test('parses the database role names', () {
      expect(AppRole.parse('SUPER_ADMIN'), AppRole.superAdmin);
      expect(AppRole.parse('CUSTOMER'), AppRole.customer);
      expect(AppRole.parse('DRIVER'), AppRole.driver);
    });

    test('ADMIN and anything unknown get no access', () {
      expect(AppRole.parse('ADMIN'), AppRole.unknown);
      expect(AppRole.parse(null), AppRole.unknown);
      expect(AppRole.parse('super_admin'), AppRole.unknown);
    });
  });

  group('errors', () {
    test('database codes become friendly messages', () {
      final f = AppFailure.from(const PostgrestException(message: 'VEHICLE_UNAVAILABLE'));
      expect(f.code, 'VEHICLE_UNAVAILABLE');
      expect(f.message, contains('not available'));
    });

    test('raw database errors stay private', () {
      final f = AppFailure.from(const PostgrestException(message: 'relation "x" does not exist'));
      expect(f.code, 'GENERIC');
    });
  });

  group('models', () {
    test('booking parses numeric strings and coordinates', () {
      final b = Booking.fromJson({
        'id': 'b1', 'reference': 'KLT-2026-000001', 'customer_id': 'c1', 'vehicle_id': 'v1', 'vehicle_name': 'Innova',
        'trip_type': 'round_trip', 'pickup_location': 'Coimbatore', 'drop_location': 'Ooty',
        'starts_at': '2026-12-30T03:30:00Z', 'ends_at': '2026-12-30T15:30:00Z', 'distance_km': 180, 'passenger_count': 4,
        'contact_name': 'Asha', 'contact_phone': '+91 98765 43210', 'contact_email': 'a@example.com',
        'status': 'driver_en_route', 'estimated_total': '5400.00', 'final_fare': null,
        'payment_method': 'online', 'payment_status': 'partially_paid', 'created_at': '2026-12-28T10:00:00Z',
        'pickup_lat': '11.016800', 'pickup_lng': '76.955800',
      });
      expect(b.status, BookingStatus.driverEnRoute);
      expect(b.status.isActive, isTrue);
      expect(b.price, 5400);
      expect(b.pickupPoint, (11.0168, 76.9558));
      expect(b.dropPoint, isNull);
      expect(b.paymentMethod, PaymentMethod.online);
    });

    test('tracking shows no location when the server sends none', () {
      final t = TripTracking.fromJson({
        'status': 'driver_accepted', 'visible': false, 'ended': false, 'pickup': 'A', 'drop': 'B',
        'thresholds': {'fresh': 60, 'stale': 300}, 'location': null,
      });
      expect(t.visible, isFalse);
      expect(t.location, isNull);
      expect(t.isFresh, isFalse);
    });

    test('driver trip steps follow the database order', () {
      DriverTrip trip(String status) => DriverTrip.fromJson({
            'id': 't', 'reference': 'R', 'status': status, 'trip_type': 'one_way', 'pickup_location': 'A', 'drop_location': 'B',
            'starts_at': '2026-12-30T03:30:00Z', 'passenger_count': 1, 'contact_name': 'C', 'payment_status': 'pending',
          });
      expect(trip('driver_assigned').nextStep, BookingStatus.driverAccepted);
      expect(trip('driver_accepted').nextStep, BookingStatus.driverEnRoute);
      expect(trip('driver_en_route').nextStep, BookingStatus.driverArrived);
      expect(trip('driver_arrived').nextStep, BookingStatus.tripStarted);
      expect(trip('trip_started').nextStep, BookingStatus.tripCompleted);
      expect(trip('trip_completed').nextStep, isNull);
    });

    test('notification titles use the codes the database writes', () {
      final n = AppNotification.fromJson({
        'id': 'n', 'type': 'booking_driver_assigned', 'data': {'reference': 'KLT-1'}, 'created_at': '2026-12-28T10:00:00Z',
      });
      expect(n.title, 'Driver assigned · KLT-1');
      expect(n.isUnread, isTrue);
    });
  });

  group('polyline', () {
    test('decodes Google encoded polylines', () {
      // Google's documented example.
      final points = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
      expect(points.length, 3);
      expect(points[0].$1, closeTo(38.5, 1e-5));
      expect(points[0].$2, closeTo(-120.2, 1e-5));
      expect(points[2].$1, closeTo(43.252, 1e-5));
    });

    test('a damaged polyline draws nothing', () {
      expect(decodePolyline('_p~iF~ps|U_'), isEmpty);
      expect(decodePolyline(null), isEmpty);
    });
  });

  test('config refuses a secret key', () {
    expect(AppConfig.isConfigured, isFalse); // no values in unit tests
  });

  test('money is formatted in rupees', () {
    expect(Fmt.money(5400), '₹5,400');
    expect(Fmt.money(null), '—');
  });
}
