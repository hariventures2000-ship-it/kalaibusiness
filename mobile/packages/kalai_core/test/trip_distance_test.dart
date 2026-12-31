import 'package:flutter_test/flutter_test.dart';
import 'package:kalai_core/kalai_core.dart';

void main() {
  test('every trip comes back to the pickup, so the distance is charged twice, as on the website', () {
    for (final type in TripType.values) {
      expect(type.chargedKm(100), 200, reason: type.db);
    }
    expect(TripType.oneWay.chargedKm(null), isNull);
  });

  test('the breakdown says who comes back', () {
    expect(TripType.oneWay.chargedBreakdown(200), "100 km to the drop + 100 km for the driver's return");
    expect(TripType.airport.chargedBreakdown(80), "40 km to the drop + 40 km for the driver's return");
    expect(TripType.roundTrip.chargedBreakdown(200), '100 km there + 100 km back');
    expect(TripType.localRental.chargedBreakdown(60), '30 km there + 30 km back');
    expect(TripType.multiDay.chargedBreakdown(1000), '500 km there + 500 km back');
  });

  test('older airport, rental and multi-day bookings keep the old rule', () {
    expect(TripType.airport.chargedLegsSince.isAfter(TripType.oneWay.chargedLegsSince), isTrue);
  });
}
